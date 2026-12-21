// Check-ins on a shared itinerary or to-do list: who has ticked off which step.
// Privacy: each person's check-in (their name, an optional small photo, and the steps they have done) is locked in
// their browser with a key made from the list's own link, as replies are. This server stores locked text only.
// Writing, and reading the group's progress, need the list's genuine signature: only people holding the real link.
// The sender reads it with their own key (the same one that reads replies).
import { httpError, isFingerprint } from './card.js';
import { sameText } from './token.js';
import { verifyFingerprint } from './signing.js';
import { hostKey } from './rsvp.js';

const MAX_PEOPLE = 200;
const isGid = g => typeof g === 'string' && /^[0-9a-f]{16}$/.test(g);
const isData = d => typeof d === 'string' && d.length >= 40 && d.length <= 24000 && /^[A-Za-z0-9_-]+$/.test(d);
const isSig = s => typeof s === 'string' && s.length > 10 && s.length <= 200;

function db(env) {
  if (!env.DB) throw httpError(503, 'Check-ins are not switched on yet.');
  return env.DB;
}
async function allowed(env, body) {
  if (!isFingerprint(body.fp)) throw httpError(400, 'That list could not be read.');
  if (typeof body.key === 'string' && sameText(body.key, await hostKey(env, body.fp))) return;
  if (isSig(body.sig) && await verifyFingerprint(env, body.fp, body.sig)) return;
  throw httpError(403, 'This list could not be checked.');
}
export async function check(env, body, now = Date.now()) {
  if (!isFingerprint(body.fp) || !isGid(body.gid) || !isData(body.data) || !isSig(body.sig)) throw httpError(400, 'That could not be saved. Please try again.');
  if (!await verifyFingerprint(env, body.fp, body.sig)) throw httpError(403, 'This list could not be checked.');
  const d = db(env);
  const had = await d.prepare('SELECT 1 AS x FROM steps WHERE fp = ? AND gid = ?').bind(body.fp, body.gid).first();
  if (!had) {
    const n = await d.prepare('SELECT COUNT(*) AS n FROM steps WHERE fp = ?').bind(body.fp).first();
    if (n && n.n >= MAX_PEOPLE) throw httpError(429, 'This list has as many people as it can take.');
  }
  await d.prepare('INSERT INTO steps (fp, gid, data, updated) VALUES (?, ?, ?, ?) ON CONFLICT (fp, gid) DO UPDATE SET data = excluded.data, updated = excluded.updated')
    .bind(body.fp, body.gid, body.data, now).run();
  return { ok: true };
}
export async function list(env, body) {
  await allowed(env, body);
  const rows = await db(env).prepare('SELECT gid, data, updated FROM steps WHERE fp = ? ORDER BY updated').bind(body.fp).all();
  return { people: (rows.results || []).map(r => ({ gid: r.gid, data: r.data, at: r.updated })) };
}
// How many, and when the last check-in came: so the sender's phone can tell whether there is something new.
export async function count(env, body) {
  if (!isFingerprint(body.fp) || typeof body.key !== 'string' || !sameText(body.key, await hostKey(env, body.fp))) throw httpError(403, 'Only the sender can see this.');
  let r = null;
  try { r = await db(env).prepare('SELECT COUNT(*) AS n, MAX(updated) AS at FROM steps WHERE fp = ?').bind(body.fp).first(); } catch { r = null; } // the table arrives with migration 0019
  return { n: (r && r.n) || 0, at: (r && r.at) || 0 };
}
