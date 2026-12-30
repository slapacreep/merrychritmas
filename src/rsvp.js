// Replies to an invitation ("Will you be there?").
// Privacy: a reply (the guest's name and their yes or no) is locked in the guest's browser with a key made from the
// invitation itself, which only lives after the # in its link. This server stores the locked text and cannot read it.
// Writing needs the invitation's genuine signature, so only people holding a real, paid-for link can reply.
// Reading the list needs the host's key, which is given once, to whoever made the invitation.
import { httpError, isFingerprint } from './card.js';
import { hmac, sameText } from './token.js';
import { verifyFingerprint } from './signing.js';
import { goodEndpoint, vapidHeader } from './chase.js';

const MAX_GUESTS = 100;
const isGid = g => typeof g === 'string' && /^[0-9a-f]{16}$/.test(g);
const isData = d => typeof d === 'string' && d.length >= 40 && d.length <= 1600 && /^[A-Za-z0-9_-]+$/.test(d);

function db(env) {
  if (!env.DB) throw httpError(503, 'Replies are not switched on yet.');
  return env.DB;
}
export async function hostKey(env, fp) {
  return (await hmac(env, 'rsvp:' + fp)).slice(0, 32);
}

export async function reply(env, body) {
  if (!isFingerprint(body.fp) || !isGid(body.gid) || !isData(body.data) || typeof body.sig !== 'string' || body.sig.length > 200) throw httpError(400, 'That reply could not be read. Please try again.');
  if (!await verifyFingerprint(env, body.fp, body.sig)) throw httpError(403, 'This invitation could not be checked.');
  const d = db(env);
  const had = await d.prepare('SELECT 1 AS x FROM rsvps WHERE fp = ? AND gid = ?').bind(body.fp, body.gid).first();
  if (!had) {
    const n = await d.prepare('SELECT COUNT(*) AS n FROM rsvps WHERE fp = ?').bind(body.fp).first();
    if (n && n.n >= MAX_GUESTS) throw httpError(429, 'This invitation has had as many replies as it can take.');
  }
  // An invitation with a set number of places: only whether this guest is coming is noted beside the locked reply, so
  // everyone can be told how many places are left. The place is taken in one step, so two people can never have the last one.
  if (body.cap !== undefined) {
    const cap = Math.round(+body.cap); if (!(cap >= 1 && cap <= 100)) throw httpError(400, 'That reply could not be read. Please try again.');
    if (body.yes === 1) {
      const r = await d.prepare('INSERT INTO rsvp_seats (fp, gid) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM rsvp_seats WHERE fp = ?1 AND gid <> ?2) < ?3 ON CONFLICT (fp, gid) DO NOTHING').bind(body.fp, body.gid, cap).run();
      const mine = r && r.meta && r.meta.changes ? 1 : await d.prepare('SELECT 1 AS x FROM rsvp_seats WHERE fp = ? AND gid = ?').bind(body.fp, body.gid).first();
      if (!mine) throw httpError(409, 'Every place is taken.');
    } else await d.prepare('DELETE FROM rsvp_seats WHERE fp = ? AND gid = ?').bind(body.fp, body.gid).run();
  }
  await d.prepare('INSERT INTO rsvps (fp, gid, data, updated) VALUES (?, ?, ?, ?) ON CONFLICT (fp, gid) DO UPDATE SET data = excluded.data, updated = excluded.updated')
    .bind(body.fp, body.gid, body.data, Date.now()).run();
  return { ok: true };
}

// How many places are taken, for anyone holding the invitation. A number, and nothing about who.
export async function seats(env, body) {
  if (!isFingerprint(body.fp) || typeof body.sig !== 'string' || body.sig.length > 200 || !await verifyFingerprint(env, body.fp, body.sig)) throw httpError(403, 'This invitation could not be checked.');
  const r = await db(env).prepare('SELECT COUNT(*) AS n FROM rsvp_seats WHERE fp = ?').bind(body.fp).first();
  return { taken: (r && r.n) || 0 };
}

export async function list(env, body) {
  if (!isFingerprint(body.fp) || typeof body.key !== 'string' || !sameText(body.key, await hostKey(env, body.fp))) throw httpError(403, 'Only the host can see the replies.');
  const rows = await db(env).prepare('SELECT gid, data, updated FROM rsvps WHERE fp = ? ORDER BY updated').bind(body.fp).all();
  return { replies: (rows.results || []).map(r => ({ gid: r.gid, data: r.data, at: r.updated })) };
}

// How many replies, and when the last one came: so the host's phone can tell whether there is something new.
async function hostChecked(env, body) {
  if (!isFingerprint(body.fp) || typeof body.key !== 'string' || !sameText(body.key, await hostKey(env, body.fp))) throw httpError(403, 'Only the host can see the replies.');
}
export async function count(env, body) {
  await hostChecked(env, body);
  const r = await db(env).prepare('SELECT COUNT(*) AS n, MAX(updated) AS at FROM rsvps WHERE fp = ?').bind(body.fp).first();
  return { n: (r && r.n) || 0, at: (r && r.at) || 0 };
}
// The host asks to be told when a guest replies: their phone's push address is kept beside the invitation.
export async function watch(env, body, now = Date.now()) {
  await hostChecked(env, body);
  if (!env.VAPID_PUBLIC || !env.VAPID_PRIVATE) throw httpError(503, 'Notifications are not switched on yet.');
  const endpoint = goodEndpoint(body.endpoint);
  if (!endpoint) throw httpError(400, 'Notifications could not be switched on for this phone.');
  await db(env).prepare('INSERT INTO host_subs (fp, endpoint, updated) VALUES (?, ?, ?) ON CONFLICT (fp) DO UPDATE SET endpoint = excluded.endpoint, updated = excluded.updated').bind(body.fp, endpoint, now).run();
  return { ok: true };
}
// A guest has replied: one empty push to the host's phone, if they asked.
export async function notifyHost(env, fp, now = Date.now(), send = fetch) {
  if (!env.DB || !env.VAPID_PUBLIC || !env.VAPID_PRIVATE) return { sent: 0 };
  let row;
  try { row = await env.DB.prepare('SELECT endpoint FROM host_subs WHERE fp = ?').bind(fp).first(); } catch { return { sent: 0 }; } // the table arrives with migration 0016
  if (!row || !goodEndpoint(row.endpoint)) return { sent: 0 };
  let status = 0;
  try { status = (await send(row.endpoint, { method: 'POST', headers: { Authorization: await vapidHeader(env, row.endpoint, now), TTL: '86400', Urgency: 'normal', 'Content-Length': '0' } })).status; } catch { status = 0; }
  if (status === 404 || status === 410) await env.DB.prepare('DELETE FROM host_subs WHERE fp = ?').bind(fp).run();
  return { sent: status >= 200 && status < 300 ? 1 : 0 };
}
