// My stories, kept online. The list arrives already locked (AES-GCM) with a key made in the sender's browser, so it is
// stored as it comes and cannot be read here. It is filed under the plan the phone holds (so signing in on a new phone
// brings it back), or else under a random key that lives only on the phone and in the sender's own saved file.
import { httpError } from './card.js';
import { hmac } from './token.js';
import * as plans from './plans.js';

export const MAX_DATA = 140000;
const isData = d => typeof d === 'string' && d.length >= 24 && d.length <= MAX_DATA && /^[A-Za-z0-9_-]+$/.test(d);
const isKey = k => typeof k === 'string' && /^[A-Za-z0-9_-]{43}$/.test(k);

function db(env) {
  if (!env.DB) throw httpError(503, 'Saving online is not switched on yet.');
  return env.DB;
}

async function owner(env, body) {
  if (body && body.pid && typeof body.pkey === 'string') {
    if (!await plans.holds(env, body.pid, body.pkey)) throw httpError(403, 'This plan could not be found on this phone.');
    return 'p:' + body.pid;
  }
  if (body && isKey(body.sk)) return 'k:' + (await hmac(env, 'stories:' + body.sk)).slice(0, 40);
  throw httpError(400, 'Your stories could not be read. Please try again.');
}

export async function save(env, body, now = Date.now()) {
  const who = await owner(env, body);
  if (!isData(body.data)) throw httpError(400, 'Your stories could not be saved. Please try again.');
  await db(env).prepare('INSERT INTO stories (owner, data, updated) VALUES (?, ?, ?) ON CONFLICT (owner) DO UPDATE SET data = excluded.data, updated = excluded.updated').bind(who, body.data, now).run();
  return { ok: true, at: now };
}

export async function get(env, body) {
  const who = await owner(env, body);
  const row = await db(env).prepare('SELECT data, updated FROM stories WHERE owner = ?').bind(who).first();
  return row ? { data: row.data, at: row.updated } : { data: '' };
}
