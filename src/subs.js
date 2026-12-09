// Keepsakes sent on a plan can be changed for as long as the plan runs (see plans.js).
// If it lapses each stays exactly as it was last left; it simply cannot be changed until the plan is renewed.
import { httpError } from './card.js';

const LIVE = ['active', 'trialing', 'past_due'];
const FRESH = 6 * 3600 * 1000;
function db(env) {
  if (!env.DB) throw httpError(503, 'Plans are not switched on yet.');
  return env.DB;
}
// Whether this keepsake may be changed now. Stripe's own word is asked when ours is more than a few hours old.
export async function active(env, cid, now = Date.now(), ask = null) {
  const row = await db(env).prepare('SELECT sub, status, updated FROM subs WHERE cid = ?').bind(cid).first();
  if (!row) return false;
  if (row.sub === 'test' || !env.STRIPE_SECRET_KEY || now - row.updated < FRESH) return LIVE.includes(row.status);
  try {
    const s = ask ? await ask(row.sub) : await (await fetch('https://api.stripe.com/v1/subscriptions/' + encodeURIComponent(row.sub), { headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY } })).json();
    const status = String((s && s.status) || row.status);
    await env.DB.prepare('UPDATE subs SET status = ?, updated = ? WHERE cid = ?').bind(status, now, cid).run();
    return LIVE.includes(status);
  } catch (err) { return LIVE.includes(row.status); }
}
