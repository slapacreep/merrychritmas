// Circles: a private group whose members see what each other has completed.
// Privacy: a circle is one secret, made on a member's phone and passed on only inside the invite link (after the #,
// which is never sent here). From it the phone makes a token and, separately, a key. Only the token is ever shown to
// this server, and only its hash is kept; the key never leaves the phone. Every update is locked with the key before
// it is sent, so this server holds locked text it cannot read, under a number that cannot be turned back into the
// token or the secret. Whoever holds the token (that is, a member) may post to the circle and read its feed.
import { httpError } from './card.js';

const KEEP = 200;                       // updates kept per circle (the newest)
const KEEP_DAYS = 90;                   // and for how long
const isToken = t => typeof t === 'string' && /^[A-Za-z0-9_-]{43}$/.test(t);
const isData = d => typeof d === 'string' && d.length >= 24 && d.length <= 1600 && /^[A-Za-z0-9_-]+$/.test(d);

function db(env) {
  if (!env.DB) throw httpError(503, 'Circles are not switched on yet.');
  return env.DB;
}
export async function circleId(token) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('circle:' + token));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function post(env, body, now = Date.now()) {
  if (!body || !isToken(body.token) || !isData(body.data)) throw httpError(400, 'That update could not be read. Please try again.');
  const d = db(env), cid = await circleId(body.token);
  // One circle cannot be flooded: at most 30 updates in any ten minutes.
  const recent = await d.prepare('SELECT COUNT(*) AS n FROM circle_posts WHERE cid = ? AND at > ?').bind(cid, now - 600000).first();
  if (recent && recent.n >= 30) throw httpError(429, 'This circle is busy. Please try again in a few minutes.');
  const r = await d.prepare('INSERT INTO circle_posts (cid, data, at) VALUES (?, ?, ?)').bind(cid, body.data, now).run();
  await d.prepare('DELETE FROM circle_posts WHERE cid = ? AND id NOT IN (SELECT id FROM circle_posts WHERE cid = ? ORDER BY id DESC LIMIT ?)').bind(cid, cid, KEEP).run();
  return { ok: true, id: (r && r.meta && r.meta.last_row_id) || 0 };
}

export async function feed(env, body) {
  if (!body || !isToken(body.token)) throw httpError(400, 'That circle could not be read. Please try again.');
  const since = Number.isInteger(body.since) && body.since > 0 ? body.since : 0;
  const rows = await db(env).prepare('SELECT id, data, at FROM circle_posts WHERE cid = ? AND id > ? ORDER BY id DESC LIMIT 100').bind(await circleId(body.token), since).all();
  return { posts: (rows.results || []).reverse().map(r => ({ id: r.id, data: r.data, at: r.at })) };
}

// The timer clears away what is older than three months.
export async function sweep(env, now = Date.now()) {
  if (!env.DB) return { gone: 0 };
  try { const r = await env.DB.prepare('DELETE FROM circle_posts WHERE at < ?').bind(now - KEEP_DAYS * 864e5).run(); return { gone: (r && r.meta && r.meta.changes) || 0 }; } catch { return { gone: 0 }; } // the table arrives with migration 0021
}
