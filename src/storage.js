// Storage by customer, for the owner: how much each customer's photos, music and voices take up, and what that costs.
// The sizes come from the bucket itself, so they are always what is really stored. Each card's files are matched to
// who paid for it: its plan (through subs), or its one-off payment (card_owner). Customers are shown by Stripe's own
// id for the plan or payment, which the owner can look up in Stripe; no name or email is kept here.
// Cost: Cloudflare R2 charges by the gigabyte-month. R2_USD_PER_GB (default 0.015) and USD_TO_GBP (default 0.79) can
// be set in wrangler.toml if either changes. R2's first 10 GB each month are free across the whole account.
const PAGE = 1000, MAX_PAGES = 50;

// A one-off card, or one made by the owner, is noted as it is made.
export async function note(env, cid, ref, now = Date.now()) {
  if (!env.DB || !cid || !ref) return;
  try { await env.DB.prepare('INSERT INTO card_owner (cid, ref, created) VALUES (?, ?, ?) ON CONFLICT (cid) DO NOTHING').bind(cid, String(ref).slice(0, 120), now).run(); } catch { /* the table arrives with migration 0017 */ }
}

export function rates(env) {
  const usd = +env.R2_USD_PER_GB > 0 ? +env.R2_USD_PER_GB : 0.015, fx = +env.USD_TO_GBP > 0 ? +env.USD_TO_GBP : 0.79;
  return { usdPerGb: usd, usdToGbp: fx, gbpPerGb: usd * fx, freeGb: 10 };
}

export async function report(env) {
  const r = rates(env), cards = new Map();
  let truncated = false;
  if (env.BUCKET) {
    let cursor, pages = 0;
    do {
      const l = await env.BUCKET.list({ prefix: 'files/', limit: PAGE, cursor });
      for (const o of l.objects || []) {
        const m = /^files\/([A-Za-z0-9_-]{22})\//.exec(o.key); if (!m) continue;
        const c = cards.get(m[1]) || { bytes: 0, files: 0 }; c.bytes += o.size || 0; c.files++; cards.set(m[1], c);
      }
      cursor = l.truncated ? l.cursor : undefined; pages++;
    } while (cursor && pages < MAX_PAGES);
    truncated = !!cursor;
  }
  const all = async sql => { try { return (await env.DB.prepare(sql).all()).results || []; } catch { return []; } };
  const subs = env.DB ? await all('SELECT cid, pid, sub FROM subs') : [], plans = env.DB ? await all('SELECT pid, sub, status, term FROM plans') : [], owners = env.DB ? await all('SELECT cid, ref FROM card_owner') : [];
  const planOf = new Map(subs.map(s => [s.cid, s])), planRow = new Map(plans.map(p => [p.pid, p])), refOf = new Map(owners.map(o => [o.cid, o.ref]));
  const users = new Map();
  for (const [cid, c] of cards) {
    const s = planOf.get(cid), ref = refOf.get(cid);
    let key, row;
    if (s && s.pid) { const p = planRow.get(s.pid) || {}; key = 'plan:' + s.pid; row = { kind: 'plan', user: p.sub || s.sub || s.pid, plan: p.term === 'w' ? 'Weekly' : p.term === 'q' ? 'Quarterly' : 'Plan', status: p.status || '' }; }
    else if (ref === 'owner') { key = 'owner'; row = { kind: 'owner', user: 'Owner (you)', plan: '', status: '' }; }
    else if (ref) { key = 'once:' + ref; row = { kind: 'once', user: ref, plan: 'One-off', status: '' }; }
    else { key = 'unknown'; row = { kind: 'unknown', user: 'Before tracking began', plan: '', status: '' }; }
    const u = users.get(key) || { ...row, cards: 0, files: 0, bytes: 0 };
    u.cards++; u.files += c.files; u.bytes += c.bytes; users.set(key, u);
  }
  const cost = b => (b / 1e9) * r.gbpPerGb;
  const rows = [...users.values()].map(u => ({ ...u, gbpMonth: cost(u.bytes), gbpYear: cost(u.bytes) * 12 })).sort((a, b) => b.bytes - a.bytes);
  const bytes = rows.reduce((t, u) => t + u.bytes, 0);
  return { rows, total: { users: rows.length, cards: cards.size, files: rows.reduce((t, u) => t + u.files, 0), bytes, gbpMonth: cost(bytes), gbpYear: cost(bytes) * 12, billedGbpMonth: cost(Math.max(0, bytes - r.freeGb * 1e9)) }, rates: r, truncated };
}

export function csv(rep) {
  const q = v => '"' + String(v).replace(/"/g, '""') + '"';
  const lines = [['Customer (Stripe id)', 'Type', 'Status', 'Cards', 'Files', 'MB stored', 'Cost per month (GBP)', 'Cost per year (GBP)']]
    .concat(rep.rows.map(u => [u.user, u.plan || u.kind, u.status, u.cards, u.files, (u.bytes / 1e6).toFixed(2), u.gbpMonth.toFixed(4), u.gbpYear.toFixed(4)]))
    .concat([['Total', '', '', rep.total.cards, rep.total.files, (rep.total.bytes / 1e6).toFixed(2), rep.total.gbpMonth.toFixed(4), rep.total.gbpYear.toFixed(4)]]);
  return lines.map(l => l.map(q).join(',')).join('\r\n');
}
