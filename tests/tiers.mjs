// The plans on offer: the standard one is the least anyone pays; bigger ones come from PLAN_TIERS and never cost less per send.
import assert from 'node:assert/strict';
import { tiers, tierFor, limit } from '../src/plans.js';
const std = tiers({});
assert.deepEqual(std, [{ sends: 200, pence: 799 }], 'one plan: 200 sends for £7.99');
const more = tiers({ PLAN_TIERS: '300:1499,600:2199' });
assert.ok(more.length > 1 && more.every((t, i) => i === 0 || (t.sends > more[i - 1].sends && t.pence >= more[0].pence)), 'bigger plans have more sends and never cost less');
assert.equal(tierFor({ PLAN_TIERS: '300:1499' }, 300).sends, 300, 'a plan on offer is found');
assert.equal(tierFor({}, 12345).sends, 200, 'anything else is the standard plan');
assert.equal(tierFor({}, 'x').pence, 799);
assert.deepEqual(tiers({ PLAN_TIERS: '' }), [{ sends: 200, pence: 799 }], 'no extras when none are set');
assert.deepEqual(tiers({ PLAN_TIERS: '50:100,300:999,zz,300:1200' }), [{ sends: 200, pence: 799 }, { sends: 300, pence: 999 }], 'cheaper or smaller plans and nonsense are dropped; the first of a repeat wins');
assert.equal(tiers({ SENDS_PER_YEAR: '40', PRICE_PENCE: '600', PLAN_TIERS: '80:1000' })[0].pence, 600, 'the standard plan follows the settings');
assert.equal(limit({}), 200);
console.log('tiers ok');
