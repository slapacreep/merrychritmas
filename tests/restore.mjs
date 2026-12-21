// Getting a plan back by email, end to end on the real Worker: the link only comes for an email that has a plan, only
// works in the browser that asked, once, and puts the plan back on the phone. The reply never says whether a plan exists.
//   node tests/restore.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8797, BASE = 'http://127.0.0.1:' + PORT, DIR = '.wrangler/restoretest';
rmSync(ROOT + DIR, { recursive: true, force: true });
execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'always-yours', '--local', '--persist-to', DIR], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, CI: '1' } });
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', DIR,
  '--var', 'ALLOW_FREE:1', '--var', 'LINK_SECRET:restore-only-secret-0123456789abcdefghijklmnop', '--var', 'STRIPE_SECRET_KEY:'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} };
process.on('exit', stop);
const post = async (path, body) => { const r = await fetch(BASE + '/api' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => ({})) }; };

try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
  const pid = 'AbCdEfGhIjKlMnOpQrStUv';
  const claim = await post('/plan/claim', { session_id: 'test', pid, email: 'Grace@Example.com' });
  assert.equal(claim.status, 200, 'a plan is made with an email on its payment');
  const key = claim.body.plan.key;
  // The answer is the same for an email with a plan and one without; only a test server shows the link.
  const none = await post('/plan/signin', { email: 'nobody@example.com', bind: 'b'.repeat(22) });
  assert.equal(none.status, 200); assert.deepEqual(none.body, { ok: true }, 'no link, and nothing said about it');
  assert.equal((await post('/plan/signin', { email: 'nonsense', bind: 'b'.repeat(22) })).status, 400);

  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const problems = [], watch = p => p.on('pageerror', e => problems.push(e.message));
  const ctxA = await browser.newContext({ viewport: { width: 390, height: 760 } }), a = await ctxA.newPage(); watch(a);
  await a.goto(BASE + '/'); await a.evaluate(() => localStorage.clear()); await a.reload();
  // The restore button is on the pricing page for anyone without a plan.
  await a.evaluate(() => (document.getElementById('w-menu').click(), document.getElementById('ab-pricing').click()));
  await a.waitForSelector('#pl-restore', { state: 'attached', timeout: 8000 }); await a.click('.pr-d summary >> nth=0');
  await a.click('#pl-restore');
  await a.fill('#si-mail', 'grace@example.com'); await a.click('#si-send');
  await a.waitForFunction(() => (document.getElementById('si-note') || {}).getAttribute && document.getElementById('si-note').getAttribute('data-dev'), null, { timeout: 8000 });
  const link = await a.$eval('#si-note', e => e.getAttribute('data-dev'));
  assert.match(link, /\?signin=[0-9a-f]{64}$/, 'a link comes back for the email with a plan');
  // Another browser cannot use it, and that does not use it up.
  const ctxB = await browser.newContext({ viewport: { width: 390, height: 760 } }), b = await ctxB.newPage(); watch(b);
  await b.goto(link.replace(/^https?:\/\/[^/]+/, BASE)); await b.waitForSelector('#si-go');
  assert.ok(!(await b.evaluate(() => location.search)), 'the link is taken out of the address bar at once');
  await b.click('#si-go'); await b.waitForFunction(() => /same browser/.test(document.getElementById('si-note').textContent));
  assert.equal(await b.evaluate(() => localStorage.getItem('nl-plan')), null, 'nothing is given to the wrong browser');
  assert.equal(await b.$eval('#si-new', e => e.style.visibility), 'visible', 'it offers a new link');
  // The browser that asked gets the plan back: Continue first, so a mail app opening the link changes nothing.
  await a.goto(link.replace(/^https?:\/\/[^/]+/, BASE)); await a.waitForSelector('#si-go');
  assert.equal(await a.evaluate(() => localStorage.getItem('nl-plan')), null, 'opening the link alone does nothing');
  await a.click('#si-go');
  await a.waitForFunction(() => localStorage.getItem('nl-plan'), null, { timeout: 8000 });
  const got = JSON.parse(await a.evaluate(() => localStorage.getItem('nl-plan')));
  assert.equal(got.id, pid); assert.equal(got.key, key, 'the same plan, with its key');
  await a.waitForFunction(() => !document.getElementById('si'), null, { timeout: 8000 });
  // Used once only.
  const again = await post('/plan/signin/use', { token: link.split('=')[1], bind: 'b'.repeat(22) });
  assert.equal(again.status, 400);
  assert.deepEqual(problems, [], 'no page errors: ' + problems.join(' | '));
  await browser.close();
  console.log('restore ok');
} finally { stop(); }
