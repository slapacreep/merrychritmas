// Makes the pair of keys that reply reminders need, once. Run:  node scripts/vapid.mjs
// then set the two secrets it prints, with  npx wrangler secret put VAPID_PUBLIC  and  npx wrangler secret put VAPID_PRIVATE
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
console.log('VAPID_PUBLIC  (paste when asked):\n' + b64u(raw) + '\n');
console.log('VAPID_PRIVATE (paste when asked, the whole line):\n' + JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)));
