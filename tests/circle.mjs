// My circle: a private group who see what each other has completed. Two phones against Cloudflare's own simulator on
// port 8798: one starts a circle, the other joins by its link; what is completed on one appears on the other; and
// nothing readable (names, words, the circle's secret) is ever sent to the server.
//   node tests/circle.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8798, BASE = 'http://127.0.0.1:' + PORT;
rmSync(ROOT + '.wrangler/circle', { recursive: true, force: true });
execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'always-yours', '--local', '--persist-to', '.wrangler/circle'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, CI: '1' } });
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', '.wrangler/circle', '--var', 'ALLOW_FREE:1', '--var', 'LINK_SECRET:circles-only-secret-0123456789abcdefghijkl', '--var', 'STRIPE_SECRET_KEY:'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} };
process.on('exit', stop);
for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const errors = [], sent = [];
async function phone(url) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('nl-eg', 'off'); if (!localStorage.getItem('nl-dash')) localStorage.setItem('nl-dash', JSON.stringify(['circle', 'books', 'deadlines', 'period', 'gym'])); } catch (e) {} });
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(String(e)));
  p.on('request', q => { if (q.url().includes('/api/circle/')) sent.push(q.url().split('/api/')[1] + ' ' + (q.postData() || '')); });
  await p.goto(url || BASE + '/'); await p.waitForSelector('#w-tracker', { state: 'attached' });
  return p;
}
const openCard = async (p, k) => { await p.evaluate(() => document.getElementById('w-tracker').click()); await p.waitForSelector('[data-trk="' + k + '"]'); await p.click('[data-trk="' + k + '"]'); await p.waitForSelector('.tk-ico'); };
const posts = () => sent.filter(s => s.startsWith('circle/post')).length;
try {
  // Starting a circle: a name, and it gives a link to pass on. What can be shared is a short, safe list.
  const A = await phone(); await openCard(A, 'circle');
  assert.match(await A.textContent('.sec-note'), /Only the people you invite can read it\. We cannot\./);
  await A.click('[data-ci="new"]'); assert.equal(await A.evaluate(() => localStorage.getItem('nl-circle')), null, 'a name is needed');
  await A.fill('#ci-n', 'Amira'); await A.press('#ci-n', 'Enter'); await A.waitForSelector('#ci-link');
  const link = await A.inputValue('#ci-link'), S = link.split('#circle=')[1]; assert.match(link, /\/#circle=[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(await A.$$eval('[data-ci="sh"]', a => a.map(b => b.textContent.trim())), ['Reading', 'Gym', 'Deadlines', 'My routine', 'My goals', 'For sale'], 'period, medicine, secrets and budget can never be shared');
  assert.deepEqual(await A.$$eval('[data-ci="sh"]', a => a.map(b => b.getAttribute('aria-pressed'))), ['false', 'false', 'false', 'false', 'false', 'false'], 'nothing is shared until it is switched on');
  // Joining by the link: it asks for a name, and the secret is taken out of the address bar.
  const B = await phone(link); await B.waitForSelector('[data-ci="join"]', { timeout: 20000 }); assert.equal(await B.evaluate(() => location.hash), '');
  await B.fill('#ci-n', 'Sam'); await B.click('[data-ci="join"]'); await B.waitForSelector('#ci-link'); assert.equal(await B.inputValue('#ci-link'), link, 'the same circle');
  // Not switched on: finishing a book tells nobody.
  await openCard(A, 'books'); await A.fill('#tk-t', 'Dune'); await A.click('[data-tkadd]'); await A.waitForTimeout(1500); assert.equal(posts(), 0);
  // Switched on: the circle sees it at once, with who and what.
  await openCard(A, 'circle'); await A.click('[data-ci="sh"][data-v="books"]'); assert.equal(await A.$eval('[data-ci="sh"][data-v="books"]', b => b.getAttribute('aria-pressed')), 'true');
  await openCard(A, 'books'); if (await A.$('.tk-addw[hidden]')) await A.click('[data-tkopen]'); await A.fill('#tk-t', 'Middlemarch'); await A.fill('#tk-x', 'George Eliot'); await A.fill('#tk-q', '5'); await A.click('[data-tkadd]');
  await B.waitForFunction(() => /Middlemarch/.test((document.querySelector('.ci-feed') || {}).textContent || ''), null, { timeout: 30000 });
  assert.match(await B.textContent('.ci-feed'), /Amira finished a bookMiddlemarch · George Eliot · ★★★★★/);
  // A deadline met, and a word typed in the circle itself.
  await openCard(A, 'circle'); await A.click('[data-ci="sh"][data-v="deadlines"]'); await openCard(A, 'deadlines'); await A.fill('#tk-t', 'Tax return'); await A.fill('#tk-d', '2031-01-31'); await A.click('[data-tkadd]'); await A.waitForSelector('#lf-lib [data-lib="tick"]'); await A.click('#lf-lib [data-lib="tick"]');
  await B.waitForFunction(() => /Tax return/.test((document.querySelector('.ci-feed') || {}).textContent || ''), null, { timeout: 30000 }); assert.match(await B.textContent('.ci-feed li'), /Amira met a deadlineTax return/, 'the newest first');
  await B.fill('#ci-t', 'Well done!'); await B.click('[data-ci="say"]'); await openCard(A, 'circle');
  await A.waitForFunction(() => /Well done!/.test((document.querySelector('.ci-feed') || {}).textContent || ''), null, { timeout: 30000 }); assert.match(await A.textContent('.ci-feed li'), /SamWell done!/);
  // Away from the circle's page, its card on the dashboard counts what is new from the others.
  await openCard(B, 'books'); await A.fill('#ci-t', 'Thank you'); await A.click('[data-ci="say"]'); await B.waitForTimeout(800);
  await B.evaluate(() => document.getElementById('w-tracker').click()); await B.waitForFunction(() => { const b = document.querySelector('[data-trk="circle"] .tk-badge'); return b && b.textContent === '1'; }, null, { timeout: 90000 });
  // Nothing readable ever left either phone: not the names, not the words, not the circle's secret.
  assert.ok(posts() === 4, 'four updates were sent (' + posts() + ')');
  assert.ok(sent.every(b => !/Amira|Sam|Middlemarch|Eliot|Tax return|Well done|Thank you/.test(b)), 'every update is locked before it is sent');
  assert.ok(sent.every(b => !b.includes(S)), 'the secret in the link is never sent');
  // The server: only a well-formed token is taken; another circle sees nothing; what it keeps is locked text.
  const call = async (path, body) => { const r = await fetch(BASE + '/api/circle/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return [r.status, await r.json().catch(() => ({}))]; };
  assert.equal((await call('feed', { token: 'nope' }))[0], 400); assert.equal((await call('post', { token: 'A'.repeat(43), data: 'short' }))[0], 400); assert.equal((await call('post', { token: 'A'.repeat(43), data: '<script>'.repeat(6) }))[0], 400);
  assert.deepEqual((await call('feed', { token: 'A'.repeat(43) }))[1], { posts: [] }, 'a different token reads a different, empty circle');
  const token = sent[0].split(' ').slice(1).join(' '); const mine = (await call('feed', { token: JSON.parse(token).token }))[1].posts; assert.equal(mine.length, 4); assert.ok(mine.every(p => /^[A-Za-z0-9_-]+$/.test(p.data) && !/Amira|Middlemarch/.test(p.data)));
  assert.deepEqual((await call('feed', { token: JSON.parse(token).token, since: mine[3].id }))[1], { posts: [] }, 'only what is new is sent again');
  // Leaving asks first, then forgets the circle on this phone.
  await openCard(B, 'circle'); await B.click('[data-ci="leave"]'); await B.click('[data-ci="leaveno"]'); assert.ok(await B.evaluate(() => localStorage.getItem('nl-circle')));
  await B.click('[data-ci="leave"]'); await B.click('[data-ci="leaveyes"]'); assert.equal(await B.evaluate(() => localStorage.getItem('nl-circle')), null); assert.equal(await B.$$eval('[data-ci="new"]', a => a.length), 1);
  assert.deepEqual(errors, [], 'no page errors');
  console.log('circle ok');
} finally { await browser.close(); stop(); }
