// Workplaces: seats a company pays for by the month, and the schedule, tasks, notices and time off its people share.
// Privacy: the company's secret is made in the first administrator's browser and passed on only inside the join link
// (after the #, which is never sent here). Everything readable (names, brand, shifts, notices) is locked with it first,
// so this server holds text it cannot open. What a person keeps in their own Lifekeeper never leaves their phone, and
// no administrator can see it. The server decides only who may read and write, and that people never outnumber seats.
import { httpError } from './card.js';
import { hmac, sameText } from './token.js';
import { validId } from './files.js';

const LIVE = ['active', 'trialing', 'past_due'], FRESH = 6 * 3600 * 1000, DAY = 864e5;
const MAX_ITEMS = 6000, KEEP_DAYS = 400, GONE_DAYS = 180;
const num = (v, d) => { const n = parseInt(v || '', 10); return n > 0 ? n : d; };
export const seatPence = env => num(env.SEAT_PENCE, 999);
export const MIN_SEATS = 2, MAX_SEATS = 500;
export const goodSeats = n => { n = Math.floor(+n); return n >= MIN_SEATS && n <= MAX_SEATS ? n : 0; };
const sealed = (d, max) => typeof d === 'string' && d.length >= 24 && d.length <= max && /^[A-Za-z0-9_-]+$/.test(d);
const isCode = c => typeof c === 'string' && /^[A-Za-z0-9_-]{22,43}$/.test(c);
// What an administrator alone may write, and what anyone may write about themselves.
const ADMIN = ['shift', 'news', 'task', 'offr'], OWN = ['off', 'tick'];
const rid = () => { const b = crypto.getRandomValues(new Uint8Array(16)); let s = ''; b.forEach(x => s += String.fromCharCode(x)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };

function db(env) { if (!env.DB) throw httpError(503, 'Workplaces are not switched on yet.'); return env.DB; }
export const memberKey = async (env, tid, mid) => (await hmac(env, 'team:' + tid + ':' + mid)).slice(0, 40);
const codeHash = async (env, tid, code) => (await hmac(env, 'teamcode:' + tid + ':' + code)).slice(0, 40);

// Everything below begins here: who is asking, and whether they still belong. A removed person's key is good for nothing.
async function who(env, b, admin) {
  if (!b || !validId(b.tid) || !validId(b.mid) || typeof b.key !== 'string' || !sameText(b.key, await memberKey(env, b.tid, b.mid))) throw httpError(403, 'You are not in this workplace on this phone.');
  const me = await db(env).prepare('SELECT role FROM team_members WHERE tid = ? AND mid = ?').bind(b.tid, b.mid).first();
  if (!me) throw httpError(403, 'You are no longer in this workplace.');
  if (admin && me.role !== 'a') throw httpError(403, 'Only a super user can do that.');
  return { tid: b.tid, mid: b.mid, role: me.role };
}
const stripeCall = (env, call) => call || (async (method, path, body) => {
  const r = await fetch('https://api.stripe.com/v1' + path, { method, headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded' }, body: body ? Object.keys(body).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(body[k])).join('&') : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('Stripe', r.status, j && j.error && j.error.message); throw httpError(r.status === 402 ? 402 : 502, r.status === 402 ? 'The card was declined. Nothing has changed.' : 'That could not be done just now. Please try again in a moment.'); }
  return j;
});
const itemOf = s => s && s.items && s.items.data && s.items.data[0];
const endOf = s => (s && (s.cancel_at_period_end || s.cancel_at)) ? (+s.cancel_at || +s.current_period_end || +((itemOf(s) || {}).current_period_end) || 0) * 1000 : 0;

async function team(env, tid, now, call) {
  const d = db(env), t = await d.prepare('SELECT tid, seats, sub, status, ends, brand, ch, updated FROM teams WHERE tid = ?').bind(tid).first();
  if (!t) throw httpError(404, 'This workplace could not be found.');
  if (t.sub !== 'test' && (env.STRIPE_SECRET_KEY || call) && now - t.updated >= FRESH) {
    try { const s = await stripeCall(env, call)('GET', '/subscriptions/' + encodeURIComponent(t.sub)); if (s && s.status) { t.status = String(s.status); t.ends = endOf(s); t.seats = num((itemOf(s) || {}).quantity, t.seats); await d.prepare('UPDATE teams SET status = ?, ends = ?, seats = ?, updated = ? WHERE tid = ?').bind(t.status, t.ends, t.seats, now, tid).run(); } } catch (err) {}
  }
  if (t.sub === 'test' && t.ends && now >= t.ends) t.status = 'canceled';
  t.live = LIVE.includes(t.status);
  return t;
}
const needLive = t => { if (!t.live) throw httpError(402, 'This workplace\u2019s plan has ended. A super user can start it again.'); };

// Seats paid for: the workplace is made, with the buyer as its first administrator. Asking twice changes nothing and
// gives the same person back, so a lost connection after paying loses nothing. Only ever that first person: once they
// are removed their key opens nothing, so an old payment shown again lets nobody back in.
export async function open(env, tid, seats, sub, now = Date.now()) {
  if (!validId(tid)) throw httpError(400, 'Your workplace could not be read. Please try again.');
  const d = db(env), mid = (await hmac(env, 'teamfirst:' + tid)).slice(0, 22); sub = String(sub || 'test');
  await d.prepare('INSERT INTO teams (tid, seats, sub, status, made, updated) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (tid) DO NOTHING').bind(tid, seats, sub, 'active', now, now).run();
  const t = await d.prepare('SELECT sub, status, ends FROM teams WHERE tid = ?').bind(tid).first(), over = !LIVE.includes(t.status) || (sub === 'test' && t.ends && now >= t.ends);
  // Paid for again after it had ended: the same workplace carries on. Stripe's own word on that subscription is asked
  // the next time anyone opens it (updated = 0), so an old one shown again cannot bring it back.
  if (over && (sub === 'test' || t.sub !== sub)) await d.prepare("UPDATE teams SET sub = ?, status = 'active', seats = ?, ends = 0, updated = ? WHERE tid = ?").bind(sub, seats, sub === 'test' ? now : 0, tid).run();
  await d.prepare("INSERT INTO team_members (tid, mid, role, joined) SELECT ?, ?, 'a', ? WHERE NOT EXISTS (SELECT 1 FROM team_members WHERE tid = ?)").bind(tid, mid, now, tid).run();
  return { tid, mid, key: await memberKey(env, tid, mid) };
}
// The payment page for a number of seats, charged each month in pounds.
export async function checkout(env, b, origin, stripe) {
  const { tid, seats } = b;
  if (!validId(tid)) throw httpError(400, 'Your workplace could not be read. Please try again.');
  // A workplace that is already there can be paid for again only by one of its administrators, and only once it has ended.
  const had = await db(env).prepare('SELECT status FROM teams WHERE tid = ?').bind(tid).first();
  if (had) { await who(env, b, true); if ((await team(env, tid, Date.now())).live) throw httpError(409, 'This workplace is already running.'); }
  if (!goodSeats(seats)) throw httpError(400, 'Please choose from ' + MIN_SEATS + ' to ' + MAX_SEATS + ' seats.');
  if (!env.STRIPE_SECRET_KEY && env.ALLOW_FREE === '1') return { free: true };
  if (!env.STRIPE_SECRET_KEY) throw httpError(503, 'Payments are not switched on yet.');
  const n = String(goodSeats(seats)), s = await stripe('/checkout/sessions', { mode: 'subscription',
    line_items: [{ quantity: n, price_data: { currency: 'gbp', unit_amount: seatPence(env), recurring: { interval: 'month' }, product_data: { name: 'Always Yours, Lifekeeper for work', description: 'One seat for one person' } } }],
    success_url: origin + '/?team={CHECKOUT_SESSION_ID}', cancel_url: origin + '/', metadata: { card: 'team', kind: 'team', team: tid, seats: n, ...(had ? { again: '1' } : {}) }, subscription_data: { metadata: { team: tid } } });
  return { url: s.url, id: s.id };
}
export async function join(env, b, now = Date.now()) {
  if (!b || !validId(b.tid) || !isCode(b.code) || !sealed(b.name, 400)) throw httpError(400, 'That invitation could not be read. Please ask for a new link.');
  const d = db(env), t = await team(env, b.tid, now);
  if (!t.ch || !sameText(t.ch, await codeHash(env, b.tid, b.code))) throw httpError(403, 'This link no longer works. Please ask for a new one.');
  needLive(t);
  // One statement, so two people joining at once can never take the same last seat.
  const mid = rid(), r = await d.prepare("INSERT INTO team_members (tid, mid, role, name, joined, seen) SELECT ?, ?, 'm', ?, ?, ? WHERE (SELECT COUNT(*) FROM team_members WHERE tid = ?) < ?").bind(b.tid, mid, b.name, now, now, b.tid, t.seats).run();
  if (!r.meta || !r.meta.changes) throw httpError(409, 'Every seat is taken. Please ask a super user to add one.');
  return { tid: b.tid, mid, key: await memberKey(env, b.tid, mid) };
}
// Everything this person may see. A request for time off goes to the administrators and the person who asked, nobody else.
export async function sync(env, b, now = Date.now(), call = null) {
  const me = await who(env, b), d = db(env), t = await team(env, me.tid, now, call);
  await d.prepare('UPDATE team_members SET seen = ? WHERE tid = ? AND mid = ? AND seen < ?').bind(now, me.tid, me.mid, now - 36e5).run();
  const ms = await d.prepare('SELECT mid, role, name, joined, seen FROM team_members WHERE tid = ? ORDER BY joined, mid').bind(me.tid).all();
  const it = me.role === 'a' ? await d.prepare('SELECT id, kind, mid, data, at FROM team_items WHERE tid = ? ORDER BY at').bind(me.tid).all()
    : await d.prepare("SELECT id, kind, mid, data, at FROM team_items WHERE tid = ? AND (kind NOT IN ('off', 'offr') OR (kind = 'off' AND mid = ?) OR (kind = 'offr' AND id IN (SELECT id || '-r' FROM team_items WHERE tid = ? AND kind = 'off' AND mid = ?))) ORDER BY at").bind(me.tid, me.mid, me.tid, me.mid).all();
  return { me: me.mid, role: me.role, live: t.live, seats: t.seats, ends: t.ends, brand: t.brand, open: !!t.ch, price: seatPence(env), members: (ms.results || []).map(m => me.role === 'a' || m.mid === me.mid ? m : { mid: m.mid, role: m.role, name: m.name }), items: it.results || [] };
}
export async function put(env, b, now = Date.now()) {
  const me = await who(env, b), d = db(env); needLive(await team(env, me.tid, now));
  const bad = httpError(400, 'That could not be read. Please try again.'), list = Array.isArray(b.items) ? b.items : [];
  if (!list.length || list.length > 50) throw bad;
  const held = await d.prepare('SELECT COUNT(*) AS n FROM team_items WHERE tid = ?').bind(me.tid).first(); let room = MAX_ITEMS - ((held && held.n) || 0);
  const run = [];
  for (const x of list) {
    const k = x && x.kind;
    if (!ADMIN.includes(k) && !OWN.includes(k)) throw bad;
    if (ADMIN.includes(k) && me.role !== 'a') throw httpError(403, 'Only a super user can do that.');
    // An answer to a request for time off is kept beside it: the same number, with -r after it.
    const id = k === 'offr' ? (typeof x.id === 'string' && /-r$/.test(x.id) && validId(x.id.slice(0, -2)) ? x.id : '') : validId(x.id) ? x.id : '';
    if (!id || !sealed(x.data, 9000)) throw bad;
    const had = await d.prepare('SELECT mid, kind FROM team_items WHERE tid = ? AND id = ?').bind(me.tid, id).first();
    if (had && (had.kind !== k || (OWN.includes(k) && had.mid !== me.mid))) throw httpError(403, 'That belongs to someone else.');
    if (!had && --room < 0) throw httpError(429, 'This workplace is full. Remove some older entries first.');
    run.push(d.prepare('INSERT INTO team_items (tid, id, kind, mid, data, at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (tid, id) DO UPDATE SET data = excluded.data, at = excluded.at').bind(me.tid, id, k, had ? had.mid : me.mid, x.data, now));
  }
  await d.batch(run);
  return { ok: true };
}
export async function del(env, b) {
  const me = await who(env, b), d = db(env);
  if (typeof b.id !== 'string' || b.id.length > 24) throw httpError(400, 'That could not be read. Please try again.');
  const r = me.role === 'a' ? await d.prepare('DELETE FROM team_items WHERE tid = ? AND (id = ? OR id = ?)').bind(me.tid, b.id, b.id + '-r').run()
    : await d.prepare("DELETE FROM team_items WHERE tid = ? AND id = ? AND mid = ? AND kind IN ('off', 'tick')").bind(me.tid, b.id, me.mid).run();
  return { ok: true, gone: (r.meta && r.meta.changes) || 0 };
}
export async function brand(env, b, now = Date.now()) {
  const me = await who(env, b, true); if (!sealed(b.data, 130000)) throw httpError(400, 'That picture is too large. Please choose a smaller one.');
  await db(env).prepare('UPDATE teams SET brand = ? WHERE tid = ?').bind(b.data, me.tid).run(); return { ok: true };
}
export async function rename(env, b) {
  const me = await who(env, b); if (!sealed(b.name, 400)) throw httpError(400, 'That could not be read. Please try again.');
  await db(env).prepare('UPDATE team_members SET name = ? WHERE tid = ? AND mid = ?').bind(b.name, me.tid, me.mid).run(); return { ok: true };
}
// The join link's code: a new one ends the last, and 'off' closes the door until another is made.
export async function invite(env, b) {
  const me = await who(env, b, true), code = b.off ? '' : rid();
  await db(env).prepare('UPDATE teams SET ch = ? WHERE tid = ?').bind(code ? await codeHash(env, me.tid, code) : '', me.tid).run(); return { code };
}
export async function member(env, b) {
  const me = await who(env, b, b.who !== b.mid), d = db(env); if (!validId(b.who)) throw httpError(400, 'That could not be read. Please try again.');
  const others = await d.prepare("SELECT COUNT(*) AS n FROM team_members WHERE tid = ? AND role = 'a' AND mid <> ?").bind(me.tid, b.who).first();
  const last = !others || !others.n;
  if (b.act === 'admin') { if (me.role !== 'a') throw httpError(403, 'Only a super user can do that.'); await d.prepare("UPDATE team_members SET role = 'a' WHERE tid = ? AND mid = ?").bind(me.tid, b.who).run(); return { ok: true }; }
  if (b.act !== 'member' && b.act !== 'remove') throw httpError(400, 'That could not be read. Please try again.');
  const him = await d.prepare('SELECT role FROM team_members WHERE tid = ? AND mid = ?').bind(me.tid, b.who).first(); if (!him) return { ok: true };
  if (him.role === 'a' && last) throw httpError(409, 'A workplace needs at least one super user. Make someone else one first.');
  if (b.act === 'member') await d.prepare("UPDATE team_members SET role = 'm' WHERE tid = ? AND mid = ?").bind(me.tid, b.who).run();
  else { await d.prepare('DELETE FROM team_members WHERE tid = ? AND mid = ?').bind(me.tid, b.who).run(); await d.prepare("DELETE FROM team_items WHERE tid = ? AND mid = ? AND kind IN ('off', 'tick')").bind(me.tid, b.who).run(); }
  return { ok: true };
}
// More seats, or fewer (never fewer than there are people). Stripe charges or credits the days left of the month.
export async function seats(env, b, now = Date.now(), call = null) {
  const me = await who(env, b, true), n = goodSeats(b.seats), d = db(env), t = await team(env, me.tid, now, call); needLive(t);
  if (!n) throw httpError(400, 'Please choose from ' + MIN_SEATS + ' to ' + MAX_SEATS + ' seats.');
  const c = await d.prepare('SELECT COUNT(*) AS n FROM team_members WHERE tid = ?').bind(me.tid).first();
  if (c && c.n > n) throw httpError(409, 'There are ' + c.n + ' people here. Remove someone first.');
  if (n === t.seats) return { seats: n };
  if (t.sub !== 'test') { const go = stripeCall(env, call), s = await go('GET', '/subscriptions/' + encodeURIComponent(t.sub)), it = itemOf(s); if (!it) throw httpError(502, 'That could not be done just now. Please try again in a moment.');
    await go('POST', '/subscriptions/' + encodeURIComponent(t.sub), { 'items[0][id]': it.id, 'items[0][quantity]': String(n), proration_behavior: n > t.seats ? 'always_invoice' : 'create_prorations', payment_behavior: 'error_if_incomplete' }); }
  await d.prepare('UPDATE teams SET seats = ?, updated = ? WHERE tid = ?').bind(n, now, me.tid).run(); return { seats: n };
}
export async function cancel(env, b, now = Date.now(), call = null) {
  const me = await who(env, b, true), t = await team(env, me.tid, now, call), keep = b.how === 'keep'; needLive(t);
  let ends = keep ? 0 : now + 30 * DAY;
  if (t.sub !== 'test') { const s = await stripeCall(env, call)('POST', '/subscriptions/' + encodeURIComponent(t.sub), { cancel_at_period_end: keep ? 'false' : 'true' }); ends = keep ? 0 : endOf(s); }
  await db(env).prepare('UPDATE teams SET ends = ?, updated = ? WHERE tid = ?').bind(ends, now, me.tid).run(); return { ends };
}
export async function portal(env, b, back, call = null) {
  const me = await who(env, b, true), t = await team(env, me.tid, Date.now(), call); if (t.sub === 'test' || (!env.STRIPE_SECRET_KEY && !call)) throw httpError(503, 'That page is not available yet.');
  const go = stripeCall(env, call), s = await go('GET', '/subscriptions/' + encodeURIComponent(t.sub)); if (!s.customer) throw httpError(502, 'That page could not be reached. Please try again in a moment.');
  return { url: (await go('POST', '/billing_portal/sessions', { customer: s.customer, return_url: back })).url };
}
export async function fromStripe(env, s, now = Date.now()) {
  if (!s || !s.id || !env.DB) return;
  try { await env.DB.prepare('UPDATE teams SET status = ?, ends = ?, seats = CASE WHEN ? > 0 THEN ? ELSE seats END, updated = ? WHERE sub = ?').bind(String(s.status || 'canceled'), endOf(s), num((itemOf(s) || {}).quantity, 0), num((itemOf(s) || {}).quantity, 0), now, s.id).run(); } catch (err) { /* the table arrives with migration 0023 */ }
}
// The timer: entries over thirteen months old, and workplaces whose plan ended half a year ago, are cleared away.
export async function sweep(env, now = Date.now()) {
  if (!env.DB) return; try {
    await env.DB.prepare('DELETE FROM team_items WHERE at < ?').bind(now - KEEP_DAYS * DAY).run();
    const old = "SELECT tid FROM teams WHERE status NOT IN ('active', 'trialing', 'past_due') AND updated < ?", cut = now - GONE_DAYS * DAY;
    await env.DB.prepare('DELETE FROM team_items WHERE tid IN (' + old + ')').bind(cut).run(); await env.DB.prepare('DELETE FROM team_members WHERE tid IN (' + old + ')').bind(cut).run(); await env.DB.prepare("DELETE FROM teams WHERE status NOT IN ('active', 'trialing', 'past_due') AND updated < ?").bind(cut).run();
  } catch (err) {}
}
