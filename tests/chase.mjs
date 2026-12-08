// Reply reminders, checked without a network: who is due, who is dropped, and that the signed note is genuine.
import assert from 'node:assert/strict';
import * as chase from '../src/chase.js';
import { signFingerprint } from '../src/signing.js';

// A small stand-in for the database, enough for the handful of statements chase.js uses.
function fakeDb() {
  const subs = [], rsvps = [];
  const st = (sql, args = []) => ({
    bind: (...a) => st(sql, a),
    async first() {
      if (/FROM rsvps/.test(sql)) return rsvps.some(r => r.fp === args[0] && r.gid === args[1]) ? { x: 1 } : null;
      if (/COUNT\(\*\)/.test(sql)) return { n: subs.filter(s => s.fp === args[0]).length };
      throw new Error('first: ' + sql);
    },
    async all() { return { results: subs.filter(s => s.next_at <= args[0]).sort((a, b) => a.next_at - b.next_at).map(s => ({ ...s })) }; },
    async run() {
      if (/^INSERT INTO push_subs/.test(sql)) { const [fp, gid, endpoint, every_h, until, next_at] = args; const i = subs.findIndex(s => s.fp === fp && s.gid === gid); const row = { fp, gid, endpoint, every_h, until, next_at, sent: i >= 0 ? subs[i].sent : 0 }; if (i >= 0) subs[i] = row; else subs.push(row); }
      else if (/^DELETE FROM push_subs/.test(sql)) { const i = subs.findIndex(s => s.fp === args[0] && s.gid === args[1]); if (i >= 0) subs.splice(i, 1); }
      else if (/^UPDATE push_subs/.test(sql)) { const s = subs.find(s => s.fp === args[2] && s.gid === args[3]); s.next_at = args[0]; s.sent += args[1]; }
      else throw new Error('run: ' + sql);
    }
  });
  return { prepare: sql => st(sql), subs, rsvps };
}
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const b64u = b => Buffer.from(b).toString('base64url');
const DB = fakeDb();
const env = { DB, LINK_SECRET: 'chase-test-secret-0123456789abcdefghijklmnop', ALLOW_FREE: '1', VAPID_PUBLIC: b64u(await crypto.subtle.exportKey('raw', pair.publicKey)), VAPID_PRIVATE: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)) };
const fp = 'a'.repeat(64), sig = await signFingerprint(env, fp), H = 3600000, T0 = 1800000000000;
const ep = 'https://fcm.googleapis.com/fcm/send/abc123';

// Only real push services, over https.
assert.equal(chase.goodEndpoint(ep), ep);
assert.equal(chase.goodEndpoint('https://web.push.apple.com/QOx'), 'https://web.push.apple.com/QOx');
for (const bad of ['http://fcm.googleapis.com/x', 'https://evil.example/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.example/x', 'https://127.0.0.1/x', 'https://user@fcm.googleapis.com/x', 'javascript:alert(1)', '']) assert.equal(chase.goodEndpoint(bad), '', bad);

// A genuine invitation is needed, and a sensible pace.
await assert.rejects(chase.subscribe(env, { fp, sig: 'forged', gid: '1'.repeat(16), endpoint: ep, every: 1 }, T0), /could not be checked/);
await assert.rejects(chase.subscribe(env, { fp, sig, gid: '1'.repeat(16), endpoint: 'https://evil.example/x', every: 1 }, T0), /could not be switched on/);
await assert.rejects(chase.subscribe(env, { fp, sig, gid: '1'.repeat(16), endpoint: ep, every: 2 }, T0), /could not be switched on/);
assert.deepEqual(await chase.subscribe(env, { fp, sig, gid: '1'.repeat(16), endpoint: ep, every: 1, until: T0 + 5 * H }, T0), { ok: true });
assert.deepEqual(await chase.subscribe(env, { fp, sig, gid: '2'.repeat(16), endpoint: ep + '2', every: 24 }, T0), { ok: true });
assert.equal(DB.subs.length, 2); assert.equal(DB.subs[0].next_at, T0 + H);

// Nothing is due at once; after an hour the hourly guest is reminded, the daily one is not.
const calls = []; const send = async (url, init) => { calls.push([url, init]); return { status: 201 }; };
assert.deepEqual(await chase.run(env, T0 + 10, send), { sent: 0, ended: 0, failed: 0 });
assert.deepEqual(await chase.run(env, T0 + H + 1, send), { sent: 1, ended: 0, failed: 0 });
assert.equal(calls.length, 1); assert.equal(calls[0][0], ep); assert.equal(calls[0][1].method, 'POST'); assert.equal(calls[0][1].body, undefined, 'the push is empty: nothing about the invitation is sent');
assert.equal(DB.subs[0].sent, 1); assert.equal(DB.subs[0].next_at, T0 + 2 * H + 1);

// The signed note names the push service and verifies against the public key.
const auth = calls[0][1].headers.Authorization, jwt = /^vapid t=([^,]+), k=(.+)$/.exec(auth);
assert.ok(jwt && jwt[2] === env.VAPID_PUBLIC);
const [h, c, s] = jwt[1].split('.'), claims = JSON.parse(Buffer.from(c, 'base64url'));
assert.equal(claims.aud, 'https://fcm.googleapis.com'); assert.ok(claims.exp > (T0 + H) / 1000 && claims.exp <= (T0 + H) / 1000 + 86400); assert.match(claims.sub, /^mailto:/);
assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, Buffer.from(s, 'base64url'), new TextEncoder().encode(h + '.' + c)), 'the note is signed with our key');

// A reply ends the reminders: at once when it comes through the server, and at the next round if it came another way.
await chase.forget(env, fp, '1'.repeat(16)); assert.equal(DB.subs.length, 1);
await chase.subscribe(env, { fp, sig, gid: '3'.repeat(16), endpoint: ep + '3', every: 1 }, T0);
DB.rsvps.push({ fp, gid: '3'.repeat(16) });
assert.deepEqual(await chase.run(env, T0 + 2 * H, send), { sent: 0, ended: 1, failed: 0 });
assert.deepEqual(await chase.subscribe(env, { fp, sig, gid: '3'.repeat(16), endpoint: ep, every: 1 }, T0), { ok: true, replied: true }, 'someone who has replied is not signed up');

// A phone that no longer accepts pushes is dropped; a passing failure is tried again next time; the event's passing ends it.
await chase.subscribe(env, { fp, sig, gid: '4'.repeat(16), endpoint: ep + '4', every: 1, until: T0 + 3 * H }, T0);
assert.deepEqual(await chase.run(env, T0 + H + 5, async () => ({ status: 503 })), { sent: 0, ended: 0, failed: 1 });
assert.equal(DB.subs.find(x => x.gid === '4'.repeat(16)).sent, 0);
assert.deepEqual(await chase.run(env, T0 + 2 * H + 10, async () => ({ status: 410 })), { sent: 0, ended: 1, failed: 0 });
await chase.subscribe(env, { fp, sig, gid: '5'.repeat(16), endpoint: ep + '5', every: 1, until: T0 + 2 * H }, T0);
assert.deepEqual(await chase.run(env, T0 + 2 * H + 20, send), { sent: 0, ended: 1, failed: 0 }, 'after the event nobody is chased');
// The daily guest is reminded a day on, and a guest can stop their own.
assert.deepEqual(await chase.run(env, T0 + 24 * H + 1, send), { sent: 1, ended: 0, failed: 0 });
assert.deepEqual(await chase.stop(env, { fp, sig, gid: '2'.repeat(16) }), { ok: true }); assert.equal(DB.subs.length, 0);
console.log('Reply reminders: all checks passed.');
