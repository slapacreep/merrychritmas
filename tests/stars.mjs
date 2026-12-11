// Stars to come, end to end: a birthday keepsake whose later stars arrive on their day, and whose greeting counts the years.
//   node tests/stars.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8795, BASE = 'http://127.0.0.1:' + PORT, DIR = '.wrangler/startest';
rmSync(ROOT + DIR, { recursive: true, force: true });
execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'always-yours', '--local', '--persist-to', DIR], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, CI: '1' } });
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', DIR, '--var', 'ALLOW_FREE:1', '--var', 'LINK_SECRET:sub-only-secret-0123456789abcdefghijklmnop', '--var', 'STRIPE_SECRET_KEY:'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} }; process.on('exit', stop);
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
  const problems = [];
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const m = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); m.on('pageerror', e => problems.push('maker: ' + e.message));
  await m.goto(BASE + '/'); await m.evaluate(() => localStorage.clear()); await m.reload();
  await m.click('[data-type="card"]'); await m.click('#w-next'); await m.click('[data-occ="birthday"]'); await m.click('#w-next'); await m.click('#w-next');
  await m.fill('#w-input', 'Grace'); const next = new Date(Date.now() + 40 * 86400000), nd = next.getFullYear() + '-' + String(next.getMonth() + 1).padStart(2, '0') + '-' + String(next.getDate()).padStart(2, '0');
  await m.fill('#yd-in', nd); await m.fill('#yn-in', '31');
  await m.click('#w-next'); await m.click('#w-next'); await m.waitForSelector('[data-rh]');
  assert.deepEqual(await m.$$eval('[data-rh]', x => x.map(i => i.textContent + (i.getAttribute('aria-pressed') === 'true' ? '*' : ''))), ['One a day', 'One a month', 'One each year', 'None*', 'Custom']);
  await m.fill('#c-0', 'First.'); await m.fill('#c-1', 'Second.'); await m.click('[data-rh="y"]'); await m.waitForTimeout(200);
  assert.equal(await m.$$eval('.c-when', x => x.length), 5, 'every star after the first shows the day it arrives');
  for (let i = 0; i < 8 && !(await m.$('#w-pay-note')); i++) { await m.click('#w-next'); await m.waitForTimeout(120); const inp = await m.$('#w-input'); if (inp && !(await inp.inputValue())) await inp.fill('James'); }
  assert.match(await m.textContent('#w-next'), /Subscribe/, 'stars to come are part of the plan, not the free keepsake');
  await m.click('#w-next'); await m.waitForSelector('#w-linkcard', { timeout: 20000 });
  assert.match(await m.textContent('#sky-line'), /^1 now, 5 to come\. Next: /, 'the sender sees what is in the sky and what is to come');
  const link = await m.getAttribute('#w-linkcard', 'href'), sid = link.split('#')[0].split('/').pop();
  const card = p => p.evaluate(() => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(location.hash.slice(1).split('.')[0].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))));
  const rc = await b.newContext({ viewport: { width: 390, height: 844 } }); const r = await rc.newPage(); r.on('pageerror', e => problems.push('them: ' + e.message));
  await r.goto(link); await r.waitForURL(u => u.pathname.startsWith('/k/')); await r.waitForSelector('#cover');
  const c = await card(r);
  assert.equal(c.sd[0], '', 'the first star is there from the start'); assert.equal(c.sd[1], nd, 'the next arrives on the birthday'); assert.equal(c.sd.length, 6);
  assert.equal(c.sd[2].slice(5), nd.slice(5), 'and one each year after'); assert.equal(+c.sd[2].slice(0, 4), +nd.slice(0, 4) + 1); assert.equal(c.yd, nd); assert.equal(c.yn, 31);
  assert.match(await r.textContent('#cv-new'), /More stars are on their way\./, 'the recipient is told only that more are coming');
  await r.waitForSelector('#seal.ready', { timeout: 20000 }); await r.click('#seal'); await r.waitForTimeout(1500);
  assert.match(await r.evaluate(() => document.body.innerText), /Happy Birthday/); assert.ok(!/31st/.test(await r.evaluate(() => document.body.innerText)), 'before the day, the plain greeting');
  // On the day, on the recipient's own clock: the next star has arrived, and the greeting counts the year by itself.
  const r2 = await rc.newPage(); r2.on('pageerror', e => problems.push('later: ' + e.message)); await r2.clock.install({ time: new Date(next.getTime() + 3600000) }); await r2.goto(r.url()); await r2.waitForSelector('#cover');
  await r2.waitForSelector('#seal.ready', { timeout: 20000 }); await r2.click('#seal'); await r2.clock.runFor(6000);
  assert.match(await r2.evaluate(() => document.body.innerText), /Happy 31st Birthday/);
  const r3 = await rc.newPage(); await r3.clock.install({ time: new Date(next.getTime() + 367 * 86400000) }); await r3.goto(r.url()); await r3.waitForSelector('#seal.ready', { timeout: 20000 }); await r3.click('#seal'); await r3.clock.runFor(6000);
  assert.match(await r3.evaluate(() => document.body.innerText), /Happy 32nd Birthday/, 'and again the year after');
  // Being told: only a real push address for a link that exists is kept, and only dates go with it.
  const post = async (path, body) => (await fetch(BASE + '/api' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).status;
  assert.equal(await post('/star/sub', { sid, endpoint: 'https://evil.example.com/x', times: [] }), 503, 'no notifications without the keys');
  assert.deepEqual(problems, []);
  console.log('Stars to come: all checks passed.');
  await b.close();
} finally { stop(); }
