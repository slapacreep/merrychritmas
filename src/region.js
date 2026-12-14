// Prices for every part of the world. The price is made on the server from the country Cloudflare already tells us
// (nothing is stored, nothing is asked). Each country has a currency Stripe can charge in, and a band: a share of the
// UK price that people there can reasonably pay, so the keepsake costs about the same effort everywhere.
// The base price is in British pence (PRICE_PENCE, PLAN_TIERS, ONCE_PENCE). The rates below are approximate
// pounds-to-currency rates: look at them every few months, or set FX_JSON in wrangler.toml, e.g. {"USD":1.3,"EUR":1.17}.
const BANDS = [1, 0.85, 0.65, 0.45, 0.3, 0.92];   // band 6: the United States, so the 7.99 pound plan is 9.99 dollars
const ZERO = new Set(['BIF', 'CLP', 'DJF', 'GNF', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'VND', 'VUV', 'XAF', 'XOF', 'XPF']);
export const FX = {
  GBP: 1, USD: 1.35, EUR: 1.17, AUD: 1.91, CAD: 1.8, CHF: 1.05, DKK: 8.7, NOK: 13.4, SEK: 12.8, PLN: 5.0, CZK: 28.5, HUF: 460, RON: 5.9,
  JPY: 200, KRW: 1850, SGD: 1.7, HKD: 10.1, TWD: 41, MYR: 5.6, THB: 44.7, IDR: 21000, PHP: 74, VND: 33500, INR: 122, PKR: 365, BDT: 158,
  LKR: 390, NPR: 173, CNY: 9.4, AED: 4.8, SAR: 4.9, QAR: 4.7, ILS: 4.3, TRY: 55, EGP: 64, MAD: 12, NGN: 2000, KES: 168, GHS: 14,
  TZS: 3400, ZAR: 23.5, BRL: 7.2, MXN: 24, ARS: 1500, CLP: 1250, COP: 5400, PEN: 4.8, UYU: 53, PYG: 10000, BOB: 9, CRC: 660, DOP: 80,
  GTQ: 10, NZD: 2.2, UAH: 60, KZT: 670, GEL: 3.5, AMD: 500, AZN: 2.2
};
// "country:currency:band" (band 1 = the full UK price, 5 = under a third of it). Every country and territory is listed; one not known to the list pays in US dollars at band 3, and a visitor whose country is not known sees the British price.
const T = `GB:GBP:1 IM:GBP:1 JE:GBP:1 GG:GBP:1 US:USD:6 PR:USD:2 GU:USD:2 CA:CAD:1 AU:AUD:1 NZ:NZD:1
IE:EUR:1 DE:EUR:1 FR:EUR:1 NL:EUR:1 BE:EUR:1 AT:EUR:1 LU:EUR:1 FI:EUR:1 IT:EUR:1 ES:EUR:2 MT:EUR:2 CY:EUR:2 PT:EUR:2 GR:EUR:2 SI:EUR:2 EE:EUR:2 LV:EUR:3 LT:EUR:2 SK:EUR:2 HR:EUR:2 BG:EUR:3 MC:EUR:1 SM:EUR:1 AD:EUR:1 VA:EUR:1
CH:CHF:1 LI:CHF:1 DK:DKK:1 NO:NOK:1 SE:SEK:1 PL:PLN:3 CZ:CZK:2 HU:HUF:3 RO:RON:3
JP:JPY:2 KR:KRW:2 SG:SGD:1 HK:HKD:1 TW:TWD:2 CN:CNY:3 MY:MYR:3 TH:THB:3 ID:IDR:4 PH:PHP:4 VN:VND:4 KH:USD:4 LA:USD:5 MM:USD:5 BN:USD:2 MN:USD:4
IN:INR:5 PK:PKR:5 BD:BDT:5 LK:LKR:5 NP:NPR:5 BT:USD:5 MV:USD:3 AF:USD:5
AE:AED:1 SA:SAR:2 QA:QAR:1 IL:ILS:1 TR:TRY:4 EG:EGP:5 MA:MAD:4 JO:USD:4 LB:USD:4 IQ:USD:5 IR:USD:5 DZ:USD:5 TN:USD:4 LY:USD:5 SY:USD:5 YE:USD:5 PS:USD:4 BH:USD:2 KW:USD:6 OM:USD:2
NG:NGN:5 KE:KES:5 GH:GHS:5 TZ:TZS:5 ZA:ZAR:4 UG:USD:5 ET:USD:5 SN:USD:5 CI:USD:5 CM:USD:5 ZM:USD:5 ZW:USD:5 MZ:USD:5 AO:USD:5 BW:USD:4 NA:USD:4 MU:USD:3 RW:USD:5 SD:USD:5 CD:USD:5 MG:USD:5 ML:USD:5 BF:USD:5 NE:USD:5 TD:USD:5 MW:USD:5 SO:USD:5 SS:USD:5 GA:USD:3 CG:USD:5 LR:USD:5 SL:USD:5 GN:USD:5 BJ:USD:5 TG:USD:5 MR:USD:5 BI:USD:5 LS:USD:5 SZ:USD:5 GM:USD:5 CV:USD:4 SC:USD:3
BR:BRL:4 MX:MXN:3 AR:ARS:4 CL:CLP:3 CO:COP:4 PE:PEN:4 UY:UYU:3 PY:PYG:4 BO:BOB:4 CR:CRC:3 DO:DOP:4 GT:GTQ:4 EC:USD:4 PA:USD:3 HN:USD:5 SV:USD:4 NI:USD:5 VE:USD:5 CU:USD:5 JM:USD:4 TT:USD:3 BS:USD:2 BB:USD:2 HT:USD:5 GY:USD:4 SR:USD:4 BZ:USD:4
UA:UAH:4 KZ:KZT:4 GE:GEL:4 AM:AMD:4 AZ:AZN:4 UZ:USD:5 KG:USD:5 TJ:USD:5 TM:USD:5 BY:USD:4 MD:USD:4 RU:USD:3 RS:USD:3 BA:USD:3 ME:USD:3 MK:USD:3 AL:USD:3 XK:USD:3 IS:USD:6
FJ:USD:4 PG:USD:5 WS:USD:4 TO:USD:4 VU:USD:4 SB:USD:5 NC:USD:2 PF:USD:2
AX:EUR:1 BL:EUR:1 MF:EUR:2 RE:EUR:2 GP:EUR:2 MQ:EUR:2 GF:EUR:2 PM:EUR:2 TF:EUR:2 YT:EUR:3 FO:DKK:1 GL:DKK:1 BV:NOK:1 SJ:NOK:1
GI:GBP:1 FK:GBP:1 SH:GBP:2 GS:GBP:2 IO:GBP:2 NF:AUD:1 CX:AUD:1 CC:AUD:1 HM:AUD:1 NR:AUD:4 KI:AUD:5 TV:AUD:5 CK:NZD:2 NU:NZD:2 TK:NZD:2 PN:NZD:2
BM:USD:6 KY:USD:6 VG:USD:2 VI:USD:2 TC:USD:2 AI:USD:2 AW:USD:2 CW:USD:2 SX:USD:2 BQ:USD:2 AS:USD:2 MP:USD:2 UM:USD:2 MO:USD:2 AQ:USD:3
AG:USD:3 KN:USD:3 LC:USD:3 GD:USD:3 MS:USD:3 WF:USD:3 DM:USD:4 VC:USD:4 PW:USD:4 GQ:USD:4 FM:USD:5 MH:USD:5 TL:USD:5 EH:MAD:5
CF:USD:5 DJ:USD:5 ER:USD:5 GW:USD:5 KM:USD:5 ST:USD:5 KP:USD:5`;
const C = {}; T.split(/\s+/).forEach(x => { const [cc, cur, b] = x.split(':'); if (cc) C[cc] = [cur, +b]; });
export const COUNTRIES = C;
const DEFAULT = ['USD', 3];
export const digits = cur => (ZERO.has(cur) ? 0 : 2);
export function rates(env) { let o = {}; try { if (env && env.FX_JSON) o = JSON.parse(env.FX_JSON) || {}; } catch (e) {} return { ...FX, ...o }; }
// The country of whoever is asking, as Cloudflare gives it. Nothing else is looked at, and nothing is kept.
export function countryOf(request, env) {
  // Only when trying the site on your own computer (test mode) can a country be chosen, by a header, to see its prices.
  const pick = env && env.ALLOW_FREE === '1' && !env.STRIPE_SECRET_KEY && request && request.headers && request.headers.get('x-country');
  if (env && env.ALLOW_FREE === '1' && !env.STRIPE_SECRET_KEY) return /^[A-Z]{2}$/.test(String(pick || '').toUpperCase()) ? String(pick).toUpperCase() : '';
  const cc = String(pick || (request && request.cf && request.cf.country) || (request && request.headers && request.headers.get('cf-ipcountry')) || '').toUpperCase();
  return /^[A-Z]{2}$/.test(cc) ? cc : '';
}
// A price that reads naturally, and stays within a few per cent of what the band intends: 1.29 style under 3, then the
// nearest x.49 or x.99 (never more than 7% under the exact figure), and 499 or 1,990 style for large amounts.
function nice(v, cur) {
  if (ZERO.has(cur) && v < 100) return Math.max(1, Math.round(v));
  if (v < 3) return Math.max(0.49, Math.round((Math.ceil(v * 10 - 1e-9) / 10 - 0.01) * 100) / 100);
  if (v < 100) {
    const lo = Math.floor(v + 1e-9), c = [lo - 0.01, lo + 0.49, lo + 0.99].filter(x => x >= v * 0.93 - 1e-9);
    const best = c.length ? c.reduce((m, x) => (Math.abs(x - v) < Math.abs(m - v) ? x : m)) : lo + 0.99;
    return Math.round(best * 100) / 100;
  }
  const step = Math.pow(10, Math.floor(Math.log10(v)) - 1); let r = Math.round(v / step) * step;
  return r >= 100 ? r - 1 : r;
}
// Where a country pays: its currency, and the amount for a price in British pence.
export function where(env, cc) { if (!cc) return { cc: '', cur: 'GBP', band: 1 }; const [cur, band] = C[cc] || DEFAULT, fx = rates(env); return fx[cur] ? { cc: C[cc] ? cc : '', cur, band } : { cc, cur: 'USD', band }; }
export function localPence(env, cc, basePence) {
  const w = where(env, cc), fx = rates(env), v = nice(basePence / 100 * fx[w.cur] * BANDS[w.band - 1], w.cur);
  let minor = Math.round(v * Math.pow(10, digits(w.cur)));
  if ((w.cur === 'HUF' || w.cur === 'TWD')) minor = Math.round(minor / 100) * 100;
  return { currency: w.cur.toLowerCase(), pence: minor, country: w.cc };
}
// What a payment was worth in British pence, so the owner's totals stay in one currency.
export function toBase(env, amount, currency) {
  const cur = String(currency || 'gbp').toUpperCase(), fx = rates(env)[cur]; if (!fx) return Math.round(amount);
  return Math.round(amount / Math.pow(10, digits(cur)) / fx * 100);
}
