// Storage by customer: sizes from the bucket, matched to plans and one-off payments, with the cost worked out.
import assert from 'node:assert/strict';
import * as storage from '../src/storage.js';
const A = 'a'.repeat(22), B = 'b'.repeat(22), C = 'c'.repeat(22), D = 'd'.repeat(22);
const objects = [{ key: `files/${A}/audio`, size: 6e6 }, { key: `files/${A}/place`, size: 1e6 }, { key: `files/${B}/audio`, size: 3e6 }, { key: `files/${C}/end`, size: 5e5 }, { key: `files/${D}/voices`, size: 2e5 }, { key: 'other/x', size: 9e9 }];
const notes = [];
const env = {
  BUCKET: { list: async ({ cursor }) => (cursor ? { objects: objects.slice(3), truncated: false } : { objects: objects.slice(0, 3), truncated: true, cursor: 'n' }) },
  DB: { prepare: sql => ({ bind: (...a) => ({ run: async () => { notes.push(a); } }), all: async () => ({ results: /FROM subs/.test(sql) ? [{ cid: A, pid: 'p1', sub: 'sub_123' }, { cid: B, pid: 'p1', sub: 'sub_123' }] : /FROM plans/.test(sql) ? [{ pid: 'p1', sub: 'sub_123', status: 'active', term: 'q' }] : [{ cid: C, ref: 'cs_test_9' }] }) }) }
};
const r = await storage.report(env);
assert.equal(r.total.cards, 4); assert.equal(r.total.bytes, 10.7e6); assert.equal(r.rows.length, 3);
assert.deepEqual([r.rows[0].user, r.rows[0].plan, r.rows[0].cards, r.rows[0].files, r.rows[0].bytes], ['sub_123', 'Quarterly', 2, 3, 10e6], 'a plan holder: both cards together');
assert.equal(r.rows[1].user, 'cs_test_9'); assert.equal(r.rows[1].plan, 'One-off'); assert.equal(r.rows[2].kind, 'unknown');
assert.ok(Math.abs(r.rows[0].gbpMonth - 0.01 * 0.015 * 0.79) < 1e-9, 'cost is gigabytes times the rate'); assert.equal(r.total.billedGbpMonth, 0, 'under the free 10 GB nothing is billed');
assert.match(storage.csv(r), /"sub_123","Quarterly","active","2","3","10\.00"/);
await storage.note(env, C, 'cs_live_1'); assert.deepEqual(notes[0].slice(0, 2), [C, 'cs_live_1']);
assert.equal(storage.rates({ R2_USD_PER_GB: '0.02', USD_TO_GBP: '0.8' }).gbpPerGb, 0.016);
console.log('storage ok');
