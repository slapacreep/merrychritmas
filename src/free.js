// The free tier. A free keepsake is words and a tune: nothing is stored for it, so it costs a few requests and no
// space. It is signed differently from a paid one ("free:" + fingerprint), and the page that opens it shows only
// what the free tier includes, whatever the link claims. It cannot be an invitation, hold files or take replies.
import { httpError } from './card.js';
import { signFingerprint } from './signing.js';

export const freeOn = env => env.FREE_TIER !== '0';
const cap = env => { const n = parseInt(env.FREE_PER_DAY || '30', 10); return n > 0 ? n : 30; };

async function who(env, request) {
  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'local';
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + (env.LINK_SECRET || '')));
  return Array.from(new Uint8Array(d)).slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}

// A month's allowance for everyone together (FREE_PER_MONTH, 230,000 unless set). Once it has been given out, free
// keepsakes pause until the first of the next month; the count lives in one row named for the month.
const monthCap = env => { const n = parseInt(env.FREE_PER_MONTH || '230000', 10); return n > 0 ? n : 230000; };
const monthOf = now => new Date(now).toISOString().slice(0, 7);
async function monthUsed(env, now) {
  if (!env.DB) return 0;
  try { const r = await env.DB.prepare("SELECT n FROM free_uses WHERE day = ?1 AND who = '*'").bind(monthOf(now)).first(); return r ? r.n : 0; } catch (err) { return 0; }
}
export async function open(env, now = Date.now()) { return freeOn(env) && await monthUsed(env, now) < monthCap(env); }

// One more free keepsake for this sender today, or a polite refusal once the day's allowance is used.
export async function allow(env, request, now = Date.now()) {
  if (!freeOn(env)) throw httpError(403, 'Free keepsakes are not available right now.');
  if (!env.DB) return;
  if (await monthUsed(env, now) >= monthCap(env)) throw httpError(403, 'Free keepsakes are not available right now.');
  const day = new Date(now).toISOString().slice(0, 10), id = await who(env, request);
  let row;
  try { row = await env.DB.prepare('SELECT n FROM free_uses WHERE day = ?1 AND who = ?2').bind(day, id).first(); } catch (err) { return; /* the table arrives with migration 0006 */ }
  if (row && row.n >= cap(env)) throw httpError(429, 'That is all the free keepsakes for today. Please come back tomorrow.');
  await env.DB.prepare('INSERT INTO free_uses (day, who, n) VALUES (?1, ?2, 1) ON CONFLICT(day, who) DO UPDATE SET n = n + 1').bind(day, id).run();
  await env.DB.prepare("INSERT INTO free_uses (day, who, n) VALUES (?1, '*', 1) ON CONFLICT(day, who) DO UPDATE SET n = n + 1").bind(monthOf(now)).run();
}

export const signFree = (env, fp) => signFingerprint(env, 'free:' + fp);
