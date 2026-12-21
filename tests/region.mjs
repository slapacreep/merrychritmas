// Prices for every part of the world: every country gets a price in a currency Stripe can charge, and the amounts make sense.
//   node tests/region.mjs
import assert from 'node:assert/strict';
import { COUNTRIES, FX, localPence, toBase, countryOf, digits } from '../src/region.js';
const env = {}, BASE = [199, 299, 2199];
// Home and unknown visitors see the British price.
assert.deepEqual(localPence(env, 'GB', 799), { currency: 'gbp', pence: 799, country: 'GB' });
assert.equal(localPence(env, '', 799).currency, 'gbp'); assert.equal(localPence(env, '', 799).pence, 799, 'an unknown country sees the British price');
// A country with no entry still gets a price, in dollars.
assert.equal(localPence(env, 'ZZ', 799).currency, 'usd');
// Every listed country: a known currency, a sensible price, whole units where the currency has no small change.
let n = 0;
for (const cc of Object.keys(COUNTRIES)) for (const b of BASE) {
  const p = localPence(env, cc, b), cur = p.currency.toUpperCase(); n++;
  assert.ok(FX[cur], cc + ' has a rate for ' + cur);
  assert.ok(Number.isInteger(p.pence) && p.pence > 0, cc + ' ' + b + ' gives a whole positive amount');
  const gbp = toBase(env, p.pence, p.currency);
  assert.ok(gbp >= b * 0.2 && gbp <= b * 1.45, cc + ' ' + b + ' is worth ' + gbp + 'p in British money, which is out of range');
  assert.ok(gbp >= 40, cc + ' stays above the smallest charge Stripe takes');
  if (digits(cur) === 0) assert.ok(p.pence >= 1, 'whole units for ' + cur);
  if (cur === 'HUF' || cur === 'TWD') assert.equal(p.pence % 100, 0, cur + ' must be in whole units');
}
// The United States pays 9.99 dollars when the British price is 7.99 pounds.
assert.equal(localPence(env, 'US', 799).pence, 999); assert.equal(localPence(env, 'US', 799).currency, 'usd');
// The richest countries pay the British price (give or take the rate), the poorest under half of it.
assert.ok(toBase(env, localPence(env, 'DE', 799).pence, 'eur') >= 799);
assert.ok(toBase(env, localPence(env, 'NG', 799).pence, 'ngn') < 400);
// Country of the visitor: from Cloudflare, and nothing else.
assert.equal(countryOf({ cf: { country: 'fr' } }), 'FR'); assert.equal(countryOf({ headers: new Headers({ 'cf-ipcountry': 'JP' }) }), 'JP');
assert.equal(countryOf({ headers: new Headers({ 'x-country': 'JP' }) }, { ALLOW_FREE: '1' }), 'JP'); assert.equal(countryOf({ headers: new Headers({ 'x-country': 'JP' }) }, {}), '', 'only in test mode');
assert.equal(countryOf({ cf: { country: 'XX' } }), 'XX'); assert.equal(countryOf({}), '');
// The owner can change a rate.
assert.notEqual(localPence({ FX_JSON: '{"USD":2}' }, 'US', 799).pence, localPence(env, 'US', 799).pence);
// Yen are not divided by a hundred.
assert.ok(localPence(env, 'JP', 799).pence > 500 && localPence(env, 'JP', 799).pence < 4000);
// The spreadsheet for Stripe holds exactly what the site charges, and the business plan is one price.
import { readFileSync } from 'node:fs';
const split = l => { const o = []; let c = '', q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"' && l[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; } else if (ch === '"') q = true; else if (ch === ',') { o.push(c); c = ''; } else c += ch; } o.push(c); return o; };
const csv = readFileSync(new URL('../stripe/stripe-prices.csv', import.meta.url), 'utf8').trim().split(/\r?\n/).slice(1).map(split);
const ids = { people_week: 199, people_quarter: 2199, single_card: 299 };
for (const [key, base] of Object.entries(ids)) for (const cc of Object.keys(COUNTRIES)) {
  const p = localPence(env, cc, base), row = csv.find(r => r[3].startsWith(key + '_' + p.currency + '_b') && r[7].split(' ').includes(cc));
  assert.ok(row && +row[5] === p.pence, key + ' ' + cc + ' is in the spreadsheet at what the site charges');
}
assert.deepEqual(csv.filter(r => r[0] === 'ay_business').map(r => [r[4], r[5], r[6]]), [['gbp', '9999', 'month'], ['gbp', '99990', 'year']], 'business is one price');
console.log('region ok: ' + Object.keys(COUNTRIES).length + ' countries, ' + n + ' prices');
