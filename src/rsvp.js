// Replies to an invitation ("Will you be there?").
// Privacy: a reply (the guest's name and their yes or no) is locked in the guest's browser with a key made from the
// invitation itself, which only lives after the # in its link. This server stores the locked text and cannot read it.
// Writing needs the invitation's genuine signature, so only people holding a real, paid-for link can reply.
// Reading the list needs the host's key, which is given once, to whoever made the invitation.
import { httpError, isFingerprint } from './card.js';
import { hmac, sameText } from './token.js';
import { verifyFingerprint } from './signing.js';

const MAX_GUESTS = 1000;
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
  await d.prepare('INSERT INTO rsvps (fp, gid, data, updated) VALUES (?, ?, ?, ?) ON CONFLICT (fp, gid) DO UPDATE SET data = excluded.data, updated = excluded.updated')
    .bind(body.fp, body.gid, body.data, Date.now()).run();
  return { ok: true };
}

export async function list(env, body) {
  if (!isFingerprint(body.fp) || typeof body.key !== 'string' || !sameText(body.key, await hostKey(env, body.fp))) throw httpError(403, 'Only the host can see the replies.');
  const rows = await db(env).prepare('SELECT gid, data, updated FROM rsvps WHERE fp = ? ORDER BY updated').bind(body.fp).all();
  return { replies: (rows.results || []).map(r => ({ gid: r.gid, data: r.data, at: r.updated })) };
}
