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

async function stripe(env, method, path, body) {
  const res = await fetch(STRIPE + path, {
    method,
    headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body ? form(body) : undefined
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('Stripe error', res.status, json && json.error && json.error.message);
    throw httpError(502, 'The payment page could not be reached. Please try again in a moment.');
  }
  return json;
}

// One thing is sold: the plan. Stripe takes the payment each month until it is cancelled.
export async function createCheckout(env, { fingerprint, title, origin, affiliate, commission, pid }) {
  if (testMode(env)) return { free: true };
  if (!env.STRIPE_SECRET_KEY) throw httpError(503, 'Payments are not switched on yet.');
  const meta = affiliate ? { card: fingerprint, pid, affiliate, affiliate_share: commission } : { card: fingerprint, pid };
  const item = env.STRIPE_PRICE_ID ? { price: env.STRIPE_PRICE_ID, quantity: 1 } : { quantity: 1, price_data: {
    currency: (env.CURRENCY || 'gbp').toLowerCase(), unit_amount: parseInt(env.PRICE_PENCE || '499', 10), recurring: { interval: 'month' },
    product_data: { name: env.PRODUCT_NAME || 'Always Yours, monthly', description: title } } };
  const session = await stripe(env, 'POST', '/checkout/sessions', { mode: 'subscription', line_items: [item],
    success_url: origin + '/?paid={CHECKOUT_SESSION_ID}', cancel_url: origin + '/?cancelled=1',
    // An affiliate's code and their share show on the payment in Stripe too.
    metadata: meta, subscription_data: { metadata: { pid } } });
  return { url: session.url };
}

export async function paidSession(env, { sessionId, fingerprint }) {
  if (testMode(env)) return { id: 'test_' + fingerprint, amount: parseInt(env.PRICE_PENCE || '499', 10), currency: env.CURRENCY || 'gbp', affiliate: null, test: true, sub: 'test', pid: null };
  if (!env.STRIPE_SECRET_KEY || typeof sessionId !== 'string' || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return null;
  const session = await stripe(env, 'GET', '/checkout/sessions/' + encodeURIComponent(sessionId));
  if (session.payment_status !== 'paid' || !session.metadata || session.metadata.card !== fingerprint) return null;
  return fromSession(session);
}
export function fromSession(session) {
  const m = session.metadata || {};
  return { id: session.id, amount: session.amount_total, currency: session.currency, affiliate: m.affiliate || null,
    sub: typeof session.subscription === 'string' ? session.subscription : (session.subscription && session.subscription.id) || null, pid: m.pid || null };
}
export async function isPaid(env, args) { return !!(await paidSession(env, args)); }
