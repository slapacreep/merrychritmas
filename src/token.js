// Small helpers: base64url, and the HMAC behind each card's edit key (LINK_SECRET).

export function secret(env) {
  const s = env.LINK_SECRET;
  if (!s || s.length < 32) throw new Error('LINK_SECRET must be set to a random string of at least 32 characters.');
  return s;
}

export function toB64u(bytes) {
  let s = '';
  const b = new Uint8Array(bytes);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function fromB64u(str) {
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const keys = new Map();
async function hmacKey(s) {
  if (!keys.has(s)) keys.set(s, crypto.subtle.importKey('raw', new TextEncoder().encode(s), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']));
  return keys.get(s);
}
// HMAC-SHA256 of a message, as base64url.
export async function hmac(env, message) {
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret(env)), new TextEncoder().encode(message));
  return toB64u(sig);
}

// Two strings compared in a time that does not depend on where they differ.
export function sameText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
