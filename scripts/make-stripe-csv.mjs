// Rebuilds stripe/stripe-prices.csv from the prices the site charges (src/region.js), so the two can never differ.
//   npm run stripe:csv      (run it whenever a price, a band or an exchange rate changes, then load it with stripe:prices)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { localPence, COUNTRIES, digits } from '../src/region.js';
const out = fileURLToPath(new URL('../stripe/stripe-prices.csv', import.meta.url));
const q = s => (/[",]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);
const P = [
  { id: 'ay_plan_quarterly', name: 'Always Yours, quarterly plan', desc: '60 sends a quarter, everything included. Cancel anytime, free.', key: 'people_quarter', base: 2199, interval: 'quarter' },
  { id: 'ay_plan_weekly', name: 'Always Yours, weekly plan', desc: '5 sends a week, everything included. Cancel anytime, free.', key: 'people_week', base: 199, interval: 'week' },
  { id: 'ay_single_card', name: 'Always Yours, one card', desc: 'One keepsake paid for by itself, no plan needed.', key: 'single_card', base: 299, interval: 'one_time' },
];
const rows = [['product_id', 'product_name', 'product_description', 'price_lookup_key', 'currency', 'unit_amount', 'interval', 'countries']];
const sheet = {};
for (const p of P) {
  const g = {};
  for (const cc of Object.keys(COUNTRIES).sort()) { const l = localPence({}, cc, p.base), band = COUNTRIES[cc][1], k = p.key + '_' + l.currency + '_b' + band; (g[k] = g[k] || { cur: l.currency, pence: l.pence, ccs: [] }).ccs.push(cc); (sheet[cc] = sheet[cc] || {})[p.key] = l.pence / Math.pow(10, digits(l.currency.toUpperCase())); }
  for (const k of Object.keys(g).sort()) rows.push([p.id, p.name, p.desc, k, g[k].cur, String(g[k].pence), p.interval, g[k].ccs.join(' ')]);
}
rows.push(['ay_business', 'Always Yours, for business', '2,000 sends a month, your logo, colours and font.', 'business_gbp_month', 'gbp', '9999', 'month', 'Everywhere (quoted in pounds)']);
rows.push(['ay_business', 'Always Yours, for business', '2,000 sends a month, paid yearly: two months free.', 'business_gbp_year', 'gbp', '99990', 'year', 'Everywhere (quoted in pounds)']);
writeFileSync(out, rows.map(r => r.map(q).join(',')).join('\n') + '\n');
console.log(rows.length - 1 + ' rows written');
