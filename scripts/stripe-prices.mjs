// Loads stripe/stripe-prices.csv into Stripe: one product for each product_id, one price for each price_lookup_key.
// Safe to run again: what already exists is left alone.
//   npm run stripe:prices -- --dry                       checks the file and says what it would do
//   STRIPE_SECRET_KEY=sk_live_... npm run stripe:prices   creates them (use sk_test_... first to try it)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const file = fileURLToPath(new URL('../stripe/stripe-prices.csv', import.meta.url));
const dry = process.argv.includes('--dry'), key = process.env.STRIPE_SECRET_KEY || '';
function parse(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; } else if (c === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; } else cur += c; }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const head = rows.shift(); return rows.filter(r => r.length === head.length).map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
const rows = parse(readFileSync(file, 'utf8')), problems = [], keys = new Set();
for (const r of rows) {
  if (!/^[a-z0-9_]+$/.test(r.product_id)) problems.push('bad product_id ' + r.product_id);
  if (keys.has(r.price_lookup_key)) problems.push('repeated key ' + r.price_lookup_key); keys.add(r.price_lookup_key);
  if (!/^[a-z]{3}$/.test(r.currency)) problems.push('bad currency in ' + r.price_lookup_key);
  if (!/^\d+$/.test(r.unit_amount) || +r.unit_amount < 1) problems.push('bad amount in ' + r.price_lookup_key);
  if (!['week', 'month', 'quarter', 'year', 'one_time'].includes(r.interval)) problems.push('bad interval in ' + r.price_lookup_key);
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
const products = [...new Set(rows.map(r => r.product_id))];
console.log(rows.length + ' prices for ' + products.length + ' products.');
if (dry) { console.log('The file is fine. Nothing was sent to Stripe.'); process.exit(0); }
if (!/^(sk|rk)_(live|test)_/.test(key)) { console.error('Set STRIPE_SECRET_KEY first (sk_test_... to try it).'); process.exit(1); }
const api = async (method, path, body) => {
  const res = await fetch('https://api.stripe.com/v1' + path, { method, headers: { Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) }, body: body ? new URLSearchParams(body).toString() : undefined });
  const j = await res.json(); if (!res.ok && !(j.error && j.error.code === 'resource_missing')) throw new Error(path + ': ' + (j.error && j.error.message)); return j;
};
let made = 0, kept = 0;
for (const id of products) {
  const r = rows.find(x => x.product_id === id), have = await api('GET', '/products/' + id);
  if (have.error) await api('POST', '/products', { id, name: r.product_name, description: r.product_description }); 
}
for (const r of rows) {
  const found = await api('GET', '/prices?lookup_keys[]=' + encodeURIComponent(r.price_lookup_key) + '&limit=1');
  if (found.data && found.data.length) { kept++; continue; }
  const body = { product: r.product_id, currency: r.currency, unit_amount: r.unit_amount, lookup_key: r.price_lookup_key, nickname: r.product_description };
  // A quarter is three months to Stripe.
  if (r.interval === 'quarter') { body['recurring[interval]'] = 'month'; body['recurring[interval_count]'] = '3'; }
  else if (r.interval !== 'one_time') body['recurring[interval]'] = r.interval;
  await api('POST', '/prices', body); made++;
}
console.log('Created ' + made + ' prices, left ' + kept + ' that already existed.');
