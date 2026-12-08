// Photos of the special place and the buyer's own music: the only things kept in storage.
// They arrive already locked (AES-GCM) in the buyer's browser, with a key that exists only in the link,
// so what is stored here cannot be opened by the site's owner. A lifecycle rule on the bucket deletes
// them 90 days after their last upload (see README); by then the recipient has kept the card on their phone.
//   files/<id>/place   files/<id>/audio   files/<id>/voices (the sender's voice on any of the stars)   files/<id>/end (the final photo)
import { httpError } from './card.js';
import { hmac, sameText } from './token.js';

export const MAX_FILE = 8 * 1024 * 1024; // up to 6 minutes of MP3 (about 6 MB), plus room for the lock
export const NAMES = ['place', 'audio', 'voices', 'end'];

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
export async function getFile(env, id, name) {
  return validId(id) && validName(name) && env.BUCKET ? env.BUCKET.get('files/' + id + '/' + name) : null;
}
