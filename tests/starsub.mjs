// "A new star" notices: who is told, when, and that only empty pushes are ever sent.
import assert from 'node:assert/strict';
import * as stars from '../src/stars.js';
const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const rows = new Map(), key = (s, e) => s + '|' + e;
const DB = { prepare(sql) { return { bind(...b) { return {
  async first() { if (/FROM shorts/.test(sql)) return b[0] === 'Abcd1234' ? { x: 1 } : null; if (/COUNT/.test(sql)) return { n: [...rows.values()].filter(r => r.sid === b[0]).length }; return null; },
  async all() { return { results: /next_at <= \?/.test(sql) ? [...rows.values()].filter(r => r.next_at <= b[0]) : [...rows.values()].filter(r => r.sid === b[0] && r.who === 'r') }; },
  async run() {
    if (/^INSERT/.test(sql)) rows.set(key(b[0], b[1]), { sid: b[0], endpoint: b[1], who: b[2], times: b[3], next_at: b[4] });
    else if (/^DELETE/.test(sql)) rows.delete(key(b[0], b[1]));
    else if (/^UPDATE/.test(sql)) Object.assign(rows.get(key(b[2], b[3])), { times: b[0], next_at: b[1] });
  } }; } }; } };
const env = { DB, VAPID_PUBLIC: Buffer.from(await crypto.subtle.exportKey('raw', kp.publicKey)).toString('base64url'), VAPID_PRIVATE: JSON.stringify(await crypto.subtle.exportKey('jwk', kp.privateKey)) };
const NOW = Date.UTC(2026, 11, 9, 9), DAY = 86400000, them = 'https://fcm.googleapis.com/fcm/send/them', me = 'https://fcm.googleapis.com/fcm/send/me';
await assert.rejects(stars.subscribe(env, { sid: 'Abcd1234', endpoint: 'https://evil.example.com/x', times: [] }, NOW), /could not be told/, 'only the phone makers\' push services are ever called');
await assert.rejects(stars.subscribe(env, { sid: 'Zzzz9999', endpoint: them, times: [] }, NOW), /could not be found/, 'only for a link that exists');
await stars.subscribe(env, { sid: 'Abcd1234', endpoint: them, who: 'r', times: [NOW + 2 * DAY, NOW - DAY, NOW + 40 * 366 * DAY, NOW + DAY] }, NOW);
await stars.subscribe(env, { sid: 'Abcd1234', endpoint: me, who: 's', times: [NOW + DAY] }, NOW);
assert.deepEqual(JSON.parse(rows.get(key('Abcd1234', them)).times), [NOW + DAY, NOW + 2 * DAY], 'only coming moments are kept, in order');
const sent = []; const send = async (url, o) => { sent.push([url, o]); return { status: 201 }; };
assert.equal((await stars.run(env, NOW, send)).sent, 0, 'nothing before its moment');
assert.deepEqual(await stars.run(env, NOW + DAY + 60000, send), { sent: 2, ended: 1, failed: 0 }, 'each phone is told at its moment; a sender with no more days is done');
assert.ok(sent.every(([, o]) => o.headers['Content-Length'] === '0' && !o.body), 'the push is empty: no words leave the phone');
assert.ok(rows.has(key('Abcd1234', them)) && !rows.has(key('Abcd1234', me)));
assert.equal((await stars.run(env, NOW + DAY + 120000, send)).sent, 0, 'and not told twice for the same moment');
assert.equal(await stars.changed(env, 'Abcd1234', NOW, send), 1, 'when the sender changes it, whoever received it is told now');
await stars.run(env, NOW + 2 * DAY + 1, send);
assert.ok(rows.has(key('Abcd1234', them)), 'a recipient stays on, to hear of later changes');
assert.equal(await stars.changed(env, 'Abcd1234', NOW, async () => ({ status: 410 })), 0); assert.ok(!rows.has(key('Abcd1234', them)), 'a phone that no longer accepts them is forgotten');
// A phone's own list of people: no keepsake behind it, only its own id, and it is done when its days are.
await assert.rejects(stars.subscribe(env, { sid: 'Abcd1234', endpoint: them, who: 'p', times: [] }, NOW), /could not be told/, 'a list needs its own kind of id');
await stars.subscribe(env, { sid: 'p_Abcdefg123', endpoint: them, who: 'p', times: [NOW + DAY] }, NOW);
assert.equal(rows.get(key('p_Abcdefg123', them)).who, 'p');
assert.deepEqual(await stars.run(env, NOW + DAY + 1, send), { sent: 1, ended: 1, failed: 0 }, 'a list with no more days is done');
console.log('new-star notices: all checks passed');
