// The plan: one subscription, paid weekly or quarterly, with a number of sends each week or quarter. There are no accounts: the plan is a random id
// made on the sender's phone, and a key only that phone is given. Whoever holds both may send on it.
// What is sent stays for good. If the plan ends, nothing more can be sent or changed until it is renewed.
import { httpError } from './card.js';
import { hmac, sameText } from './token.js';
import { validId } from './files.js';

const LIVE = ['active', 'trialing', 'past_due'];
const FRESH = 6 * 3600 * 1000, YEAR = 365 * 24 * 3600 * 1000;
export const limit = env => { const n = parseInt(env.SENDS_PER_YEAR || '240', 10); return n > 0 ? n : 240; };
// What can be bought: two plans, quarterly (q) and weekly (w), each with its sends for the period it is paid for.
// Prices are in British pence and can be set in wrangler.toml (QUARTER_PENCE, WEEK_PENCE, QUARTER_SENDS, WEEK_SENDS).
const num = (v, d) => { const n = parseInt(v || '', 10); return n > 0 ? n : d; };
export function tiers(env) {
  return [
    { term: 'q', sends: num(env.QUARTER_SENDS, 60), pence: num(env.QUARTER_PENCE, 2199) },
    { term: 'w', sends: num(env.WEEK_SENDS, 5), pence: num(env.WEEK_PENCE, 199) }
  ];
}
// More sends on the same plan. Each step is [how many times the plan's sends, how many times its price].
// Weekly: 5 to 30 sends a week, always at the same price for each send.
// Quarterly: 60 to 6,000 sends a quarter (2,000 a month). Each send costs less as the plan grows, on one smooth curve
// that ends exactly at the top price: three months at £99.99 (TOP_QUARTER_PENCE).
export function steps(env) {
  const q = tiers(env)[0].pence, top = num(env.TOP_QUARTER_PENCE, 29997), a = Math.log(top / q) / Math.log(100);
  return {
    w: [1, 2, 3, 4, 5, 6].map(m => [m, m]),
    q: [1, 2, 4, 8, 16, 25, 50, 100].map(m => [m, m === 100 ? Math.round(top / q * 10000) / 10000 : Math.round(Math.pow(m, a) * 10000) / 10000])
  };
}
const stepOf = (env, term, qty) => (steps(env)[term === 'w' ? 'w' : 'q']).find(s => s[0] === +qty);
export const goodQty = (env, term, qty) => stepOf(env, term, qty) ? +qty : 1;
// What a plan's price becomes at that step, from the one plan's price in any currency: the page works it out the same way.
export const packPence = (env, term, pence, qty) => Math.round(pence * (stepOf(env, term, qty) || [1, 1])[1]);
// The plan asked for, or the quarterly one when it is not on offer; with more sends when asked for.
export const tierFor = (env, term, qty = 1) => {
  const t = tiers(env).find(x => x.term === term) || tiers(env)[0], q = goodQty(env, t.term, qty);
  return q === 1 ? t : { term: t.term, sends: t.sends * q, pence: packPence(env, t.term, t.pence, q), qty: q };
};
// How Stripe bills each plan.
export const billing = term => term === 'w' ? { interval: 'week' } : { interval: 'month', interval_count: 3 };
// When the period that began at `start` ends: a week, three calendar months, or (older plans) a year.
export function periodEnd(start, term) {
  if (term === 'w') return start + 7 * 24 * 3600 * 1000;
  if (term === 'q') { const d = new Date(start); d.setUTCMonth(d.getUTCMonth() + 3); return d.getTime(); }
  return start + YEAR;
}
const goodTerm = t => t === 'w' || t === 'q' ? t : '';
const capOf = (env, row) => row && row.cap > 0 ? row.cap : row && goodTerm(row.term) ? tierFor(env, row.term).sends : limit(env);
function db(env) {
  if (!env.DB) throw httpError(503, 'Plans are not switched on yet.');
  return env.DB;
}
export async function planKey(env, pid) { return (await hmac(env, 'plan:' + pid)).slice(0, 32); }
export async function holds(env, pid, key) { return validId(pid) && typeof key === 'string' && sameText(key, await planKey(env, pid)); }

// A plan begins when its first payment is confirmed. Asking twice changes nothing.
export async function open(env, pid, sub, now = Date.now(), ask = null, cap = 0, email = '', term = '') {
  term = goodTerm(term);
  const d = db(env); sub = String(sub || 'test');
  const row = await d.prepare('SELECT sub, status, start, sends, updated, cap, term, ends FROM plans WHERE pid = ?').bind(pid).first(), eh = await emailHash(env, email);
  const cp = term ? (cap > 0 ? +cap : tierFor(env, term).sends) : 0;
  if (!row) { await d.prepare('INSERT INTO plans (pid, sub, status, start, sends, updated, cap, eh, term) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)').bind(pid, sub, 'active', now, now, cp, eh, term).run(); return; }
  if (eh) await d.prepare("UPDATE plans SET eh = ? WHERE pid = ? AND eh = ''").bind(eh, pid).run();
  // Subscribed again after it ended: the same plan carries on with the new subscription, once Stripe itself says
  // that subscription is running (an old payment shown again cannot bring a plan back).
  if (row.sub === sub || LIVE.includes(row.status)) return;
  let status = 'active';
  if (sub !== 'test') {
    try { const s = ask ? await ask(sub) : await (await fetch('https://api.stripe.com/v1/subscriptions/' + encodeURIComponent(sub), { headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY } })).json(); status = String((s && s.status) || 'canceled'); } catch (err) { return; }
  }
  if (!LIVE.includes(status)) return;
  // A new subscription starts a fresh period, on whichever plan was chosen this time.
  if (term) await d.prepare('UPDATE plans SET sub = ?, status = ?, updated = ?, term = ?, cap = ?, start = ?, sends = 0, ends = 0 WHERE pid = ?').bind(sub, status, now, term, cp, now, pid).run();
  else await d.prepare('UPDATE plans SET sub = ?, status = ?, updated = ?, ends = 0 WHERE pid = ?').bind(sub, status, now, pid).run();
  await d.prepare('UPDATE subs SET sub = ?, status = ?, updated = ? WHERE pid = ?').bind(sub, status, now, pid).run();
}
// The plan as it stands now: Stripe's own word is asked when ours is more than a few hours old, and the count of
// sends starts again each year from the day the plan began.
async function current(env, pid, now, ask) {
  const d = db(env); let row = await d.prepare('SELECT sub, status, start, sends, updated, cap, term, ends FROM plans WHERE pid = ?').bind(pid).first();
  if (!row) return null;
  if (row.sub !== 'test' && env.STRIPE_SECRET_KEY && now - row.updated >= FRESH) {
    try {
      const s = ask ? await ask(row.sub) : await (await fetch('https://api.stripe.com/v1/subscriptions/' + encodeURIComponent(row.sub), { headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY } })).json();
      if (s && s.status) { row.status = String(s.status); await d.prepare('UPDATE plans SET status = ?, updated = ? WHERE pid = ?').bind(row.status, now, pid).run(); }
    } catch (err) {}
  }
  if (now >= periodEnd(row.start, row.term)) {
    while (now >= periodEnd(row.start, row.term)) row.start = periodEnd(row.start, row.term);
    row.sends = 0;
    await d.prepare('UPDATE plans SET start = ?, sends = 0 WHERE pid = ?').bind(row.start, pid).run();
  }
  return row;
}
export async function status(env, pid, now = Date.now(), ask = null) {
  const row = await current(env, pid, now, ask), max = capOf(env, row);
  if (!row) return { active: false, left: 0, limit: max };
  // term: w or q ('' for an older plan); renews: when the next period starts; ends: when a cancelled plan stops.
  return { active: LIVE.includes(row.status), left: Math.max(0, max - row.sends), limit: max, term: row.term || '', renews: periodEnd(row.start, row.term), ends: row.ends || 0 };
}
const usedUp = row => row.term === 'w' ? 'You have used all your sends for this week.' : row.term === 'q' ? 'You have used all your sends for this quarter.' : 'You have used all your sends for this year.';
// One send. The same keepsake asked for again (a lost connection, a second tap, two at once) is not counted twice,
// and sends made at the same moment can never take the plan past what it holds: each step is one statement the
// database decides on its own, so there is no gap between looking and counting for another send to slip into.
export async function use(env, pid, cid, now = Date.now(), ask = null) {
  const d = db(env), row = await current(env, pid, now, ask), max = capOf(env, row);
  if (!row || !LIVE.includes(row.status)) throw httpError(402, 'Your plan has ended. What you have sent stays as it is.');
  // This keepsake's place on the plan: made once. If it is already there for this plan, nothing more is counted.
  const mine = await d.prepare('INSERT INTO subs (cid, sub, status, updated, pid) VALUES (?, ?, ?, ?, ?) ON CONFLICT (cid) DO NOTHING').bind(cid, row.sub, row.status, now, pid).run();
  const fresh = !mine.meta || mine.meta.changes > 0;
  let sends = row.sends;
  if (fresh) {
    const bump = await d.prepare('UPDATE plans SET sends = sends + 1 WHERE pid = ? AND sends < ?').bind(pid, max).run();
    if (bump.meta && bump.meta.changes === 0) {
      await d.prepare('DELETE FROM subs WHERE cid = ? AND pid = ?').bind(cid, pid).run();
      throw httpError(402, usedUp(row));
    }
    const now2 = await d.prepare('SELECT sends FROM plans WHERE pid = ?').bind(pid).first(); sends = now2 ? now2.sends : sends + 1;
  } else {
    // Already on a plan: another plan's keepsake asked for here moves over, as before; the same plan's costs nothing.
    const had = await d.prepare('SELECT pid FROM subs WHERE cid = ?').bind(cid).first();
    if (had && had.pid !== pid) {
      const bump = await d.prepare('UPDATE plans SET sends = sends + 1 WHERE pid = ? AND sends < ?').bind(pid, max).run();
      if (bump.meta && bump.meta.changes === 0) throw httpError(402, usedUp(row));
      await d.prepare('UPDATE subs SET sub = ?, status = ?, updated = ?, pid = ? WHERE cid = ?').bind(row.sub, row.status, now, pid, cid).run();
      sends = row.sends + 1;
    } else {
      const cur = await d.prepare('SELECT sends FROM plans WHERE pid = ?').bind(pid).first(); sends = cur ? cur.sends : sends;
    }
  }
  return { key: await planKey(env, pid), left: Math.max(0, max - sends), limit: max };
}
// Told by Stripe when the subscription changes or ends: the plan, and every keepsake sent on it.
export async function fromStripe(env, s, now = Date.now()) {
  if (!s || !s.id || !env.DB) return;
  const st = String(s.status || 'canceled');
  const end = (s.cancel_at_period_end || s.cancel_at) ? (+s.cancel_at || +s.current_period_end || +(s.items && s.items.data && s.items.data[0] && s.items.data[0].current_period_end) || 0) * 1000 : 0;
  await env.DB.prepare('UPDATE plans SET status = ?, updated = ?, ends = ? WHERE sub = ?').bind(st, now, end, s.id).run();
  await env.DB.prepare('UPDATE subs SET status = ?, updated = ? WHERE sub = ?').bind(st, now, s.id).run();
}
// ---- Cancelling ----------------------------------------------------------------------------------------------------
// Cancelling is always free, and can be done here in a tap. There are two ways:
//   end    the plan carries on to the end of what is paid, then stops (it can be kept on until then: 'keep')
//   now    the plan stops today, and the days not used are paid back to the card
// 'quote' only says what each would mean: the date it would stop, and what would be paid back.
// Whatever was sent stays exactly as it is.
const DAY = 24 * 3600 * 1000;
function periodOf(s) {
  const it = s && s.items && s.items.data && s.items.data[0];
  const a = +(s.current_period_start || (it && it.current_period_start) || 0) * 1000, b = +(s.current_period_end || (it && it.current_period_end) || 0) * 1000;
  return { from: a, to: b };
}
// The share of the latest payment for the days not yet used, in the currency's smallest unit. Today counts as used.
export function unused(paid, from, to, now) {
  if (!(paid > 0) || !(to > from) || now >= to) return 0;
  const left = Math.floor((to - Math.max(now, from)) / DAY) * DAY;
  return Math.max(0, Math.min(paid, Math.floor(paid * left / (to - from))));
}
export async function cancel(env, pid, how, now = Date.now(), call = null) {
  if (['quote', 'end', 'keep', 'now'].indexOf(how) < 0) throw httpError(400, 'Please choose how to cancel.');
  const d = db(env), row = await d.prepare('SELECT sub, status, start, term, ends FROM plans WHERE pid = ?').bind(pid).first();
  if (!row || !LIVE.includes(row.status)) throw httpError(409, 'This plan has already stopped.');
  // Test mode: no payments, so nothing is paid back.
  if (row.sub === 'test' || (!env.STRIPE_SECRET_KEY && !call)) {
    const to = periodEnd(row.start, row.term);
    if (how === 'quote') return { ends: to, back: 0, currency: '' };
    if (how === 'end') await d.prepare('UPDATE plans SET ends = ? WHERE pid = ?').bind(to, pid).run();
    if (how === 'keep') await d.prepare('UPDATE plans SET ends = 0 WHERE pid = ?').bind(pid).run();
    if (how === 'now') { await d.prepare("UPDATE plans SET status = 'canceled', ends = ?, updated = ? WHERE pid = ?").bind(now, now, pid).run(); await d.prepare("UPDATE subs SET status = 'canceled', updated = ? WHERE pid = ?").bind(now, pid).run(); }
    return { ends: how === 'now' ? now : how === 'keep' ? 0 : to, back: 0, currency: '', email: '' };
  }
  const go = call || (async (method, path, body) => {
    const r = await fetch('https://api.stripe.com/v1' + path, { method, headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded', ...(method === 'GET' ? {} : { 'Idempotency-Key': pid + ':' + how + ':' + path + ':' + Math.floor(now / 60000) }) },
      body: body ? Object.keys(body).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(body[k])).join('&') : undefined });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw httpError(502, 'That could not be done just now. Please try again in a moment.'); return j;
  });
  const sid = encodeURIComponent(row.sub), s = await go('GET', '/subscriptions/' + sid), per = periodOf(s);
  // The latest successful payment, and how much of it has already been paid back.
  let ch = null;
  if (s.customer) { const cs = await go('GET', '/charges?limit=5&customer=' + encodeURIComponent(s.customer)); ch = ((cs && cs.data) || []).find(c => c.paid && c.status === 'succeeded' && !c.refunded) || null; }
  const back = ch && ch.created * 1000 >= per.from - DAY ? Math.min(unused(ch.amount, per.from, per.to, now), ch.amount - (ch.amount_refunded || 0)) : 0;
  let email = '';
  if (s.customer && how !== 'quote') { try { const c = await go('GET', '/customers/' + encodeURIComponent(s.customer)); email = (c && c.email) || ''; } catch (err) {} }
  if (how === 'quote') return { ends: per.to, back, currency: ch ? ch.currency : '' };
  if (how === 'end' || how === 'keep') {
    await go('POST', '/subscriptions/' + sid, { cancel_at_period_end: how === 'end' ? 'true' : 'false' });
    await d.prepare('UPDATE plans SET ends = ?, updated = ? WHERE pid = ?').bind(how === 'end' ? per.to : 0, now, pid).run();
    return { ends: how === 'end' ? per.to : 0, back: 0, currency: '', email };
  }
  await go('DELETE', '/subscriptions/' + sid);
  if (back > 0) await go('POST', '/refunds', { charge: ch.id, amount: String(back), reason: 'requested_by_customer' });
  await d.prepare("UPDATE plans SET status = 'canceled', ends = ?, updated = ? WHERE pid = ?").bind(now, now, pid).run();
  await d.prepare("UPDATE subs SET status = 'canceled', updated = ? WHERE pid = ?").bind(now, pid).run();
  return { ends: now, back, currency: ch ? ch.currency : '', email };
}
// Where the plan's owner changes their card: Stripe's own page.
export async function portal(env, pid, back) {
  const row = await db(env).prepare('SELECT sub FROM plans WHERE pid = ?').bind(pid).first();
  if (!row || row.sub === 'test' || !env.STRIPE_SECRET_KEY) throw httpError(503, 'That page is not available yet.');
  const auth = { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY };
  const s = await (await fetch('https://api.stripe.com/v1/subscriptions/' + encodeURIComponent(row.sub), { headers: auth })).json();
  if (!s || !s.customer) throw httpError(502, 'That page could not be reached. Please try again in a moment.');
  const p = await (await fetch('https://api.stripe.com/v1/billing_portal/sessions', { method: 'POST', headers: { ...auth, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'customer=' + encodeURIComponent(s.customer) + '&return_url=' + encodeURIComponent(back) })).json();
  if (!p || !p.url) throw httpError(502, 'That page could not be reached. Please try again in a moment.');
  return { url: p.url };
}

// ---- Signing in again with an email link -------------------------------------------------------------------------
// The plan is found by a fingerprint of the email on its payment, so the address itself is never kept. A link is good
// for fifteen minutes, once, and only in the browser that asked for it. The answer to asking is always the same,
// whether or not a plan is found, so nobody can use it to learn who has one.
const LINK_LIFE = 15 * 60 * 1000, HOUR = 3600 * 1000;
export const cleanEmail = e => { e = String(e || '').trim().toLowerCase(); return e.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(e) ? e : ''; };
export async function emailHash(env, email) { const e = cleanEmail(email); return e ? (await hmac(env, 'email:' + e)).slice(0, 32) : ''; }
const goodBind = b => typeof b === 'string' && /^[A-Za-z0-9_-]{22,64}$/.test(b);
// The plan for an email: by the fingerprint, or, for a plan bought before emails were kept, by asking Stripe who has
// that email and which subscription is theirs.
async function planFor(env, email, ask) {
  const d = db(env), eh = await emailHash(env, email); if (!eh) return null;
  let row = await d.prepare('SELECT pid FROM plans WHERE eh = ? ORDER BY updated DESC LIMIT 1').bind(eh).first();
  if (row) return row.pid;
  if (!env.STRIPE_SECRET_KEY && !ask) return null;
  try {
    const get = ask || (async path => (await fetch('https://api.stripe.com/v1' + path, { headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY } })).json());
    const cs = await get('/customers?limit=10&email=' + encodeURIComponent(cleanEmail(email)));
    for (const c of (cs && cs.data) || []) {
      const ss = await get('/subscriptions?status=all&limit=20&customer=' + encodeURIComponent(c.id));
      for (const s of (ss && ss.data) || []) {
        row = await d.prepare('SELECT pid FROM plans WHERE sub = ?').bind(s.id).first();
        if (row) { await d.prepare("UPDATE plans SET eh = ? WHERE pid = ? AND eh = ''").bind(eh, row.pid).run(); return row.pid; }
      }
    }
  } catch (err) { console.error('Plan look-up failed', err && err.message); }
  return null;
}
// Asked for: a link is made and handed to send(link) when a plan is found and this plan has not asked too often.
export async function askSignin(env, email, bind, origin, send, now = Date.now(), ask = null) {
  if (!cleanEmail(email) || !goodBind(bind)) throw httpError(400, 'Please enter the email you paid with.');
  const d = db(env); await d.prepare('DELETE FROM signins WHERE exp < ?').bind(now - 24 * HOUR).run();
  const pid = await planFor(env, email, ask); if (!pid) return null;
  const recent = await d.prepare('SELECT COUNT(*) AS n FROM signins WHERE pid = ? AND made > ?').bind(pid, now - HOUR).first();
  if (recent && recent.n >= 3) return null;
  const raw = crypto.getRandomValues(new Uint8Array(32)); let token = ''; raw.forEach(b => token += b.toString(16).padStart(2, '0'));
  await d.prepare('INSERT INTO signins (th, pid, bh, exp, used, made) VALUES (?, ?, ?, ?, 0, ?)').bind(await hmac(env, 'signin:' + token), pid, await hmac(env, 'bind:' + bind), now + LINK_LIFE, now).run();
  const link = origin + '/?signin=' + token;
  await send(link);
  return link;
}
// The link opened (and Continue pressed): the plan, if the link is live and this is the browser that asked.
export async function useSignin(env, token, bind, now = Date.now()) {
  const bad = httpError(400, 'This link has run out or was already used. Please ask for a new one.');
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token) || !goodBind(bind)) throw bad;
  const d = db(env), th = await hmac(env, 'signin:' + token), row = await d.prepare('SELECT pid, bh, exp, used FROM signins WHERE th = ?').bind(th).first();
  if (!row || row.used || row.exp < now) throw bad;
  if (!sameText(row.bh, await hmac(env, 'bind:' + bind))) throw httpError(403, 'Please open this link in the same browser where you asked for it, or ask for a new one.');
  const took = await d.prepare('UPDATE signins SET used = 1 WHERE th = ? AND used = 0 AND exp >= ?').bind(th, now).run();
  if (took.meta && took.meta.changes === 0) throw bad;
  return { pid: row.pid, key: await planKey(env, row.pid), ...(await status(env, row.pid, now)) };
}
