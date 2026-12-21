// Photos of the special place and the buyer's own music: the only things kept in storage.
// They arrive already locked (AES-GCM) in the buyer's browser, with a key that exists only in the link,
// so what is stored here cannot be opened by the site's owner. A lifecycle rule on the bucket deletes
// them a year after their last upload or last opening (see README).
//   files/<id>/place   files/<id>/audio   files/<id>/voices (the sender's voice on any of the stars)   files/<id>/end (the final photo)   files/<id>/pics (photos on stars, and a picture as the main message)
import { httpError } from './card.js';
import { hmac, sameText } from './token.js';

export const MAX_FILE = 8 * 1024 * 1024; // up to 6 minutes of MP3 (about 6 MB), plus room for the lock
export const NAMES = ['place', 'audio', 'voices', 'end', 'pics'];

export const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{22}$/.test(id);
export const validName = n => NAMES.includes(n);

// Only the buyer's browser holds this, so only they can change what is behind their link.
export async function editKey(env, id) {
  return (await hmac(env, 'files:' + id)).slice(0, 32);
}
export async function keyMatches(env, id, key) {
  return validId(id) && typeof key === 'string' && sameText(key, await editKey(env, id));
}

function bucket(env) {
  if (!env.BUCKET) throw httpError(503, 'Storage is not connected yet.');
  return env.BUCKET;
}
export async function putFile(env, id, name, bytes) {
  if (!bytes || !bytes.byteLength) return bucket(env).delete('files/' + id + '/' + name);
  if (bytes.byteLength > MAX_FILE) throw httpError(413, 'That file is too big. Try a shorter clip.');
  await bucket(env).put('files/' + id + '/' + name, bytes, { httpMetadata: { contentType: 'application/octet-stream' } });
}
// A card that is opened keeps its files: one not touched for a month is written back, so the bucket's clock
// (see README) restarts. Files live as long as the card is opened at least once a year or changed.
const REFRESH_AFTER = 30 * 864e5;
export async function getFile(env, id, name) {
  if (!validId(id) || !validName(name) || !env.BUCKET) return null;
  const key = 'files/' + id + '/' + name, obj = await env.BUCKET.get(key);
  if (!obj || !obj.uploaded || Date.now() - obj.uploaded.getTime() < REFRESH_AFTER) return obj;
  const bytes = await obj.arrayBuffer();
  try { await env.BUCKET.put(key, bytes, { httpMetadata: { contentType: 'application/octet-stream' } }); } catch (err) { console.error(err); }
  return { body: bytes };
}
