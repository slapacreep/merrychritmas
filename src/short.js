// A short, readable link for a keepsake or invitation, like  /happy-eid/x7Kq2mPa#key .
// Privacy: what the long link carries after its # is locked in the maker's browser with a key that lives only after
// the # of the short link, so this server keeps sealed text it cannot read. It does see the title the maker chose
// for the link (it shows in the preview of a message), the occasion and the shade.
import { httpError, isFingerprint, isOccasion } from './card.js';
import { verifyFingerprint } from './signing.js';

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
export const isShortId = s => typeof s === 'string' && /^[A-Za-z0-9]{8}$/.test(s);
const isData = d => typeof d === 'string' && d.length >= 40 && d.length <= 20000 && /^[A-Za-z0-9_-]+$/.test(d);
const isShade = s => typeof s === 'string' && /^[a-z]{1,12}$/.test(s);
export const cleanTitle = t => String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f<>"`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

function db(env) {
  if (!env.DB) throw httpError(503, 'Short links are not switched on yet.');
  return env.DB;
}
function newId() {
  const b = crypto.getRandomValues(new Uint8Array(8)); let s = '';
  for (let i = 0; i < 8; i++) s += ALPHA[b[i] % ALPHA.length];
  return s;
}

// Only a genuine link (paid for, or a free one) can be given a short one.
export async function create(env, body, card = '', now = Date.now()) {
  if (!isFingerprint(body.fp) || typeof body.sig !== 'string' || body.sig.length > 200 || !isOccasion(body.occ) || !isShade(body.shade) || !isData(body.data)) throw httpError(400, 'That link could not be read.');
  if (!await verifyFingerprint(env, body.fp, body.sig) && !await verifyFingerprint(env, 'free:' + body.fp, body.sig)) throw httpError(403, 'This link could not be checked.');
  const d = db(env), title = cleanTitle(body.title);
  for (let tries = 0; tries < 4; tries++) {
    const id = newId();
    try { await d.prepare('INSERT INTO shorts (id, data, occ, shade, title, created, card) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, body.data, body.occ, body.shade, title, now, card).run(); return { id }; }
    catch (err) { if (tries === 3) throw err; }
  }
}
export async function meta(env, id) {
  if (!isShortId(id) || !env.DB) return null;
  try { return await env.DB.prepare('SELECT occ, shade, title FROM shorts WHERE id = ?').bind(id).first(); } catch (err) { return null; }
}
export async function get(env, body) {
  if (!isShortId(body.id)) throw httpError(400, 'That link could not be read.');
  const row = await db(env).prepare('SELECT data, occ, shade, ver FROM shorts WHERE id = ?').bind(body.id).first();
  if (!row) throw httpError(404, 'This link could not be found.');
  return { data: row.data, occ: row.occ, shade: row.shade, ver: row.ver || 1 };
}

// A changed keepsake replaces what its short link holds; the link itself stays the same. The caller has already
// checked the edit key and the plan.
export async function update(env, body) {
  if (!isShortId(body.sid) || !isFingerprint(body.fp) || typeof body.sig !== 'string' || body.sig.length > 200 || !isOccasion(body.occ) || !isShade(body.shade) || !isData(body.data)) throw httpError(400, 'That link could not be read.');
  if (!await verifyFingerprint(env, body.fp, body.sig)) throw httpError(403, 'This link could not be checked.');
  const d = db(env), row = await d.prepare('SELECT card, ver FROM shorts WHERE id = ?').bind(body.sid).first();
  if (!row || !row.card || row.card !== body.card) throw httpError(403, 'This keepsake cannot be changed from here.');
  const ver = (row.ver || 1) + 1;
  await d.prepare('UPDATE shorts SET data = ?, occ = ?, shade = ?, title = ?, ver = ? WHERE id = ?').bind(body.data, body.occ, body.shade, cleanTitle(body.title), ver, body.sid).run();
  return { ver };
}
// The version a kept copy asks about, to know whether there is something new.
export async function ver(env, body) {
  if (!isShortId(body.id)) throw httpError(400, 'That link could not be read.');
  const row = await db(env).prepare('SELECT ver FROM shorts WHERE id = ?').bind(body.id).first();
  if (!row) throw httpError(404, 'This link could not be found.');
  return { ver: row.ver || 1 };
}
