// What people buy, for the owner. Counts only: the kind of sale, the occasion, the plan size, the money, the country
// and region (from Cloudflare, which works them out from the network address and gives back only those two words),
// and the time. No name, address, card, link, words or network address is ever kept. A town is not kept either: in a
// small place a count of one can point at a person, so the smallest place shown is a region.
import { httpError } from './card.js';

const KINDS = ['card', 'free', 'once', 'plan', 'enquiry'];   // a keepsake on a plan, a free keepsake, a one-off, a plan alone, a business enquiry
const clean = (s, n) => String(s == null ? '' : s).replace(/[^\p{L}\p{N} .'\-]/gu, '').slice(0, n);
export function geo(request) {
  const cf = (request && request.cf) || {};
  return { cc: clean(cf.country, 2).toUpperCase(), rg: clean(cf.region, 60) };
}
// One sale, once. "sid" is the payment's own id (or nothing for a free keepsake).
export async function record(env, { kind, occ, tier, seg, amount, cc, rg, sid }) {
  if (!env.DB || KINDS.indexOf(kind) < 0) return;
  try {
    await env.DB.prepare('INSERT OR IGNORE INTO stats (ts, kind, occ, tier, seg, amount, cc, rg, sid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(Date.now(), kind, clean(occ, 24), clean(tier, 12), seg === 'b' ? 'b' : 'p', Math.max(0, parseInt(amount, 10) || 0), clean(cc, 2), clean(rg, 60), sid ? clean(sid, 80) : null).run();
  } catch (err) { console.error(err); }
}
const DAY = 864e5;
// period: day (last 24 hours, by hour), week (7 days), month (30 days), year (12 months, by month), all.
export async function report(env, q) {
  const now = Date.now(), per = ['day', 'week', 'month', 'year', 'all'].indexOf(q.period) >= 0 ? q.period : 'month';
  const span = { day: DAY, week: 7 * DAY, month: 30 * DAY, year: 365 * DAY, all: 3650 * DAY }[per], from = now - span;
  const where = ['ts >= ?'], bind = [from];
  if (KINDS.indexOf(q.kind) >= 0) { where.push('kind = ?'); bind.push(q.kind); }
  if (q.seg === 'b' || q.seg === 'p') { where.push('seg = ?'); bind.push(q.seg); }
  if (q.occ) { where.push('occ = ?'); bind.push(clean(q.occ, 24)); }
  if (q.cc) { where.push('cc = ?'); bind.push(clean(q.cc, 2).toUpperCase()); }
  const w = ' WHERE ' + where.join(' AND ');
  const all = async (sql) => (await env.DB.prepare(sql).bind(...bind).all()).results || [];
  const tot = (await env.DB.prepare('SELECT COUNT(*) n, COALESCE(SUM(amount),0) pence FROM stats' + w).bind(...bind).first()) || { n: 0, pence: 0 };
  const by = col => all('SELECT ' + col + ' k, COUNT(*) n, COALESCE(SUM(amount),0) pence FROM stats' + w + ' GROUP BY ' + col + ' ORDER BY n DESC LIMIT 25');
  const rows = await all('SELECT ts, amount FROM stats' + w + ' ORDER BY ts');
  // The time line: a bucket for each hour, day or month in the period.
  const step = per === 'day' ? 36e5 : DAY, months = per === 'year' || per === 'all';
  const line = new Map();
  for (const r of rows) {
    const d = new Date(r.ts), k = months ? d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') : per === 'day' ? Math.floor(r.ts / step) * step : Math.floor(r.ts / DAY) * DAY;
    const b = line.get(k) || { k, n: 0, pence: 0 }; b.n++; b.pence += r.amount; line.set(k, b);
  }
  return { period: per, from, now, total: { n: tot.n, pence: tot.pence }, line: [...line.values()],
    kinds: await by('kind'), occasions: await by('occ'), plans: await by('tier'), segments: await by('seg'), countries: await by('cc'), regions: await by("cc || ' ' || rg") };
}
export async function ownerReport(env, body) {
  if (!env.DB) throw httpError(503, 'The database is not set up yet.');
  return report(env, body || {});
}
