// npm test : checks the Worker's own code in Node (18 or newer): links are signed only for a paid fingerprint,
// a changed card fails the check, only the buyer can change the locked files, and the card page never
// carries anything about the card.
import assert from 'node:assert/strict';
import { isFingerprint, isOccasion, OCCASIONS } from '../src/card.js';
import { signFingerprint, publicKeys } from '../src/signing.js';
import { HEADERS } from '../src/security.js';
import { readFileSync } from 'node:fs';
import { validId, editKey, keyMatches } from '../src/files.js';
import { toB64u, fromB64u } from '../src/token.js';
import worker from '../src/index.js';

const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
const env = { LINK_SECRET: 'test-secret-that-is-long-enough-to-pass-0123456789', SIGNING_KEY: JSON.stringify(jwk), ALLOW_FREE: '1',
  ASSETS: { fetch: async () => new Response('<html><head><title>Shop</title><meta property="og:title" content="x"></head><body><script id="nl-main"></script></body></html>') } };

const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
const verify = async (pub, body, sig) => crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' },
  await crypto.subtle.importKey('jwk', pub, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']), fromB64u(sig), new TextEncoder().encode(await sha(body)));

// A card exactly as the browser puts it after the #.
const card = { v: 1, occ: 'birthday', greet: 'Happy Birthday', to: 'Zain', from: 'Sam', theme: 'berry', last: "You're my Universe.",
  comps: Array.from({ length: 30 }, (_, i) => 'Compliment number ' + i + ' is a fairly long kind sentence.'), place: { loc: { lat: 51.5007, lng: -0.1246 }, clue: '' },
  f: { id: toB64u(crypto.getRandomValues(new Uint8Array(16))), k: toB64u(crypto.getRandomValues(new Uint8Array(32))) } };
const body = toB64u(new TextEncoder().encode(JSON.stringify(card)));
const fp = await sha(body);
assert.ok(isFingerprint(fp) && !isFingerprint('nope') && isOccasion('hanukkah') && !isOccasion('toString'));

// The server signs the fingerprint; the phone checks it with the public key.
const call = (path, opts) => worker.fetch(new Request('https://x.test' + path, opts), env);
// A paid link is a send on a plan, so the plan's two small tables stand in here.
const planRows = new Map(), sentRows = new Map();
const planDb = { prepare(sql) { return { bind(...b) { return {
  async first() { const row = /FROM plans/.test(sql) ? planRows.get(b[0]) : /FROM subs/.test(sql) ? sentRows.get(b[0]) : null; return row ? { ...row } : null; },
  async run() {
    if (/^INSERT INTO plans/.test(sql)) { if (!planRows.has(b[0])) planRows.set(b[0], { sub: b[1], status: b[2], start: b[3], sends: 0, updated: b[4] }); }
    else if (/SET sends = sends \+ 1/.test(sql)) { const pr = planRows.get(b[0]); if (pr && pr.sends < b[1]) { pr.sends++; return { meta: { changes: 1 } }; } return { meta: { changes: 0 } }; }
    else if (/SET start = /.test(sql)) Object.assign(planRows.get(b[1]), { start: b[0], sends: 0 });
    else if (/^UPDATE plans SET sub/.test(sql)) Object.assign(planRows.get(b[3]), { sub: b[0], status: b[1], updated: b[2] });
    else if (/^UPDATE subs SET sub/.test(sql)) sentRows.forEach(r => { if (r.pid === b[3]) Object.assign(r, { sub: b[0], status: b[1] }); });
    else if (/^INSERT INTO subs/.test(sql)) { if (sentRows.has(b[0])) return { meta: { changes: 0 } }; sentRows.set(b[0], { sub: b[1], status: b[2], updated: b[3], pid: b[4] }); return { meta: { changes: 1 } }; }
    else if (/^DELETE FROM subs/.test(sql)) sentRows.delete(b[0]);
    return { meta: { changes: 1 } };
  } }; } }; } };
const pid = toB64u(crypto.getRandomValues(new Uint8Array(16))), penv = { ...env, DB: planDb, SENDS_PER_YEAR: '2' };
const callP = (path, opts) => worker.fetch(new Request('https://x.test' + path, opts), penv);
const r = await callP('/api/link', { method: 'POST', body: JSON.stringify({ fp, id: card.f.id, pid }) });
assert.equal(r.status, 200);
const { sig, key, plan } = await r.json();
// The first payment opens the plan and hands this phone its key; each new keepsake after that is one send.
assert.deepEqual([plan.left, plan.limit], [1, 2]); assert.ok(plan.key.length === 32);
const more = id => callP('/api/link', { method: 'POST', body: JSON.stringify({ fp, id, pid, pkey: plan.key }) });
assert.equal((await (await more(card.f.id)).json()).plan.left, 1, 'the same keepsake asked for again is not a second send');
const id2 = toB64u(crypto.getRandomValues(new Uint8Array(16))), id3 = toB64u(crypto.getRandomValues(new Uint8Array(16)));
assert.equal((await (await more(id2)).json()).plan.left, 0);
assert.equal((await more(id3)).status, 402, 'the year\'s sends run out');
assert.equal((await callP('/api/link', { method: 'POST', body: JSON.stringify({ fp, id: id3, pid, pkey: 'x'.repeat(32) }) })).status, 403, 'a plan is only its holder\'s');
planRows.get(pid).start -= 366 * 86400000;
assert.equal((await (await more(id3)).json()).plan.left, 1, 'a new year starts the count again');
planRows.get(pid).status = 'canceled';
assert.equal((await more(toB64u(crypto.getRandomValues(new Uint8Array(16))))).status, 402, 'an ended plan sends nothing new');
// Subscribing again renews the same plan, so what was sent on it can be changed once more; but only when Stripe
// itself says the new subscription is running. An old payment shown again brings nothing back.
const plansMod = await import('../src/plans.js');
await plansMod.open(penv, pid, 'test');
assert.equal(planRows.get(pid).status, 'canceled', 'the same subscription again changes nothing');
await plansMod.open(penv, pid, 'sub_old', Date.now(), async () => ({ status: 'canceled' }));
assert.equal(planRows.get(pid).status, 'canceled', 'nor does a subscription that has itself ended');
await plansMod.open(penv, pid, 'sub_new', Date.now(), async () => ({ status: 'active' }));
assert.deepEqual([planRows.get(pid).status, planRows.get(pid).sub], ['active', 'sub_new']);
assert.ok([...sentRows.values()].every(r => r.sub === 'sub_new' && r.status === 'active'), 'everything sent on it can be changed again');
const [pub] = await publicKeys(env);
assert.ok(await verify(pub, body, sig), 'a signed link opens');
const changed = toB64u(new TextEncoder().encode(JSON.stringify({ ...card, to: 'Zara' })));
assert.ok(!(await verify(pub, changed, sig)), 'a changed card is refused');
assert.ok(!(await verify(pub, body, await signFingerprint({ ALLOW_FREE: '1' }, fp + 'x'))), 'another signature does not fit');
assert.equal((await call('/api/link', { method: 'POST', body: JSON.stringify({ fp: 'x', id: card.f.id }) })).status, 400);
assert.equal((await call('/api/link', { method: 'POST', body: JSON.stringify({ fp, id: 'short' }) })).status, 400);

// Without a Stripe key or test mode, nothing is signed.
const live = { ...env, ALLOW_FREE: undefined };
assert.notEqual((await worker.fetch(new Request('https://x.test/api/link', { method: 'POST', body: JSON.stringify({ fp, id: card.f.id }) }), live)).status, 200, 'no payment, no link');

// Changing the signing key: links signed with the old key still check out against its public half.
const kp2 = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const jwk2 = await crypto.subtle.exportKey('jwk', kp2.privateKey);
const rotated = { ...env, SIGNING_KEY: JSON.stringify(jwk2), PREVIOUS_PUBLIC_KEYS: JSON.stringify([{ kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }]) };
const keys = await publicKeys(rotated);
assert.equal(keys.length, 2, 'the new key and the old one');
assert.ok(!(await verify(keys[0], body, sig)) && await verify(keys[1], body, sig), 'an old link checks out against the old key');
assert.ok(keys.every(k => !k.d), 'no private part is ever handed out');
assert.deepEqual(await publicKeys({ ...env, SIGNING_KEY: undefined, ALLOW_FREE: undefined }), [], 'no key: nothing to check against, so cards fail closed');

// Only the buyer's key changes the locked files.
assert.ok(validId(card.f.id) && await keyMatches(env, card.f.id, key), "the buyer's key works");
assert.ok(!(await keyMatches(env, card.f.id, await editKey(env, toB64u(crypto.getRandomValues(new Uint8Array(16)))))), "another card's key does not");
assert.equal((await call('/api/file?id=' + card.f.id + '&n=place&key=' + 'x'.repeat(32), { method: 'PUT', body: 'x' })).status, 403);
assert.equal((await call('/api/file?id=' + card.f.id + '&n=secrets', {})).status, 404);

// The card page is the same for every card of an occasion: nothing about this card is in it.
const pg = await (await call('/k/birthday')).text();
assert.ok(pg.includes('For you') && !/birthday card|Christmas card/i.test(pg.slice(0, pg.indexOf('<style'))) && pg.includes('window.NL_PUB') && !pg.includes('Zain'));
assert.equal((await call('/k/halloween')).status, 404);
const man = await (await call('/k/app.webmanifest?o=birthday&t=berry&i=0123456789abcdef')).json();
assert.equal(man.start_url, '/k/birthday?i=0123456789abcdef');
assert.equal((await call('/api/nothing')).status, 404);
assert.equal((await call('/api/maplink?u=https%3A%2F%2Fmaps.app.goo.gl%2Fx')).status, 404, 'no route ever receives a map link');

// Owner mode: only a long OWNER_CODE works, compared in full; without one, owner mode is off.
const ownerEnv = { ...env, OWNER_MODE: 'on', OWNER_CODE: 'owner-code-for-the-checks-0123456789' };
const ask = (e, body) => worker.fetch(new Request('https://x.test/api/owner', { method: 'POST', body: JSON.stringify(body) }), e).then(r => r.status);
// Switched off (the way the site runs now), even the right code is refused.
assert.equal(await ask({ ...env, OWNER_CODE: 'owner-code-for-the-checks-0123456789' }, { code: 'owner-code-for-the-checks-0123456789' }), 403, 'owner mode is off unless OWNER_MODE is on');
assert.equal(await ask(ownerEnv, { code: 'owner-code-for-the-checks-0123456789' }), 200);
assert.equal(await ask(ownerEnv, { code: 'owner-code-for-the-checks-012345678' }), 403, 'one character short');
assert.equal(await ask(ownerEnv, { code: '' }), 403);
assert.equal(await ask({ ...env, OWNER_CODE: 'short' }, { code: 'short' }), 403, 'a short owner code switches owner mode off');
assert.equal(await ask(env, { code: 'anything' }), 403, 'no owner code, no owner mode');
const ownerLink = await worker.fetch(new Request('https://x.test/api/link', { method: 'POST', body: JSON.stringify({ fp, id: card.f.id, owner: 'owner-code-for-the-checks-0123456789' }) }), { ...ownerEnv, ALLOW_FREE: undefined });
assert.equal(ownerLink.status, 200, 'the owner gets a link without payment, even on the live site');
assert.ok(!pg.includes('"d"'), 'the card page carries public keys only');

// Every response carries the security headers, and public/_headers says the same for plain files.
for (const path of ['/k/birthday', '/api/nothing', '/api/file?id=' + card.f.id + '&n=place']) {
  const h = (await call(path)).headers;
  for (const [k, v] of Object.entries(HEADERS)) {
    // A card page adds one script of its own, so its CSP lists one more fingerprint; everything else must be the same.
    if (k === 'Content-Security-Policy' && path.startsWith('/k/')) {
      const got = h.get(k), extra = got.replace(/^.*?script-src ([^;]*);.*$/, '$1').split(' ').filter(x => !v.includes(x));
      assert.equal(extra.length, 1, 'one extra script on ' + path); assert.ok(/^'sha256-[A-Za-z0-9+\/]+=*'$/.test(extra[0]));
      assert.equal(got.replace(' ' + extra[0], ''), v, k + ' on ' + path);
    } else assert.equal(h.get(k), v, k + ' on ' + path);
  }
}
const staticHeaders = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
for (const [k, v] of Object.entries(HEADERS)) assert.ok(staticHeaders.includes('  ' + k + ': ' + v + '\n'), 'public/_headers has ' + k + ' as in src/security.js');

// The page and the server agree on the occasions and shades (the server needs them for previews and Home Screen colours).
// The readable page; public/index.html is the same page, scrambled by  npm run build.
const pageSrc = readFileSync(new URL('../source/index.html', import.meta.url), 'utf8');
const shipped = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
assert.ok(shipped !== pageSrc && !/\n  \/\/ [A-Z]/.test(shipped), 'the shipped page is the scrambled one: run  npm run build');
assert.ok(!pageSrc.includes('/maplink'), 'the page never sends a map link anywhere');
assert.ok(pageSrc.includes("fbq('set', 'autoConfig', false"), "the Pixel sends only the events we choose");
const block = name => { const i = pageSrc.indexOf('var ' + name + ' = {'); return pageSrc.slice(i, pageSrc.indexOf('\n  };', i)); };
const keysIn = name => [...block(name).matchAll(/^    ([a-z]+): \{/gm)].map(m => m[1]).sort();
assert.deepEqual(keysIn('OCC'), Object.keys(OCCASIONS).sort(), 'occasions in the page match src/card.js');
const shades = {};
for (const m of block('THEMES').matchAll(/^    ([a-z]+): \{[^}]*?bg: '(#[0-9a-f]{6})'/gm)) shades[m[1]] = m[2];
const man2 = name => call('/k/app.webmanifest?o=birthday&t=' + name + '&i=0123456789abcdef').then(r => r.json());
for (const [name, bg] of Object.entries(shades)) assert.equal((await man2(name)).background_color, bg, 'shade ' + name + ' matches the page');
assert.equal(Object.keys(shades).length, 94); // the Classic and Modern backgrounds, the star and flower colours, and the shades kept for cards already made in them

// The page stores a kept card's files under the same name the offline helper keeps (a mismatch once meant offline cards lost their photo).
const swSrc = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const pageCache = (pageSrc.match(/var CACHE = '([^']+)'/) || [])[1], swCache = (swSrc.match(/const CACHE = '([^']+)'/) || [])[1];
assert.ok(pageCache && pageCache === swCache, 'the page and public/sw.js use the same cache name');

// Stripe's webhook: only a correctly signed, recent message is believed.
const { stripeEvent } = await import('../src/affiliates.js');
const whEnv = { STRIPE_WEBHOOK_SECRET: 'whsec_test_0123456789' };
const payload = JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_test_1', payment_status: 'paid' } } });
const signed = async (secret, t) => {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(t + '.' + payload)))].map(b => b.toString(16).padStart(2, '0')).join('');
};
const nowS = Math.floor(Date.now() / 1000);
const wh = (sig) => new Request('https://x.test/api/stripe/webhook', { method: 'POST', body: payload, headers: { 'stripe-signature': sig } });
assert.equal((await stripeEvent(whEnv, wh('t=' + nowS + ',v1=' + await signed(whEnv.STRIPE_WEBHOOK_SECRET, nowS)))).type, 'checkout.session.completed');
await assert.rejects(stripeEvent(whEnv, wh('t=' + nowS + ',v1=' + await signed('whsec_wrong', nowS))), 'a wrong signature is refused');
await assert.rejects(stripeEvent(whEnv, wh('t=' + (nowS - 600) + ',v1=' + await signed(whEnv.STRIPE_WEBHOOK_SECRET, nowS - 600))), 'an old message is refused');

console.log('All checks passed. A card with 30 kind words makes a link of about ' + ('https://example.com/k/birthday#' + body + '.' + sig).length + ' characters.');

// A flood from one address is slowed down: after a minute's worth of form posts, the next ones are refused.
{ let refused = 0, last = 0;
  for (let i = 0; i < 90; i++) { const rr = await worker.fetch(new Request('https://x.test/api/contact', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7' }, body: '{}' }), live); if (rr.status === 429) { refused++; last = i; } }
  assert.ok(refused >= 20 && last === 89, 'a flood of form posts is slowed down (' + refused + ' refused)');
  const other = await worker.fetch(new Request('https://x.test/api/contact', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.8' }, body: '{}' }), live);
  assert.notEqual(other.status, 429, 'another visitor is not slowed down');
  const get = await worker.fetch(new Request('https://x.test/api/region', { headers: { 'cf-connecting-ip': '203.0.113.7' } }), live);
  assert.notEqual(get.status, 429, 'reading is never slowed down');
  console.log('Rate limit: a flood is slowed down, others are not.'); }
