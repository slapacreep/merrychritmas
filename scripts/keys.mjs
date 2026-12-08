// npm run keys : makes the private key that signs every link. Paste the line it prints into
//   npx wrangler secret put SIGNING_KEY
// Keep a copy somewhere safe (a password manager). If it is lost, links already sent stop opening.
//
// Changing the key later (for example if it may have leaked):
//   npm run keys -- --public '<the old SIGNING_KEY line>'   prints the old key's public half
//   npx wrangler secret put PREVIOUS_PUBLIC_KEYS            paste it inside [ ], e.g. [{"kty":"EC",...}]
//   npx wrangler secret put SIGNING_KEY                     paste a new key from  npm run keys
// Old links keep opening; only the new key can sign.
//
// npm run keys -- --owner   prints a new owner code, for  npx wrangler secret put OWNER_CODE
// (open your site with #owner on the end and enter it, and cards made on that device are free).
const i = process.argv.indexOf('--public');
if (process.argv.includes('--owner')) {
  console.log(Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url'));
} else if (i > 0) {
  const k = JSON.parse(process.argv[i + 1] || '{}');
  if (k.kty !== 'EC' || !k.x || !k.y) { console.error('Give the SIGNING_KEY line, in single quotes.'); process.exit(1); }
  console.log(JSON.stringify({ kty: 'EC', crv: 'P-256', x: k.x, y: k.y }));
} else {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  console.log(JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }));
}
