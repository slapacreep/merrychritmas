// Links are signed with a private key that only this Worker holds (the SIGNING_KEY secret).
// What gets signed is a fingerprint of the card, never the card: the words, names and location
// travel after the # in the link, which browsers never send to any server. The card page checks
// the signature on the recipient's phone with the matching public key, so it works offline too.
import { httpError } from './card.js';
import { toB64u, fromB64u } from './token.js';

const ALG = { name: 'ECDSA', namedCurve: 'P-256' };
let cache = null;

async function pair(env) {
  if (cache && cache.src === env.SIGNING_KEY) return cache;
  if (env.SIGNING_KEY) {
    let jwk;
    try { jwk = JSON.parse(env.SIGNING_KEY); } catch (e) { throw new Error('SIGNING_KEY must be the key printed by  npm run keys'); }
    const priv = await crypto.subtle.importKey('jwk', jwk, ALG, false, ['sign']);
    cache = { src: env.SIGNING_KEY, priv, pub: { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y } };
  } else if (env.ALLOW_FREE === '1' && !env.STRIPE_SECRET_KEY) {
    // Local testing only: a throwaway key, so links made now stop opening when the simulator restarts.
    const kp = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']);
    const j = await crypto.subtle.exportKey('jwk', kp.publicKey);
    cache = { src: env.SIGNING_KEY, priv: kp.privateKey, pub: { kty: 'EC', crv: 'P-256', x: j.x, y: j.y } };
  } else {
    throw httpError(503, 'Links are not switched on yet.');
  }
  return cache;
}

export async function signFingerprint(env, fp) {
  const p = await pair(env);
  return toB64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, p.priv, new TextEncoder().encode(fp)));
}

// Is this signature one of ours for this fingerprint? Checked against the current key and any earlier ones.
export async function verifyFingerprint(env, fp, sig) {
  let bytes;
  try { bytes = fromB64u(sig); } catch (e) { return false; }
  for (const jwk of await publicKeys(env)) {
    try {
      const key = await crypto.subtle.importKey('jwk', jwk, ALG, false, ['verify']);
      if (await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes, new TextEncoder().encode(fp))) return true;
    } catch (e) { /* try the next key */ }
  }
  return false;
}

// Every key a card may have been signed with: the current one first, then any earlier ones kept in
// PREVIOUS_PUBLIC_KEYS (a JSON list of public keys), so the signing key can be changed without breaking
// links already sent. Public keys only: nothing here can sign.
export async function publicKeys(env) {
  const keys = [];
  try { keys.push((await pair(env)).pub); } catch (e) { /* no key: cards fail closed */ }
  if (env.PREVIOUS_PUBLIC_KEYS) {
    let old;
    try { old = JSON.parse(env.PREVIOUS_PUBLIC_KEYS); } catch (e) { throw new Error('PREVIOUS_PUBLIC_KEYS must be a JSON list of public keys'); }
    for (const k of [].concat(old)) {
      if (k && k.kty === 'EC' && k.crv === 'P-256' && k.x && k.y) keys.push({ kty: 'EC', crv: 'P-256', x: k.x, y: k.y });
    }
  }
  return keys;
}
