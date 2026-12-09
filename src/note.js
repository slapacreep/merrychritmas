// An update from the host to every guest ("The venue has changed").
// Privacy: the words are locked in the host's browser with a key made from the invitation itself, which only lives
// after the # in its link. This server keeps the locked text and cannot read it. Posting needs the host's key;
// reading needs the invitation's genuine signature, so only people holding a real link see it.
import { httpError, isFingerprint } from './card.js';
import { sameText } from './token.js';
import { verifyFingerprint } from './signing.js';
import { hostKey } from './rsvp.js';

const isData = d => typeof d === 'string' && d.length >= 40 && d.length <= 1200 && /^[A-Za-z0-9_-]+$/.test(d);

function db(env) {
  if (!env.DB) throw httpError(503, 'Updates are not switched on yet.');
  return env.DB;
}

// The host posts, replaces or (with no data) removes the one update an invitation carries.
export async function post(env, body, now = Date.now()) {
  if (!isFingerprint(body.fp) || typeof body.key !== 'string' || !sameText(body.key, await hostKey(env, body.fp))) throw httpError(403, 'Only the host can send an update.');
  const d = db(env);
  if (body.data === '' || body.data == null) { await d.prepare('DELETE FROM notes WHERE fp = ?').bind(body.fp).run(); return { ok: true }; }
  if (!isData(body.data)) throw httpError(400, 'That update could not be read. Please try again.');
  await d.prepare('INSERT INTO notes (fp, data, updated) VALUES (?, ?, ?) ON CONFLICT (fp) DO UPDATE SET data = excluded.data, updated = excluded.updated').bind(body.fp, body.data, now).run();
  return { ok: true };
}

export async function get(env, body) {
  if (!isFingerprint(body.fp) || typeof body.sig !== 'string' || body.sig.length > 200) throw httpError(400, 'That invitation could not be read.');
  if (!await verifyFingerprint(env, body.fp, body.sig)) throw httpError(403, 'This invitation could not be checked.');
  let row = null;
  try { row = await db(env).prepare('SELECT data, updated FROM notes WHERE fp = ?').bind(body.fp).first(); } catch (err) { if (err && err.status) throw err; }
  return row ? { data: row.data, at: row.updated } : { data: '' };
}
