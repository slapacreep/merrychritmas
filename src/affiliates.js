// Affiliates, payouts and contact messages, kept in Cloudflare D1 (the DB binding).
// An affiliate gets a short code for their link and a private key for their dashboard. Only a hash of the key is stored.
// A sale is recorded once per Stripe payment, with the affiliate's share (AFFILIATE_SHARE, 0.5 by default) of what the
// customer actually paid. Payouts are made by hand and recorded from the owner's dashboard.
// Nothing here ever touches a card: cards stay in their links.
import { httpError } from './card.js';
import { toB64u, sameText } from './token.js';

export const share = env => { const s = parseFloat(env.AFFILIATE_SHARE || '0.5'); return s >= 0 && s <= 1 ? s : 0.5; };
export const validCode = c => typeof c === 'string' && /^[a-z0-9]{6}$/.test(c);
const validKey = k => typeof k === 'string' && /^[A-Za-z0-9_-]{32}$/.test(k);
const clean = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '';
const day = t => new Date(t).toISOString().slice(0, 10);

function db(env) {
  if (!env.DB) throw httpError(503, 'This is not switched on yet.');
  return env.DB;
}
async function hash(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
// Passwords: PBKDF2-SHA256, 100,000 rounds, a fresh salt for each.
async function passHash(password, saltHex) {
  const salt = saltHex ? Uint8Array.from(saltHex.match(/../g).map(h => parseInt(h, 16))) : crypto.getRandomValues(new Uint8Array(16));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, base, 256));
  const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return { hash: hex(bits), salt: hex(salt) };
}
// At least 12 characters (current NIST guidance for a password used on its own), and not one repeated character.
const goodPassword = p => typeof p === 'string' && p.length >= 12 && p.length <= 200 && !/^(.)\1+$/.test(p);
const validEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
// Bank details are locked with the BANK_KEY secret (32 random bytes, base64) before they reach the database.
async function bankKey(env) {
  if (!env.BANK_KEY) throw httpError(503, 'Payout details are not switched on yet.');
  const raw = Uint8Array.from(atob(env.BANK_KEY), c => c.charCodeAt(0));
  if (raw.length !== 32) throw httpError(503, 'Payout details are not switched on yet.');
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function lockBank(env, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await bankKey(env), new TextEncoder().encode(JSON.stringify(obj))));
  const all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12);
  return btoa(String.fromCharCode(...all));
}
async function openBank(env, text) {
  if (!text) return null;
  const all = Uint8Array.from(atob(text), c => c.charCodeAt(0));
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, await bankKey(env), all.slice(12));
  return JSON.parse(new TextDecoder().decode(pt));
}
function newKey() { return toB64u(crypto.getRandomValues(new Uint8Array(24))); }
// How long a signed-in device stays signed in: a year after logging in; a week for a link the owner made.
const SESSION_LIFE = { login: 365 * 864e5, owner: 7 * 864e5 };
async function newSession(env, code, kind) {
  const key = newKey();
  await env.DB.prepare('INSERT INTO sessions (key_hash, code, created, kind) VALUES (?, ?, ?, ?)').bind(await hash(key), code, Date.now(), kind === 'owner' ? 'owner' : 'login').run();
  return key;
}
// Who a dashboard key belongs to: a signed-in device, or the key made when they joined.
async function whoIs(env, key) {
  if (!validKey(key)) throw httpError(403, 'That dashboard link is not right.');
  const h = await hash(key);
  const s = await db(env).prepare('SELECT code, created, kind FROM sessions WHERE key_hash = ?').bind(h).first();
  if (s && Date.now() - s.created > (SESSION_LIFE[s.kind] || SESSION_LIFE.login)) {
    await env.DB.prepare('DELETE FROM sessions WHERE key_hash = ?').bind(h).run();
    throw httpError(403, 'That link has expired. Please log in again.');
  }
  const a = await env.DB.prepare('SELECT code, name, email, created, bank, bank_updated FROM affiliates WHERE ' + (s ? 'code = ?' : 'key_hash = ?')).bind(s ? s.code : h).first();
  if (!a) throw httpError(403, 'That dashboard link is not right.');
  return a;
}

function newCode() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint8Array(6));
  return [...r].map(b => abc[b % abc.length]).join('');
}

export async function join(env, body) {
  const name = clean(body.name, 60), email = clean(body.email, 120).toLowerCase();
  if (!name) throw httpError(400, 'Add your name.');
  if (!validEmail(email)) throw httpError(400, 'Add an email we can reach you on.');
  if (!goodPassword(body.password)) throw httpError(400, 'Choose a password of at least 12 characters.');
  if (body.agree !== true) throw httpError(400, 'Please agree to the affiliate terms.');
  if (await db(env).prepare('SELECT 1 FROM affiliates WHERE email = ?').bind(email).first()) throw httpError(409, 'That email already has an account. Log in instead.');
  const key = newKey(), pw = await passHash(body.password);
  for (let i = 0; i < 6; i++) {
    const code = newCode();
    const r = await db(env).prepare('INSERT OR IGNORE INTO affiliates (code, key_hash, name, email, created, pass_hash, pass_salt) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(code, await hash(key), name, email, Date.now(), pw.hash, pw.salt).run();
    if (r.meta.changes) return { code, key };
  }
  throw httpError(500, 'Please try again.');
}

export async function exists(env, code) {
  if (!validCode(code) || !env.DB) return false;
  return !!(await env.DB.prepare('SELECT 1 FROM affiliates WHERE code = ?').bind(code).first());
}

// Counts a visit to an affiliate link: just a number per day, nothing about the visitor.
export async function visit(env, code) {
  if (!(await exists(env, code))) return;
  await env.DB.prepare('INSERT INTO visits (code, day, n) VALUES (?, ?, 1) ON CONFLICT (code, day) DO UPDATE SET n = n + 1').bind(code, day(Date.now())).run();
}

// Once per payment, whichever arrives first: Stripe's webhook, or the buyer coming back to the site.
export async function recordSale(env, { sessionId, code, amount, currency }) {
  if (!env.DB || !validCode(code) || !(amount > 0) || !sessionId) return false;
  if (!(await exists(env, code))) return false;
  const r = await env.DB.prepare('INSERT OR IGNORE INTO sales (session_id, code, amount, currency, share, created) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(sessionId, code, Math.round(amount), (currency || 'gbp').toLowerCase(), Math.round(amount * share(env)), Date.now()).run();
  return !!r.meta.changes;
}

async function totals(env, code) {
  const s = await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS revenue, COALESCE(SUM(share), 0) AS earned FROM sales WHERE code = ?').bind(code).first();
  const p = await env.DB.prepare('SELECT COALESCE(SUM(amount), 0) AS paid FROM payouts WHERE code = ?').bind(code).first();
  const since = day(Date.now() - 29 * 864e5);
  const v = await env.DB.prepare('SELECT COALESCE(SUM(n), 0) AS n FROM visits WHERE code = ? AND day >= ?').bind(code, since).first();
  return { sales: s.n, revenue: s.revenue, earned: s.earned, paid: p.paid, owed: s.earned - p.paid, visits30: v.n };
}

// Logging in: email and password. Five wrong tries lock the account for 15 minutes.
export async function login(env, body) {
  const email = clean(body.email, 120).toLowerCase();
  const a = await db(env).prepare('SELECT code, pass_hash, pass_salt, fails, locked_until FROM affiliates WHERE email = ?').bind(email).first();
  const wrong = httpError(403, 'That email and password do not match.');
  if (!a || !a.pass_hash || typeof body.password !== 'string') { await passHash('x'.repeat(10)); throw wrong; }
  if (a.locked_until > Date.now()) throw httpError(429, 'Too many tries. Please wait 15 minutes.');
  const pw = await passHash(body.password, a.pass_salt);
  if (!sameText(pw.hash, a.pass_hash)) {
    const fails = a.fails + 1;
    await env.DB.prepare('UPDATE affiliates SET fails = ?, locked_until = ? WHERE code = ?').bind(fails >= 5 ? 0 : fails, fails >= 5 ? Date.now() + 15 * 6e4 : 0, a.code).run();
    throw wrong;
  }
  await env.DB.prepare('UPDATE affiliates SET fails = 0, locked_until = 0 WHERE code = ?').bind(a.code).run();
  return { key: await newSession(env, a.code) };
}
// A new password, set from inside their dashboard (also how a forgotten one is replaced: you send them a log-in link).
export async function setPassword(env, body) {
  const a = await whoIs(env, body.key);
  if (!goodPassword(body.password)) throw httpError(400, 'Choose a password of at least 12 characters.');
  const pw = await passHash(body.password);
  await env.DB.prepare('UPDATE affiliates SET pass_hash = ?, pass_salt = ?, fails = 0, locked_until = 0 WHERE code = ?').bind(pw.hash, pw.salt, a.code).run();
  // Every other signed-in device (and any log-in link) is signed out.
  await env.DB.prepare('DELETE FROM sessions WHERE code = ? AND key_hash != ?').bind(a.code, await hash(body.key)).run();
  return { ok: true };
}
// The owner opening an affiliate's dashboard, or making a log-in link to send them: a fresh session for that affiliate.
export async function ownerOpen(env, code) {
  if (!(await exists(env, String(code || '')))) throw httpError(404, 'No such affiliate.');
  return { key: await newSession(env, code, 'owner') };
}
export async function logout(env, key) {
  if (validKey(key) && env.DB) await env.DB.prepare('DELETE FROM sessions WHERE key_hash = ?').bind(await hash(key)).run();
}
// Payout details: a UK bank account. Shown back to the affiliate only in part.
export async function setBank(env, body) {
  const a = await whoIs(env, body.key);
  const name = clean(body.holder, 60), sort = String(body.sort || '').replace(/\D/g, ''), account = String(body.account || '').replace(/\D/g, '');
  if (!name) throw httpError(400, 'Add the name on the account.');
  if (!/^\d{6}$/.test(sort)) throw httpError(400, 'A sort code has 6 digits.');
  if (!/^\d{8}$/.test(account)) throw httpError(400, 'An account number has 8 digits.');
  await env.DB.prepare('UPDATE affiliates SET bank = ?, bank_updated = ? WHERE code = ?').bind(await lockBank(env, { name, sort, account }), Date.now(), a.code).run();
  return { ok: true };
}
const masked = b => b ? { holder: b.name, sort: '\u2022\u2022-\u2022\u2022-' + b.sort.slice(4), account: '\u2022\u2022\u2022\u2022' + b.account.slice(4) } : null;

// The affiliate's own dashboard, opened with their private key.
export async function dashboard(env, key) {
  const a = await whoIs(env, key);
  let bank = null;
  try { bank = masked(await openBank(env, a.bank)); } catch (e) { bank = null; }
  const recent = await env.DB.prepare('SELECT created, amount, share, currency FROM sales WHERE code = ? ORDER BY created DESC LIMIT 50').bind(a.code).all();
  const payouts = await env.DB.prepare('SELECT created, amount, note FROM payouts WHERE code = ? ORDER BY created DESC LIMIT 50').bind(a.code).all();
  return { code: a.code, name: a.name, email: a.email, share: share(env), ...(await totals(env, a.code)), recent: recent.results, payouts: payouts.results,
    bank, bankUpdated: a.bank_updated || null, bankReady: !!env.BANK_KEY };
}

// The owner's view: every affiliate and exactly what they are owed, plus messages.
export async function overview(env) {
  const list = await db(env).prepare('SELECT code, name, email, created, bank IS NOT NULL AS hasBank, bank_updated AS bankUpdated FROM affiliates ORDER BY created DESC LIMIT 500').all();
  const affiliates = [];
  for (const a of list.results) affiliates.push({ ...a, hasBank: !!a.hasBank, ...(await totals(env, a.code)) });
  const messages = await env.DB.prepare('SELECT id, kind, name, email, body, created FROM messages ORDER BY created DESC LIMIT 200').all();
  return { share: share(env), affiliates, messages: messages.results };
}

// The owner's payments report: everyone owed money, with where to pay it. A CSV file for a spreadsheet or a bank's bulk payments.
export async function report(env) {
  const list = await db(env).prepare('SELECT code, name, email, bank, bank_updated FROM affiliates ORDER BY name').all();
  // Spreadsheet-safe: a cell that starts like a formula is shown as text, never run.
  const cell = v => { const t = String(v == null ? '' : v); return /[",\r\n]/.test(t) || /^[=+\-@\t\r]/.test(t) ? '"' + t.replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""') + '"' : t; };
  const rows = [['Affiliate', 'Email', 'Link code', 'Account name', 'Sort code', 'Account number', 'Amount owed (GBP)', 'Reference', 'Bank details last changed']];
  for (const a of list.results) {
    const t = await totals(env, a.code);
    if (t.owed <= 0) continue;
    let b = null;
    try { b = await openBank(env, a.bank); } catch (e) { b = null; }
    rows.push([a.name, a.email, a.code, b ? b.name : 'NOT GIVEN YET', b ? b.sort.replace(/(\d\d)(\d\d)(\d\d)/, '$1-$2-$3') : '', b ? b.account : '', (t.owed / 100).toFixed(2), 'Always Yours ' + a.code, a.bank_updated ? new Date(a.bank_updated).toISOString().slice(0, 10) : '']);
  }
  return rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export async function markPaid(env, { code, amount, note }) {
  if (!(await exists(env, code))) throw httpError(404, 'No such affiliate.');
  const pence = Math.round(+amount);
  if (!(pence > 0) || pence > 10000000) throw httpError(400, 'Enter the amount paid.');
  await env.DB.prepare('INSERT INTO payouts (code, amount, note, created) VALUES (?, ?, ?, ?)').bind(code, pence, clean(note, 200) || null, Date.now()).run();
  return totals(env, code);
}

export async function deleteMessage(env, id) {
  await db(env).prepare('DELETE FROM messages WHERE id = ?').bind(+id || 0).run();
}

export async function saveMessage(env, body) {
  if (body.website) return; // a field only robots fill in
  const text = clean(body.body, 2000);
  if (text.length < 2) throw httpError(400, 'Write a message first.');
  const email = clean(body.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw httpError(400, 'That email does not look right.');
  await db(env).prepare('INSERT INTO messages (kind, name, email, body, created) VALUES (?, ?, ?, ?, ?)')
    .bind(body.kind === 'idea' ? 'idea' : 'contact', clean(body.name, 60) || null, email || null, text, Date.now()).run();
}

// Stripe's webhook: proves the message came from Stripe (STRIPE_WEBHOOK_SECRET), then returns the event.
export async function stripeEvent(env, request) {
  if (!env.STRIPE_WEBHOOK_SECRET) throw httpError(503, 'Webhook not set up.');
  const raw = await request.text();
  const parts = (request.headers.get('stripe-signature') || '').split(',').map(p => p.split('='));
  const t = (parts.find(p => p[0] === 't') || [])[1], sigs = parts.filter(p => p[0] === 'v1').map(p => p[1]);
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - +t) > 300) throw httpError(400, 'Bad signature.');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.STRIPE_WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(t + '.' + raw)));
  const want = [...mac].map(b => b.toString(16).padStart(2, '0')).join('');
  if (!sigs.some(s => sameText(s, want))) throw httpError(400, 'Bad signature.');
  return JSON.parse(raw);
}
