// The monthly allowance of free keepsakes: given out, paused, and back on the first of the next month.
import assert from 'node:assert/strict';
import * as free from '../src/free.js';
const rows = new Map();
const DB = { prepare(sql) { return { bind(...a) { return {
  async first() { if (/SELECT n FROM free_uses/.test(sql)) { const k = a[0] + '|' + (/who = '\*'/.test(sql) ? '*' : a[1]); return rows.has(k) ? { n: rows.get(k) } : null; } return null; },
  async run() { const k = a[0] + '|' + (/'\*'/.test(sql) ? '*' : a[1]); rows.set(k, (rows.get(k) || 0) + 1); }
}; } }; } };
const env = { DB, LINK_SECRET: 'x'.repeat(40), FREE_PER_MONTH: '3', FREE_PER_DAY: '100' };
const req = { headers: { get: () => '203.0.113.9' } }, DEC = Date.UTC(2026, 11, 8), JAN = Date.UTC(2027, 0, 1, 0, 5);
assert.equal(await free.open(env, DEC), true, 'free is on at the start of the month');
for (let i = 0; i < 3; i++) await free.allow(env, req, DEC + i * 1000);
assert.equal(await free.open(env, DEC), false, 'once the month\'s allowance is given out, free is off');
await assert.rejects(free.allow(env, req, DEC + 9000), /not available/, 'and a free link is refused');
assert.equal(await free.open(env, JAN), true, 'it is back on the first of the next month');
await free.allow(env, req, JAN);
assert.equal(await free.open({ ...env, FREE_TIER: '0' }, JAN), false, 'and it can still be switched off outright');
console.log('free-tier month checks passed');
