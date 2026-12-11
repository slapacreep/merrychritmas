// The plans on offer: the standard one is the least anyone pays; bigger ones come from PLAN_TIERS and never cost less per send.
import assert from 'node:assert/strict';
import { tiers, tierFor, limit } from '../src/plans.js';
const std = tiers({});
assert.deepEqual(std[0], { sends: 100, pence: 499 }, 'the standard plan is first: 100 sends for £4.99');
assert.ok(std.length > 1 && std.every((t, i) => i === 0 || (t.sends > std[i - 1].sends && t.pence >= std[0].pence)), 'bigger plans have more sends and never cost less');
assert.equal(tierFor({}, 300).sends, 300, 'a plan on offer is found');
assert.equal(tierFor({}, 12345).sends, 100, 'anything else is the standard plan');
assert.equal(tierFor({}, 'x').pence, 499);
assert.deepEqual(tiers({ PLAN_TIERS: '' }), [{ sends: 100, pence: 499 }], 'no extras when none are set');
assert.deepEqual(tiers({ PLAN_TIERS: '50:100,200:799,zz,200:900' }), [{ sends: 100, pence: 499 }, { sends: 200, pence: 799 }], 'cheaper or smaller plans and nonsense are dropped; the first of a repeat wins');
assert.equal(tiers({ SENDS_PER_YEAR: '40', PRICE_PENCE: '600', PLAN_TIERS: '80:1000' })[0].pence, 600, 'the standard plan follows the settings');
assert.equal(limit({}), 100);
console.log('tiers ok');
