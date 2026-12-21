// Reply reminders ("chase-ups") for invitations.
// A host may ask that guests be reminded until they reply. A guest who agrees ("Remind me later") allows notifications
// on their own phone; the phone gives a push address, kept here beside the invitation's fingerprint. On a timer, each
// address that is due is sent an empty push: the words of the notification are put together on the guest's phone, from
// what it already holds, so nothing about the invitation is ever sent to or through this server.
// Reminders stop when the guest replies, when the event has passed, after MAX_SENDS, or when the phone refuses.
import { httpError, isFingerprint } from './card.js';
import { verifyFingerprint } from './signing.js';

const MAX_SENDS = 72, MAX_PER_INVITATION = 1000, DAY = 86400000, YEAR = 366 * DAY;
const isGid = g => typeof g === 'string' && /^[0-9a-f]{16}$/.test(g);
// Only the push services of the phone and browser makers are ever called.
const HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.apple\.com$/, /^updates\.push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];
export function goodEndpoint(u) {
  if (typeof u !== 'string' || u.length > 700) return '';
  try { const x = new URL(u); return x.protocol === 'https:' && !x.username && HOSTS.some(h => h.test(x.hostname)) ? x.href : ''; } catch { return ''; }
}
// Hours between reminders: hourly, every 3 hours, daily or monthly (30 days); -1 is a single reminder on a chosen day.
export const goodEvery = n => (n === 1 || n === 3 || n === 24 || n === 720 || n === -1 ? n : 0);
function db(env) { if (!env.DB) throw httpError(503, 'Reminders are not switched on yet.'); return env.DB; }

export function publicKey(env) {
  if (!env.VAPID_PUBLIC || !env.VAPID_PRIVATE) throw httpError(503, 'Reminders are not switched on yet.');
  return { key: env.VAPID_PUBLIC };
}

async function checked(env, body) {
  if (!isFingerprint(body.fp) || !isGid(body.gid) || typeof body.sig !== 'string' || body.sig.length > 200) throw httpError(400, 'That could not be read. Please try again.');
  if (!await verifyFingerprint(env, body.fp, body.sig)) throw httpError(403, 'This invitation could not be checked.');
}
export async function subscribe(env, body, now = Date.now()) {
  publicKey(env); await checked(env, body);
  const endpoint = goodEndpoint(body.endpoint), every = goodEvery(body.every);
  if (!endpoint || !every) throw httpError(400, 'Reminders could not be switched on for this phone.');
  const d = db(env);
  // Already replied: there is nothing to chase.
  if (await d.prepare('SELECT 1 AS x FROM rsvps WHERE fp = ? AND gid = ?').bind(body.fp, body.gid).first()) return { ok: true, replied: true };
  const n = await d.prepare('SELECT COUNT(*) AS n FROM push_subs WHERE fp = ?').bind(body.fp).first();
  if (n && n.n >= MAX_PER_INVITATION) throw httpError(429, 'This invitation has as many reminders as it can take.');
  // Until the event, where the phone says when that is; never longer than sixty days.
  // Monthly and one-day reminders may look further ahead: up to a year.
  const cap = every === 720 || every === -1 ? YEAR : 60 * DAY;
  const until = Math.min(Number.isFinite(body.until) && body.until > now ? body.until : now + cap, now + cap);
  const first = every === -1 ? (Number.isFinite(body.at) && body.at > now && body.at <= until ? body.at : 0) : now + every * 3600000;
  if (!first) throw httpError(400, 'That reminder day has passed.');
  await d.prepare('INSERT INTO push_subs (fp, gid, endpoint, every_h, until, next_at, sent) VALUES (?, ?, ?, ?, ?, ?, 0) ON CONFLICT (fp, gid) DO UPDATE SET endpoint = excluded.endpoint, every_h = excluded.every_h, until = excluded.until, next_at = excluded.next_at')
    .bind(body.fp, body.gid, endpoint, every, until, first).run();
  return { ok: true };
}
// A guest stops their own reminders (they have replied under another name, or changed their mind).
export async function stop(env, body) {
  await checked(env, body);
  await forget(env, body.fp, body.gid);
  return { ok: true };
}
// Called when a reply arrives: that guest is not chased again.
export async function forget(env, fp, gid) {
  if (!env.DB) return;
  try { await env.DB.prepare('DELETE FROM push_subs WHERE fp = ? AND gid = ?').bind(fp, gid).run(); } catch { /* the table arrives with migration 0005 */ }
}

const b64u = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
// The signed note that tells a push service who is calling (RFC 8292). VAPID_PRIVATE is the private key as JWK text.
export async function vapidHeader(env, endpoint, now = Date.now()) {
  const key = await crypto.subtle.importKey('jwk', JSON.parse(env.VAPID_PRIVATE), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = o => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || 'mailto:hello@alwaysyours.io' });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned));
  return 'vapid t=' + unsigned + '.' + b64u(sig) + ', k=' + env.VAPID_PUBLIC;
}

// The timer's work: every address that is due gets one empty push, and its next time is set.
export async function run(env, now = Date.now(), send = fetch) {
  const out = { sent: 0, ended: 0, failed: 0 };
  if (!env.DB || !env.VAPID_PUBLIC || !env.VAPID_PRIVATE) return out;
  const d = env.DB;
  let rows;
  try { rows = (await d.prepare('SELECT fp, gid, endpoint, every_h, until, sent FROM push_subs WHERE next_at <= ? ORDER BY next_at LIMIT 300').bind(now).all()).results || []; } catch { return out; }
  for (const r of rows) {
    const gone = () => d.prepare('DELETE FROM push_subs WHERE fp = ? AND gid = ?').bind(r.fp, r.gid).run();
    if (r.until <= now || r.sent >= MAX_SENDS || !goodEndpoint(r.endpoint)) { await gone(); out.ended++; continue; }
    // A reply that arrived by another road (another device) ends it too.
    if (await d.prepare('SELECT 1 AS x FROM rsvps WHERE fp = ? AND gid = ?').bind(r.fp, r.gid).first()) { await gone(); out.ended++; continue; }
    let status = 0;
    try { status = (await send(r.endpoint, { method: 'POST', headers: { Authorization: await vapidHeader(env, r.endpoint, now), TTL: '3600', Urgency: 'normal', 'Content-Length': '0' } })).status; } catch { status = 0; }
    if (status === 404 || status === 410) { await gone(); out.ended++; continue; }
    const ok = status >= 200 && status < 300;
    if (ok) out.sent++; else out.failed++;
    // A single reminder on a chosen day is done once sent.
    if (r.every_h < 0 && ok) { await gone(); continue; }
    await d.prepare('UPDATE push_subs SET next_at = ?, sent = sent + ? WHERE fp = ? AND gid = ?').bind(now + r.every_h * 3600000, ok ? 1 : 0, r.fp, r.gid).run();
  }
  return out;
}
