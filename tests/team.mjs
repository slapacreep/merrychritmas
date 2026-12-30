// Workplaces: seats, joining, who may do what, what the server can read (nothing), and the page itself on two phones.
//   node tests/team.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import * as team from '../src/team.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8841, BASE = 'http://127.0.0.1:' + PORT, DIR = '.wrangler/team';
rmSync(ROOT + DIR, { recursive: true, force: true });
execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'always-yours', '--local', '--persist-to', DIR], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, CI: '1' } });
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', DIR, '--var', 'ALLOW_FREE:1', '--var', 'LINK_SECRET:teams-only-secret-0123456789abcdefghijklmno', '--var', 'STRIPE_SECRET_KEY:'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} }; process.on('exit', stop);
for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
const call = async (p, b) => { const r = await fetch(BASE + '/api/team/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); return { s: r.status, ...(await r.json()) }; };
const rid = () => Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url'), blob = 'A'.repeat(40), it = (kind, id = rid()) => ({ id, kind, data: blob });

// ---- The server, asked directly ----
const tid = rid(); assert.equal((await call('checkout', { tid, seats: 1 })).s, 400, 'at least two seats'); assert.equal((await call('checkout', { tid, seats: 501 })).s, 400);
assert.equal((await call('checkout', { tid, seats: 3 })).free, true);
const A = await call('claim', { session_id: 'x', tid, seats: 3 }); assert.equal(A.key.length, 40);
assert.equal((await call('claim', { session_id: 'x', tid, seats: 3 })).key, A.key, 'claiming twice gives the same person'); const a = { tid, mid: A.mid, key: A.key };
assert.equal((await call('sync', { ...a, key: 'B'.repeat(40) })).s, 403, 'a wrong key opens nothing');
assert.equal((await call('checkout', { tid, seats: 2 })).s, 403, 'only an administrator can pay for a workplace that is already there'); assert.equal((await call('checkout', { ...a, seats: 2 })).s, 409, 'and not while it runs');
assert.equal((await call('join', { tid, code: rid(), name: blob })).s, 403, 'no link yet');
const { code } = await call('invite', a), old = code; const m1 = await call('join', { tid, code, name: blob }); assert.equal(m1.s, 200); const b = { tid, mid: m1.mid, key: m1.key };
const both = await Promise.all([0, 1, 2, 3].map(() => call('join', { tid, code, name: blob }))); assert.equal(both.filter(r => r.s === 200).length, 1, 'four people at once can take only the one seat left'); assert.equal(both.filter(r => r.s === 409).length, 3);
const c0 = both.find(r => r.s === 200), c = { tid, mid: c0.mid, key: c0.key };
for (const p of ['invite', 'brand', 'seats', 'cancel', 'portal']) assert.equal((await call(p, { ...b, data: blob, seats: 9 })).s, 403, 'a member cannot ' + p);
for (const k of ['shift', 'task', 'news']) assert.equal((await call('put', { ...b, items: [it(k)] })).s, 403, 'a member cannot write a ' + k);
assert.equal((await call('member', { ...b, who: c.mid, act: 'remove' })).s, 403); assert.equal((await call('member', { ...b, who: b.mid, act: 'admin' })).s, 403, 'nobody makes themselves an administrator');
assert.equal((await call('put', { ...b, items: [it('offr', rid() + '-r')] })).s, 403, 'nobody agrees their own time off');
const sh = it('shift'), off = it('off'); assert.equal((await call('put', { ...a, items: [sh, it('news')] })).s, 200); assert.equal((await call('put', { ...b, items: [off] })).s, 200);
assert.equal((await call('put', { ...c, items: [off] })).s, 403, 'one person cannot change another\u2019s request'); assert.equal((await call('del', { ...c, id: off.id })).gone, 0); assert.equal((await call('del', { ...b, id: sh.id })).gone, 0, 'a member cannot take a shift off the schedule');
assert.equal((await call('put', { ...a, items: [{ id: rid(), kind: 'shift', data: '{"plain":"words that were not locked"}' }] })).s, 400, 'readable text is refused'); assert.equal((await call('put', { ...a, items: Array.from({ length: 51 }, () => it('shift')) })).s, 400);
await call('put', { ...a, items: [it('offr', off.id + '-r')] });
const kinds = async w => (await call('sync', w)).items.map(i => i.kind).sort().join(); assert.equal(await kinds(b), 'news,off,offr,shift'); assert.equal(await kinds(c), 'news,shift', 'another member never sees the time off'); assert.equal(await kinds(a), 'news,off,offr,shift');
assert.equal((await call('sync', b)).members.find(m => m.mid === a.mid).seen, undefined, 'members do not see when others last opened it');
await call('invite', { ...a, off: true }); assert.equal((await call('seats', { ...a, seats: 4 })).seats, 4); assert.equal((await call('join', { tid, code: old, name: blob })).s, 403, 'a link that was turned off lets nobody in'); assert.equal((await call('seats', { ...a, seats: 2 })).s, 409, 'never fewer seats than people');
assert.equal((await call('member', { ...a, who: a.mid, act: 'remove' })).s, 409, 'the last administrator cannot leave'); await call('member', { ...a, who: b.mid, act: 'admin' }); assert.equal((await call('member', { ...b, who: a.mid, act: 'remove' })).s, 200);
assert.equal((await call('sync', a)).s, 403, 'a removed person is out at once'); const back = await call('claim', { session_id: 'x', tid, seats: 3 }); assert.equal((await call('sync', { tid, mid: back.mid, key: back.key })).s, 403, 'and an old payment does not let them back in');
assert.ok((await call('cancel', { ...b })).ends > Date.now()); assert.equal((await call('cancel', { ...b, how: 'keep' })).ends, 0); assert.equal((await call('sync', { ...b, tid: rid() })).s, 403);

// ---- Stripe, with its answers written here: what is asked of it, and what happens when it says no ----
{ const rows = {}, log = []; const env = { LINK_SECRET: 'x'.repeat(40), STRIPE_SECRET_KEY: 'sk_test_x', DB: { prepare: q => ({ bind: (...v) => ({ first: async () => /FROM team_members WHERE tid = \? AND mid = \?/.test(q) ? { role: 'a' } : /COUNT/.test(q) ? { n: 2 } : { ...rows.t }, run: async () => { log.push([q, v]); return { meta: { changes: 1 } }; }, all: async () => ({ results: [] }) }) }) } };
  const T = rid(), M = rid(), who = { tid: T, mid: M, key: await team.memberKey(env, T, M) }, now = Date.now(); rows.t = { tid: T, seats: 5, sub: 'sub_1', status: 'active', ends: 0, brand: '', ch: '', updated: now };
  const asked = [], S = async (m, p, body) => { asked.push([m, p, body]); return { status: 'active', customer: 'cus_1', items: { data: [{ id: 'si_1', quantity: 5, current_period_end: 2000000000 }] }, cancel_at_period_end: body && body.cancel_at_period_end === 'true', url: 'https://billing.stripe.com/x' }; };
  await team.seats(env, { ...who, seats: 8 }, now, S); assert.deepEqual(asked[1], ['POST', '/subscriptions/sub_1', { 'items[0][id]': 'si_1', 'items[0][quantity]': '8', proration_behavior: 'always_invoice', payment_behavior: 'error_if_incomplete' }]);
  log.length = 0; await assert.rejects(team.seats(env, { ...who, seats: 9 }, now, async (m) => { if (m === 'POST') throw Object.assign(new Error('declined'), { status: 402 }); return S(m); })); assert.equal(log.length, 0, 'a declined card adds no seat');
  assert.equal((await team.cancel(env, { ...who }, now, S)).ends, 2e12); assert.match((await team.portal(env, who, 'https://x/', S)).url, /stripe/);
  const sold = []; rows.t = null; env.DB.prepare = q => ({ bind: () => ({ first: async () => null }) }); await team.checkout(env, { tid: rid(), seats: 7 }, 'https://alwaysyours.io', async (p, f) => { sold.push(f); return { url: 'u', id: 'cs_1' }; });
  const f = sold[0]; assert.equal(f.line_items[0].quantity, '7'); assert.equal(f.line_items[0].price_data.unit_amount, 999); assert.deepEqual(f.line_items[0].price_data.recurring, { interval: 'month' }); assert.equal(f.metadata.seats, '7'); }

// ---- Two phones ----
const br = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] }), errs = [], sent = [];
const phone = async (url, w = 390) => { const x = await br.newContext({ viewport: { width: w, height: 844 } }); await x.addInitScript(() => { try { localStorage.setItem('nl-eg', 'off'); } catch (e) {} }); const p = await x.newPage(); p.on('pageerror', e => errs.push(String(e))); p.on('request', q => { if (q.url().includes('/api/')) sent.push(q.url() + ' ' + (q.postData() || '')); }); await p.goto(url || BASE + '/'); await p.waitForSelector('#w-tracker', { state: 'attached' }); return p; };
const shot = async (p, n) => { if (process.env.SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); } };
const wide = async (p, w) => { const o = await p.evaluate(() => [...document.querySelectorAll('#lf *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && !e.closest('.lf-scroll') && !e.classList.contains('sr') && (r.right > innerWidth + 1 || r.left < -1); }).map(e => e.outerHTML.slice(0, 90))); assert.deepEqual(o, [], w + ' stays on the screen'); };
const tab = async (p, t) => { await p.click('[data-l="tab"][data-v="' + t + '"]'); };
const P = await phone(); await P.evaluate(() => localStorage.setItem('nl-books', JSON.stringify([{ id: 'zz', t: 'MyPrivateBook' }]))); await P.evaluate(() => document.getElementById('w-tracker').click()); await P.click('[data-trk="work"]'); await P.waitForSelector('#wk-new');
await shot(P, 'start'); await P.click('[data-l="eg"]'); await P.waitForSelector('.tk-w'); for (const t of ['today', 'plan', 'tasks', 'news', 'off', 'people', 'set']) { await tab(P, t); await wide(P, 'example ' + t); await shot(P, 'eg-' + t); } assert.equal(await P.evaluate(() => localStorage.getItem('nl-l-work')), null, 'the example keeps nothing'); await P.click('[data-l="egx"]');
await P.fill('#wk-c', 'Zebra Foods'); await P.fill('#wk-n', 'Quentin'); await P.fill('#wk-q', '4'); assert.match(await P.textContent('#wk-t'), /39\.96/); await P.click('#wk-new .btn.primary'); await P.waitForSelector('[data-l="inv"]'); assert.match(await P.textContent('.wk-h'), /Zebra Foods/);
const lk = await P.evaluate(() => { const w = JSON.parse(localStorage.getItem('nl-l-work')); return location.origin + '/#team=' + w.tid + '.' + w.code + '.' + w.s; });
const Q = await phone(lk, 360); await Q.waitForSelector('#wk-join'); assert.equal(await Q.evaluate(() => location.hash), '', 'the secret leaves the address bar'); assert.match(await Q.textContent('#lf'), /never see anything else/); await shot(Q, 'join'); await Q.fill('#wk-n', 'Rosalind'); await Q.click('#wk-join .btn.primary'); await Q.waitForSelector('.tk-w'); assert.equal(await Q.$('[data-v="set"]'), null, 'a member has no settings');
await tab(P, 'set'); await P.setInputFiles('#wb-l', { name: 'l.png', mimeType: 'image/png', buffer: await P.screenshot({ clip: { x: 0, y: 160, width: 300, height: 120 } }) }); await P.waitForSelector('[data-l="nologo"]'); await P.waitForTimeout(600); await P.fill('#wb-b', '#12324a'); await P.fill('#wb-a', '#f0c36a'); await P.click('#wk-brand button:not([type])'); await P.waitForTimeout(700); await tab(P, 'plan');
await P.waitForTimeout(500); await P.reload(); await P.waitForSelector('#w-tracker', { state: 'attached' }); await P.evaluate(() => document.getElementById('w-tracker').click()); await P.waitForTimeout(700); assert.equal(await P.textContent('#brand-home'), 'Zebra Foods', 'their name, not ours, at the top'); assert.equal(await P.evaluate(() => document.body.style.getPropertyValue('--bg')), '#12324a', 'Lifekeeper wears the company\u2019s colours'); await shot(P, 'brand');
await P.click('[data-trk="work"]'); await P.waitForSelector('.tk-w'); await tab(P, 'plan'); await P.click('[data-l="add"]'); await P.selectOption('#ws-w', { label: 'Rosalind' }); const nextW = await P.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 7); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); });
await P.fill('#ws-d', nextW); await P.fill('#ws-a', '22:00'); await P.fill('#ws-b', '06:00'); await P.fill('#ws-k', '30'); await P.fill('#ws-r', '3'); await P.fill('#ws-x', 'Bakery night'); await P.click('#wk-shift .btn'); await P.waitForSelector('.wk-s'); await P.waitForTimeout(900);
assert.match(await P.textContent('.lf-plain'), /Rosalind\s*7\.5/, 'a night shift past midnight, less the break'); await shot(P, 'plan');
await P.click('[data-l="add"]'); await P.selectOption('#ws-w', { label: 'Rosalind' }); await P.fill('#ws-d', nextW); await P.fill('#ws-a', '08:00'); await P.fill('#ws-b', '12:00'); await P.click('#wk-shift .btn'); await P.waitForSelector('.wk-s .warn'); assert.match(await P.textContent('#lf'), /11 hours of rest/);
await tab(P, 'tasks'); await P.click('[data-l="add"]'); await P.fill('#wt-t', 'Order more flour'); await P.click('#wk-task .btn'); await P.waitForTimeout(700); await tab(P, 'news'); await P.click('[data-l="add"]'); await P.fill('#wn-t', 'Holiday <b>party</b>'); await P.fill('#wn-x', 'Friday at six'); await P.click('#wk-news .btn'); await P.waitForTimeout(700);
const open = async p => { await p.evaluate(() => document.getElementById('w-tracker').click()); await p.click('[data-trk="work"]'); await p.waitForTimeout(900); };
await open(Q); await tab(Q, 'today'); assert.match(await Q.textContent('#lf'), /08:00 – 12:00/); assert.match(await Q.textContent('#lf'), /Order more flour/); await shot(Q, 'member'); await wide(Q, 'member'); await Q.click('[data-l="tick"]'); await Q.waitForTimeout(500); await tab(Q, 'news'); assert.match(await Q.textContent('#lf'), /Holiday <b>party<\/b>/, 'written words stay words'); await Q.click('[data-l="tick"]');
const [dl] = await Promise.all([Q.waitForEvent('download'), (async () => { await tab(Q, 'plan'); await Q.click('[data-l="ics"]'); })()]); const ics = readFileSync(await dl.path(), 'utf8'); assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 4); assert.match(ics, /SUMMARY:Zebra Foods\\, Bakery night/);
await tab(Q, 'off'); await Q.click('[data-l="add"]'); await Q.fill('#wo-a', nextW); await Q.fill('#wo-x', 'SecretReason'); await Q.click('#wk-off .btn'); await Q.waitForTimeout(700); await open(P); await tab(P, 'today'); assert.match(await P.textContent('#lf'), /SecretReason/); await P.click('[data-l="yes"]'); await P.waitForTimeout(700); await tab(P, 'plan'); await P.click('[data-l="wk"][data-v="1"]'); assert.match(await P.textContent('#lf'), /off that day|11 hours|overlaps/);
await open(Q); await tab(Q, 'off'); assert.match(await Q.textContent('#lf'), /Agreed/); await tab(P, 'people'); await P.click('[data-l="gone"]:last-of-type'); await P.click('[data-l="goneY"]'); await P.waitForTimeout(700); await Q.evaluate(() => document.getElementById('w-tracker').click()); await Q.click('[data-trk="work"]'); await Q.waitForSelector('#wk-new'); assert.equal(await Q.evaluate(() => localStorage.getItem('nl-skin')), null, 'the company\u2019s look goes with it'); assert.match(await Q.textContent('#brand-home'), /Always Yours/);
await P.waitForTimeout(300); assert.deepEqual(errs, []);
// Nothing readable ever left either phone, and nothing readable is in the database.
const all = sent.join('\n'); for (const w of ['Zebra', 'Quentin', 'Rosalind', 'Bakery', 'flour', 'party', 'SecretReason', 'MyPrivateBook']) assert.ok(!all.includes(w), w + ' was sent in the open'); assert.ok(!all.includes(lk.split('.').pop()), 'the secret was sent');
const files = []; const walk = d => readdirSync(d, { withFileTypes: true }).forEach(f => f.isDirectory() ? walk(d + '/' + f.name) : files.push(d + '/' + f.name)); walk(ROOT + DIR); for (const f of files) { const t = readFileSync(f, 'latin1'); for (const w of ['Zebra', 'Rosalind', 'SecretReason']) assert.ok(!t.includes(w), w + ' is readable in the database'); }
await br.close(); stop(); console.log('team ok'); process.exit(0);
