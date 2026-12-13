// Signing in again by email: a link is made only for an email that has a plan, works once, runs out, and only in the
// browser that asked. The reply never tells anyone whether an email has a plan. Runs on a real SQLite database.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import * as plans from '../src/plans.js';
const sql = new DatabaseSync(':memory:');
for (const f of readdirSync(new URL('../migrations/', import.meta.url)).sort()) sql.exec(readFileSync(new URL('../migrations/' + f, import.meta.url), 'utf8'));
const DB = { prepare(q) { return { bind(...b) { const st = sql.prepare(q); return {
  first: async () => st.get(...b) || null, all: async () => ({ results: st.all(...b) }),
  run: async () => { const r = st.run(...b); return { meta: { changes: Number(r.changes) } }; } }; } }; } };
const env = { DB, SIGNING_KEY: 'k'.repeat(40), LINK_SECRET: 'l'.repeat(40) };
const T0 = 1_800_000_000_000, pid = 'p'.repeat(24), bind = 'b'.repeat(32), other = 'c'.repeat(32);
await plans.open(env, pid, 'test', T0, null, 0, ' Grace@Example.com ');
const sent = []; const send = async l => { sent.push(l); };
const origin = 'https://alwaysyours.io';
// an email with no plan: nothing made, nothing sent
assert.equal(await plans.askSignin(env, 'nobody@example.com', bind, origin, send, T0), null);
assert.equal(sent.length, 0, 'no link for an email with no plan');
// the right email, in any capitals
const link = await plans.askSignin(env, 'GRACE@example.com', bind, origin, send, T0);
assert.ok(link && sent.length === 1 && /^https:\/\/alwaysyours\.io\/\?signin=[0-9a-f]{64}$/.test(link), 'a link is sent');
const token = link.split('=')[1];
assert.equal(sql.prepare('SELECT COUNT(*) n FROM signins WHERE th = ?').get(token).n, 0, 'the link itself is never kept');
assert.ok(!JSON.stringify(sql.prepare('SELECT * FROM plans').all()).includes('grace'), 'the email itself is never kept');
// another browser is refused and does not use the link up
await assert.rejects(() => plans.useSignin(env, token, other, T0 + 1000), e => e.status === 403);
// the browser that asked gets the plan, once
const got = await plans.useSignin(env, token, bind, T0 + 2000);
assert.equal(got.pid, pid); assert.equal(got.key, await plans.planKey(env, pid)); assert.equal(got.active, true); assert.equal(got.left, 240);
await assert.rejects(() => plans.useSignin(env, token, bind, T0 + 3000), e => e.status === 400, 'a used link does nothing');
// a link runs out after fifteen minutes
const l2 = await plans.askSignin(env, 'grace@example.com', bind, origin, send, T0 + 10_000);
await assert.rejects(() => plans.useSignin(env, l2.split('=')[1], bind, T0 + 10_000 + 16 * 60_000), e => e.status === 400, 'an old link does nothing');
// asking too often: three an hour, then quietly nothing
const l3 = await plans.askSignin(env, 'grace@example.com', bind, origin, send, T0 + 20_000);
assert.ok(l3, 'third is made');
assert.equal(await plans.askSignin(env, 'grace@example.com', bind, origin, send, T0 + 30_000), null, 'a fourth in the hour is not');
assert.ok(await plans.askSignin(env, 'grace@example.com', bind, origin, send, T0 + 3_700_000), 'an hour later it is fine again');
// nonsense is refused
await assert.rejects(() => plans.askSignin(env, 'not an email', bind, origin, send, T0), e => e.status === 400);
await assert.rejects(() => plans.askSignin(env, 'grace@example.com', 'x', origin, send, T0), e => e.status === 400);
await assert.rejects(() => plans.useSignin(env, 'zz', bind, T0), e => e.status === 400);
// a plan bought before emails were kept is found through Stripe, then remembered
sql.exec("INSERT INTO plans (pid, sub, status, start, sends, updated, cap, eh) VALUES ('" + 'q'.repeat(24) + "', 'sub_old', 'active', " + T0 + ", 5, " + T0 + ", 0, '')");
const ask = async path => path.startsWith('/customers') ? { data: [{ id: 'cus_1' }] } : { data: [{ id: 'sub_old' }] };
const l4 = await plans.askSignin(env, 'old@example.com', bind, origin, send, T0, ask);
assert.ok(l4, 'an older plan is found through Stripe');
assert.equal((await plans.useSignin(env, l4.split('=')[1], bind, T0 + 1)).left, 235);
assert.notEqual(sql.prepare("SELECT eh FROM plans WHERE sub = 'sub_old'").get().eh, '', 'and remembered for next time');
console.log('signin ok');
