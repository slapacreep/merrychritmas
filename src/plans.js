// The yearly plan: one subscription for a number of sends each year. There are no accounts: the plan is a random id
// made on the sender's phone, and a key only that phone is given. Whoever holds both may send on it.
// What is sent stays for good. If the plan ends, nothing more can be sent or changed until it is renewed.
import { httpError } from './card.js';
import { hmac, sameText } from './token.js';
import { validId } from './files.js';

const LIVE = ['active', 'trialing', 'past_due'];
const FRESH = 6 * 3600 * 1000, YEAR = 365 * 24 * 3600 * 1000;
export const limit = env => { const n = parseInt(env.SENDS_PER_YEAR || '240', 10); return n > 0 ? n : 240; };
// What can be bought: the standard plan (SENDS_PER_YEAR sends for PRICE_PENCE a month, the least anyone pays), then bigger ones
// from PLAN_TIERS, "sends:pence" separated by commas. A bigger plan is never cheaper per send than the standard one.
const EXTRA = '';   // one plan only; PLAN_TIERS can add bigger ones later
export function tiers(env) {
  const base = { sends: limit(env), pence: Math.max(1, parseInt(env.PRICE_PENCE || '799', 10) || 799) }, out = [base];
  String(env.PLAN_TIERS == null ? EXTRA : env.PLAN_TIERS).split(',').forEach(t => {
    const m = /^\s*(\d{1,6}):(\d{1,7})\s*$/.exec(t); if (!m) return;
    const sends = +m[1], pence = +m[2];
    if (sends > base.sends && pence >= base.pence && !out.some(o => o.sends === sends)) out.push({ sends, pence });
  });
  return out.sort((a, b) => a.sends - b.sends);
}
// The plan asked for, or the standard one when it is not on offer.
export const tierFor = (env, sends) => tiers(env).find(t => t.sends === +sends) || tiers(env)[0];
const capOf = (env, row) => row && row.cap > 0 ? row.cap : limit(env);
function db(env) {
  if (!env.DB) throw httpError(503, 'Plans are not switched on yet.');
  return env.DB;
}
export async function planKey(env, pid) { return (await hmac(env, 'plan:' + pid)).slice(0, 32); }
export async function holds(env, pid, key) { return validId(pid) && typeof key === 'string' && sameText(key, await planKey(env, pid)); }

// A plan begins when its first payment is confirmed. Asking twice changes nothing.
export async function open(env, pid, sub, now = Date.now(), ask = null, cap = 0, email = '') {
  const d = db(env); sub = String(sub || 'test');
  const row = await d.prepare('SELECT sub, status, start, sends, updated, cap FROM plans WHERE pid = ?').bind(pid).first(), eh = await emailHash(env, email);
  if (!row) { await d.prepare('INSERT INTO plans (pid, sub, status, start, sends, updated, cap, eh) VALUES (?, ?, ?, ?, 0, ?, ?, ?)').bind(pid, sub, 'active', now, now, tiers(env).some(t => t.sends === +cap) ? +cap : 0, eh).run(); return; }
  if (eh) await d.prepare("UPDATE plans SET eh = ? WHERE pid = ? AND eh = ''").bind(eh, pid).run();
  // Subscribed again after it ended: the same plan carries on with the new subscription, once Stripe itself says
  // that subscription is running (an old payment shown again cannot bring a plan back).
  if (row.sub === sub || LIVE.includes(row.status)) return;
  let status = 'active';
  if (sub !== 'test') {
    try { const s = ask ? await ask(sub) : await (await fetch('https://api.stripe.com/v1/subscriptions/' + encodeURIComponent(sub), { headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY } })).json(); status = String((s && s.status) || 'canceled'); } catch (err) { return; }
  }
  if (!LIVE.includes(status)) return;
  await d.prepare('UPDATE plans SET sub = ?, status = ?, updated = ? WHERE pid = ?').bind(sub, status, now, pid).run();
  await d.prepare('UPDATE subs SET sub = ?, status = ?, updated = ? WHERE pid = ?').bind(sub, status, now, pid).run();
}
// The plan as it stands now: Stripe's own word is asked when ours is more than a few hours old, and the count of
// sends starts again each year from the day the plan began.
async function current(env, pid, now, ask) {
  const d = db(env); let row = await d.prepare('SELECT sub, status, start, sends, updated, cap FROM plans WHERE pid = ?').bind(pid).first();
  if (!row) return null;
  if (row.sub !== 'test' && env.STRIPE_SECRET_KEY && now - row.updated >= FRESH) {
    try {
      const s = ask ? await ask(row.sub) : await (await fetch('https://api.stripe.com/v1/subscriptions/' + encodeURIComponent(row.sub), { headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY } })).json();
      if (s && s.status) { row.status = String(s.status); await d.prepare('UPDATE plans SET status = ?, updated = ? WHERE pid = ?').bind(row.status, now, pid).run(); }
    } catch (err) {}
  }
  if (now >= row.start + YEAR) {
    while (now >= row.start + YEAR) row.start += YEAR;
    row.sends = 0;
    await d.prepare('UPDATE plans SET start = ?, sends = 0 WHERE pid = ?').bind(row.start, pid).run();
  }
  return row;
}
export async function status(env, pid, now = Date.now(), ask = null) {
  const row = await current(env, pid, now, ask), max = capOf(env, row);
  if (!row) return { active: false, left: 0, limit: max };
  return { active: LIVE.includes(row.status), left: Math.max(0, max - row.sends), limit: max };
}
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
      throw httpError(402, 'You have used all your sends for this year.');
    }
    const now2 = await d.prepare('SELECT sends FROM plans WHERE pid = ?').bind(pid).first(); sends = now2 ? now2.sends : sends + 1;
  } else {
    // Already on a plan: another plan's keepsake asked for here moves over, as before; the same plan's costs nothing.
    const had = await d.prepare('SELECT pid FROM subs WHERE cid = ?').bind(cid).first();
    if (had && had.pid !== pid) {
      const bump = await d.prepare('UPDATE plans SET sends = sends + 1 WHERE pid = ? AND sends < ?').bind(pid, max).run();
      if (bump.meta && bump.meta.changes === 0) throw httpError(402, 'You have used all your sends for this year.');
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
  await env.DB.prepare('UPDATE plans SET status = ?, updated = ? WHERE sub = ?').bind(st, now, s.id).run();
  await env.DB.prepare('UPDATE subs SET status = ?, updated = ? WHERE sub = ?').bind(st, now, s.id).run();
}
// Where the plan's owner changes their card or cancels: Stripe's own page.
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
