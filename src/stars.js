// "A new star." A keepsake can hold stars that appear on later days, and its sender can change it after sending.
// A phone that asks to be told leaves its push address here beside the keepsake's short link, with the moments to be
// told at. Each push is empty: what it says is put together on the phone, from what it already holds, so nothing of
// the keepsake is ever sent to or through this server. A sender's phone can ask the same, to be reminded before the day.
import { httpError } from './card.js';
import { goodEndpoint, publicKey, vapidHeader } from './chase.js';

const NEVER = 9e15, MAX_TIMES = 400, MAX_PER_LINK = 60, MAX_PEOPLE_TIMES = 600, YEARS = 12 * 366 * 86400000;
const isSid = s => typeof s === 'string' && /^[A-Za-z0-9]{8}$/.test(s);
// A phone's own list of people has an id of its own, 'p_' and ten letters or digits, and no keepsake behind it.
const isPid = s => typeof s === 'string' && /^p_[A-Za-z0-9]{10}$/.test(s);
function db(env) { if (!env.DB) throw httpError(503, 'Reminders are not switched on yet.'); return env.DB; }
const goodTimes = (list, now, max = MAX_TIMES) => [...new Set((Array.isArray(list) ? list : []).filter(t => Number.isFinite(t) && t > now && t < now + YEARS).map(t => Math.round(t)))].sort((a, b) => a - b).slice(0, max);

export async function subscribe(env, body, now = Date.now()) {
  publicKey(env);
  const endpoint = goodEndpoint(body.endpoint), who = body.who === 's' || body.who === 'p' ? body.who : 'r';
  if (!(who === 'p' ? isPid(body.sid) : isSid(body.sid)) || !endpoint) throw httpError(400, 'This phone could not be told about new stars.');
  const d = db(env);
  if (who !== 'p' && !await d.prepare('SELECT 1 AS x FROM shorts WHERE id = ?').bind(body.sid).first()) throw httpError(404, 'This link could not be found.');
  const n = await d.prepare('SELECT COUNT(*) AS n FROM star_subs WHERE sid = ?').bind(body.sid).first();
  if (n && n.n >= MAX_PER_LINK) throw httpError(429, 'This keepsake is telling as many phones as it can.');
  const times = goodTimes(body.times, now, who === 'p' ? MAX_PEOPLE_TIMES : MAX_TIMES);
  await d.prepare('INSERT INTO star_subs (sid, endpoint, who, times, next_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (sid, endpoint) DO UPDATE SET who = excluded.who, times = excluded.times, next_at = excluded.next_at')
    .bind(body.sid, endpoint, who, JSON.stringify(times), times.length ? times[0] : NEVER).run();
  return { ok: true };
}
export async function stop(env, body) {
  const endpoint = goodEndpoint(body.endpoint);
  if (!(isSid(body.sid) || isPid(body.sid)) || !endpoint) throw httpError(400, 'That could not be read. Please try again.');
  await db(env).prepare('DELETE FROM star_subs WHERE sid = ? AND endpoint = ?').bind(body.sid, endpoint).run();
  return { ok: true };
}
async function push(env, endpoint, now, send) {
  try { return (await send(endpoint, { method: 'POST', headers: { Authorization: await vapidHeader(env, endpoint, now), TTL: '86400', Urgency: 'normal', 'Content-Length': '0' } })).status; } catch { return 0; }
}
// The timer's work: each phone whose moment has come gets one empty push, and waits for its next.
export async function run(env, now = Date.now(), send = fetch) {
  const out = { sent: 0, ended: 0, failed: 0 };
  if (!env.DB || !env.VAPID_PUBLIC || !env.VAPID_PRIVATE) return out;
  const d = env.DB;
  let rows;
  try { rows = (await d.prepare('SELECT sid, endpoint, who, times FROM star_subs WHERE next_at <= ? ORDER BY next_at LIMIT 300').bind(now).all()).results || []; } catch { return out; }
  for (const r of rows) {
    const status = goodEndpoint(r.endpoint) ? await push(env, r.endpoint, now, send) : 404;
    if (status === 404 || status === 410) { await d.prepare('DELETE FROM star_subs WHERE sid = ? AND endpoint = ?').bind(r.sid, r.endpoint).run(); out.ended++; continue; }
    if (status >= 200 && status < 300) out.sent++; else out.failed++;
    let times = []; try { times = JSON.parse(r.times); } catch { times = []; }
    times = goodTimes(times, now, MAX_PEOPLE_TIMES);
    // A sender or a list with no more days to be reminded of is done; a recipient stays, to hear of changes.
    if (!times.length && r.who !== 'r') { await d.prepare('DELETE FROM star_subs WHERE sid = ? AND endpoint = ?').bind(r.sid, r.endpoint).run(); out.ended++; continue; }
    await d.prepare('UPDATE star_subs SET times = ?, next_at = ? WHERE sid = ? AND endpoint = ?').bind(JSON.stringify(times), times.length ? times[0] : NEVER, r.sid, r.endpoint).run();
  }
  return out;
}
// The sender has changed the keepsake: those who received it are told now.
export async function changed(env, sid, now = Date.now(), send = fetch) {
  if (!env.DB || !env.VAPID_PUBLIC || !env.VAPID_PRIVATE || !isSid(sid)) return 0;
  let rows;
  try { rows = (await env.DB.prepare("SELECT endpoint FROM star_subs WHERE sid = ? AND who = 'r' LIMIT ?").bind(sid, MAX_PER_LINK).all()).results || []; } catch { return 0; }
  let n = 0;
  for (const r of rows) {
    const status = goodEndpoint(r.endpoint) ? await push(env, r.endpoint, now, send) : 404;
    if (status === 404 || status === 410) await env.DB.prepare('DELETE FROM star_subs WHERE sid = ? AND endpoint = ?').bind(sid, r.endpoint).run();
    else if (status >= 200 && status < 300) n++;
  }
  return n;
}
