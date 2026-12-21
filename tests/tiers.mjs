// The plans: quarterly and weekly, each with its sends for the period paid for; older plans keep a yearly count.
// Cancelling is free: to the end of what is paid (and can be kept on until then), or today with the unused days paid back.
// Runs on a real SQLite database, with Stripe played by a stand-in.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import * as plans from '../src/plans.js';
const { tiers, tierFor, limit, billing, periodEnd, unused } = plans;
assert.deepEqual(tiers({}), [{ term: 'q', sends: 60, pence: 2199 }, { term: 'w', sends: 5, pence: 199 }], 'quarterly 60 sends for £21.99, weekly 5 for £1.99');
assert.equal(tierFor({}, 'w').pence, 199); assert.equal(tierFor({}, 'x').term, 'q', 'anything else is quarterly');
assert.equal(tiers({ WEEK_PENCE: '249', QUARTER_SENDS: '70' })[1].pence, 249); assert.equal(tiers({ QUARTER_SENDS: '70' })[0].sends, 70);
assert.deepEqual(billing('w'), { interval: 'week' }); assert.deepEqual(billing('q'), { interval: 'month', interval_count: 3 });
const J1 = Date.UTC(2027, 0, 1);
assert.equal(periodEnd(J1, 'w'), Date.UTC(2027, 0, 8)); assert.equal(periodEnd(J1, 'q'), Date.UTC(2027, 3, 1)); assert.equal(limit({}), 240);
// what is paid back: the whole days not yet used, never more than was paid
const D = 864e5;
assert.equal(unused(700, 0, 7 * D, 2 * D), 500); assert.equal(unused(700, 0, 7 * D, 2.5 * D), 400, 'today counts as used');
assert.equal(unused(700, 0, 7 * D, 7 * D), 0); assert.equal(unused(700, 0, 7 * D, -D), 700); assert.equal(unused(0, 0, 7 * D, D), 0);

const sql = new DatabaseSync(':memory:');
for (const f of readdirSync(new URL('../migrations/', import.meta.url)).sort()) sql.exec(readFileSync(new URL('../migrations/' + f, import.meta.url), 'utf8'));
const DB = { prepare(q) { return { bind(...b) { const st = sql.prepare(q); return {
  first: async () => st.get(...b) || null, all: async () => ({ results: st.all(...b) }),
  run: async () => { const r = st.run(...b); return { meta: { changes: Number(r.changes) } }; } }; } }; } };
const env = { DB, SIGNING_KEY: 'k'.repeat(40), LINK_SECRET: 'l'.repeat(40) };
// a weekly plan: five sends, then refused, then five more the next week
const pw = 'w'.repeat(22); await plans.open(env, pw, 'test', J1, null, 0, '', 'w');
for (let i = 0; i < 5; i++) await plans.use(env, pw, 'c' + i + 'x'.repeat(20), J1 + i);
await assert.rejects(() => plans.use(env, pw, 'c9' + 'x'.repeat(20), J1 + 10), e => e.status === 402 && /this week/.test(e.message));
let st = await plans.status(env, pw, J1 + 8 * D); assert.equal(st.left, 5); assert.equal(st.term, 'w'); assert.equal(st.renews, J1 + 14 * D);
// a quarterly plan: sixty
const pq = 'q'.repeat(22); await plans.open(env, pq, 'test', J1, null, 0, '', 'q');
st = await plans.status(env, pq, J1); assert.equal(st.limit, 60); assert.equal(st.renews, Date.UTC(2027, 3, 1));
// cancelling in test mode: to the end, kept on, then today
let c = await plans.cancel(env, pq, 'end', J1 + D); assert.equal(c.ends, Date.UTC(2027, 3, 1));
assert.equal((await plans.status(env, pq, J1 + D)).ends, Date.UTC(2027, 3, 1)); assert.equal((await plans.status(env, pq, J1 + D)).active, true, 'still runs until then');
await plans.cancel(env, pq, 'keep', J1 + D); assert.equal((await plans.status(env, pq, J1 + D)).ends, 0, 'kept on');
await plans.cancel(env, pq, 'now', J1 + D); assert.equal((await plans.status(env, pq, J1 + D)).active, false, 'stopped today');
await assert.rejects(() => plans.cancel(env, pq, 'now', J1 + D), e => e.status === 409);
await assert.rejects(() => plans.cancel(env, pw, 'later', J1), e => e.status === 400);
// with Stripe: today, with the unused days of the latest payment paid back, and no fee
const ps = 's'.repeat(22); await plans.open(env, ps, 'sub_1', J1, async () => ({ status: 'active' }), 0, '', 'q');
const calls = [], from = J1 / 1000, to = Date.UTC(2027, 3, 1) / 1000;
const stripe = async (m, path, body) => {
  calls.push([m, path, body]);
  if (path.startsWith('/subscriptions/') && m === 'GET') return { id: 'sub_1', customer: 'cus_1', items: { data: [{ current_period_start: from, current_period_end: to }] } };
  if (path.startsWith('/charges')) return { data: [{ id: 'ch_1', paid: true, status: 'succeeded', amount: 2199, amount_refunded: 0, currency: 'gbp', created: from + 5 }] };
  if (path.startsWith('/customers/')) return { email: 'a@example.com' };
  return {};
};
const q = await plans.cancel(env, ps, 'quote', J1 + 30 * D, stripe);
assert.equal(q.ends, to * 1000); assert.equal(q.back, Math.floor(2199 * (to * 1000 - J1 - 30 * D) / (to * 1000 - J1)), 'quote: the unused share');
assert.ok(!calls.some(x => x[0] !== 'GET'), 'a quote changes nothing');
const e = await plans.cancel(env, ps, 'end', J1 + 30 * D, stripe);
assert.deepEqual(calls.at(-1), ['POST', '/subscriptions/sub_1', { cancel_at_period_end: 'true' }]); assert.equal(e.email, 'a@example.com');
const n = await plans.cancel(env, ps, 'now', J1 + 30 * D, stripe);
assert.ok(calls.some(x => x[0] === 'DELETE' && x[1] === '/subscriptions/sub_1'), 'subscription ended');
const rf = calls.find(x => x[1] === '/refunds'); assert.ok(rf && +rf[2].amount === q.back && rf[2].charge === 'ch_1', 'paid back in full for the unused days');
assert.equal(n.back, q.back); assert.ok(!calls.some(x => /invoiceitems|fee/.test(x[1])), 'no fee is ever charged');
assert.equal((await plans.status(env, ps, J1 + 31 * D)).active, false);
// told by Stripe of a cancellation to the end of the period
const pt = 't'.repeat(22); await plans.open(env, pt, 'sub_2', J1, async () => ({ status: 'active' }), 0, '', 'w');
await plans.fromStripe(env, { id: 'sub_2', status: 'active', cancel_at_period_end: true, items: { data: [{ current_period_end: from + 7 * 86400 }] } }, J1 + 1);
assert.equal((await plans.status(env, pt, J1 + 2)).ends, J1 + 7 * D);
console.log('plans ok: weekly, quarterly, free cancelling');

// More sends: weekly at the same price for each send; quarterly on a curve that ends at three months of £99.99.
{
  const { steps, packPence, goodQty, tierFor } = plans, S = steps({});
  assert.deepEqual(S.w.map(s => s[0]), [1, 2, 3, 4, 5, 6]); assert.deepEqual(S.q.map(s => s[0]), [1, 2, 4, 8, 16, 25, 50, 100]);
  assert.equal(goodQty({}, 'w', 7), 1); assert.equal(goodQty({}, 'w', '4'), 4); assert.equal(goodQty({}, 'q', 3), 1); assert.equal(goodQty({}, 'q', 100), 100);
  assert.equal(tierFor({}, 'w', 6).sends, 30); assert.equal(tierFor({}, 'w', 6).pence, 1194, 'thirty a week is six times £1.99');
  assert.equal(tierFor({}, 'q', 100).sends, 6000); assert.equal(tierFor({}, 'q', 100).pence, 29997, '2,000 a month is £99.99 a month');
  const each = S.q.map(s => tierFor({}, 'q', s[0]).pence / (60 * s[0]));
  assert.ok(each.every((p, i) => !i || p < each[i - 1]), 'each send costs less as the plan grows');
  assert.ok(Math.abs(each[each.length - 1] - 4.9995) < 0.001, 'down to 5p a send, never less');
  assert.equal(packPence({}, 'q', 2199, 1), 2199); assert.equal(tierFor({}, 'w').sends, 5);
  const pk = 'k'.repeat(22); await plans.open(env, pk, 'test', J1, null, 20, '', 'w');
  assert.equal((await plans.status(env, pk, J1)).limit, 20, 'a weekly plan of twenty holds twenty sends');
  console.log('quarterly ladder:', S.q.map(s => 60 * s[0] + '=' + (tierFor({}, 'q', s[0]).pence / 100).toFixed(2)).join(' '));
}
console.log('packs ok');
