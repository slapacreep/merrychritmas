// THE PAYWALL. Stripe Checkout works out of the box once STRIPE_SECRET_KEY is set.
// To use another provider, replace these two functions and keep what they return.
//
//   createCheckout -> { url }  : the payment page to send the buyer to
//                  -> { free } : only in test mode (ALLOW_FREE=1, no Stripe key)
//   paidSession    -> the payment (id, amount, currency, affiliate) when it went through for exactly this card, else null
import { httpError } from './card.js';

const STRIPE = 'https://api.stripe.com/v1';
const testMode = env => !env.STRIPE_SECRET_KEY && env.ALLOW_FREE === '1';

// Stripe takes form fields, with nested names like line_items[0][quantity].
function form(obj, prefix, out = []) {
  for (const k of Object.keys(obj)) {
    const key = prefix ? prefix + '[' + k + ']' : k;
    const v = obj[k];
    if (v !== null && typeof v === 'object') form(v, key, out);
    else if (v !== undefined) out.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(v)));
  }
  return out.join('&');
}

// Stripe is asked up to three times, a moment apart, if it is slow or briefly unwell, and never waits more than nine
// seconds for one answer: a paid customer must not be turned away by a blip.
async function stripe(env, method, path, body) {
  let last = 0;
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise(r => setTimeout(r, 400 * i));
    try {
      const res = await fetch(STRIPE + path, {
        method,
        headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body ? form(body) : undefined,
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) return json;
      last = res.status;
      console.error('Stripe error', res.status, json && json.error && json.error.message);
      if (res.status < 500 && res.status !== 429) break;   // a refusal will not change by asking again
    } catch (err) { last = 0; console.error('Stripe unreachable', err && err.message); }
  }
  throw httpError(502, 'The payment page could not be reached. Please try again in a moment.');
}

// What is sold: the plan, which Stripe takes payment for each week or each quarter until it is cancelled, or one card by itself.
import { toBase } from './region.js';
import { billing } from './plans.js';
export const oncePence = env => { const n = parseInt(env.ONCE_PENCE || '299', 10); return n > 0 ? n : 299; };
// kind: '' a card sent on a new plan, 'plan' the plan alone (no card yet), 'once' one card paid for by itself.
export async function createCheckout(env, { fingerprint, title, origin, affiliate, commission, pid, tier, kind, occ, cc, rg, price }) {
  if (testMode(env)) return { free: true };
  if (!env.STRIPE_SECRET_KEY) throw httpError(503, 'Payments are not switched on yet.');
  let baseCur = (env.CURRENCY || 'gbp').toLowerCase(), local = !!(price && price.currency && price.currency !== baseCur), once = kind === 'once', cap = once ? '' : tier && tier.sends ? String(tier.sends) : '', pence = once ? oncePence(env) : tier && tier.pence ? tier.pence : parseInt(env.PRICE_PENCE || '799', 10), standard = !local && (!tier || pence === parseInt(env.PRICE_PENCE || '799', 10));
  if (local) pence = price.pence;
  const meta = { card: fingerprint, pid };
  if (occ) meta.occ = String(occ).slice(0, 24); if (cc) meta.cc = cc; if (rg) meta.rg = rg;
  if (cap) meta.cap = cap; if (!once && tier && tier.term) meta.term = tier.term; if (kind) meta.kind = kind; if (affiliate) { meta.affiliate = affiliate; meta.affiliate_share = commission; }
  const item = once ? { quantity: 1, price_data: { currency: local ? price.currency : baseCur, unit_amount: pence, product_data: { name: (env.PRODUCT_NAME || 'Always Yours keepsake') + ', one-off', description: title } } } : env.STRIPE_PRICE_ID && standard ? { price: env.STRIPE_PRICE_ID, quantity: 1 } : { quantity: 1, price_data: {
    currency: local ? price.currency : baseCur, unit_amount: pence, recurring: billing(tier && tier.term),
    product_data: { name: 'Always Yours, ' + (tier && tier.term === 'w' ? 'weekly' : 'quarterly') + (cap ? ', ' + cap + ' sends' : ''), description: title } } };
  // The affiliate's code stays on the subscription, so each renewal can be counted for them as well.
  const sub = { pid, ...(cap ? { cap } : {}), ...(!once && tier && tier.term ? { term: tier.term } : {}), ...(affiliate ? { affiliate } : {}) };
  const session = await stripe(env, 'POST', '/checkout/sessions', { mode: once ? 'payment' : 'subscription', line_items: [item],
    success_url: origin + (kind === 'plan' ? '/?plan=' : '/?paid=') + '{CHECKOUT_SESSION_ID}', cancel_url: origin + (kind === 'plan' ? '/#pricing' : '/?cancelled=1'),
    // An affiliate's code and their share show on the payment in Stripe too.
    metadata: meta, ...(once ? {} : { subscription_data: { metadata: sub } }) });
  return { url: session.url };
}

export async function paidSession(env, { sessionId, fingerprint }) {
  if (testMode(env)) return { id: 'test_' + fingerprint, amount: parseInt(env.PRICE_PENCE || '799', 10), currency: env.CURRENCY || 'gbp', affiliate: null, test: true, sub: 'test', pid: null };
  if (!env.STRIPE_SECRET_KEY || typeof sessionId !== 'string' || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return null;
  const session = await stripe(env, 'GET', '/checkout/sessions/' + encodeURIComponent(sessionId));
  if (session.payment_status !== 'paid' || !session.metadata || session.metadata.card !== fingerprint) return null;
  return fromSession(session);
}
export function fromSession(session) {
  const m = session.metadata || {};
  return { id: session.id, amount: session.amount_total, currency: session.currency, affiliate: m.affiliate || null,
    base: toBase(undefined, session.amount_total, session.currency), sub: typeof session.subscription === 'string' ? session.subscription : (session.subscription && session.subscription.id) || null, pid: m.pid || null, cap: +m.cap || 0, term: m.term === 'w' || m.term === 'q' ? m.term : '', kind: m.kind || '', team: m.team || '', seats: +m.seats || 0, again: m.again === '1', email: (session.customer_details && session.customer_details.email) || session.customer_email || '' };
}
export const stripePost = (env, path, body) => stripe(env, 'POST', path, body);
export async function isPaid(env, args) { return !!(await paidSession(env, args)); }
