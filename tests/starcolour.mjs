// A star's own colour: chosen by the maker for one star, it is carried in the link and the person who opens it gets it.
//   node tests/starcolour.mjs
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8797, BASE = 'http://127.0.0.1:' + PORT, DIR = '.wrangler/skcoltest';
rmSync(ROOT + DIR, { recursive: true, force: true });
execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'always-yours', '--local', '--persist-to', DIR], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, CI: '1' } });
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', DIR, '--var', 'ALLOW_FREE:1', '--var', 'LINK_SECRET:sub-only-secret-0123456789abcdefghijklmnop', '--var', 'STRIPE_SECRET_KEY:'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} }; process.on('exit', stop);
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
  const problems = [];
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const mc = await b.newContext({ viewport: { width: 396, height: 780 }, hasTouch: true, isMobile: true }); await mc.addInitScript(() => { try { localStorage.setItem('nl-font', 'c'); } catch (e) {} Math.random = () => 0.5; }); const m = await mc.newPage(); m.on('pageerror', e => problems.push('maker: ' + e.message));
  await m.goto(BASE + '/'); await m.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); await m.waitForTimeout(1500);
  await m.click('[data-type="card"]'); await m.click('#w-next'); await m.click('[data-occ="birthday"]'); await m.waitForTimeout(400); await m.click('#w-alt');
  await m.waitForSelector('#qc-pager', { state: 'visible', timeout: 25000 }); await m.waitForTimeout(3800);
  await m.touchscreen.tap(198, 374); await m.waitForTimeout(4500);
  // a star is touched, and given a colour of its own
  await m.evaluate(() => document.querySelector('#qc-bar [data-qc="fx"]').click()); await m.waitForTimeout(600); const all = await m.$$eval('[data-qcol="all"]', x => x.slice(1).map(e => e.dataset.v)); await m.evaluate(() => document.querySelector('[data-qcol="all"][data-v="red"]').click()); await m.evaluate(() => document.querySelector('#qc-pop [data-qc="ok"]').click()); await m.waitForTimeout(600);
  let got = false; for (const [x, y] of [[250, 215], [100, 245], [283, 275], [205, 305], [265, 365]]) { await m.touchscreen.tap(x, y); await m.waitForTimeout(1200); if (await m.$('[data-qcol="one"]')) { got = true; break; } }
  assert.ok(got, 'a star opens its own settings, with the colours');
  const one = '[data-qcol="one"]';
  assert.deepEqual(await m.$$eval('#qc-pop .col-bar', x => x.map(e => e.getAttribute('aria-label'))), ['Colour'], 'a touched star has its own colour and nothing else');
  assert.deepEqual(await m.$$eval(one, x => x.slice(1).map(e => e.dataset.v)), all, 'both are the palette of the style in use');
  assert.equal(await m.getAttribute(one + '[data-v=""]', 'aria-pressed'), 'true', 'the card\u2019s own colours to begin with');
  await m.evaluate(() => document.querySelector('[data-qcol="one"][data-v="blue"]').click()); await m.waitForTimeout(600);
  assert.equal(await m.getAttribute(one + '[data-v="blue"]', 'aria-pressed'), 'true');
  const sk = await m.evaluate(() => JSON.parse(localStorage.getItem('nice-list-draft-7')).sk); assert.equal(sk.filter(Boolean).join(''), 'blue', 'kept with the draft');
  // (all of them together, so the chosen one is in the sky as soon as it opens)
  await m.evaluate(() => document.querySelector('#qc-bar [data-qc="fx"]').click()); await m.waitForTimeout(600); await m.evaluate(() => document.querySelector('[data-qfo="t"]').click()); await m.waitForTimeout(600); await m.evaluate(() => document.querySelector('#qc-pop [data-qc="ok"]').click()); await m.waitForTimeout(600);
  await m.evaluate(() => document.querySelector('[data-qc="buy"]').click()); await m.waitForTimeout(1500);
  await m.fill('#qc-pop input[placeholder="Their name"]', 'Grace'); await m.fill('#qc-pop input[placeholder="Your name"]', 'James'); await m.waitForTimeout(300); await m.evaluate(() => document.querySelector('#qc-pop [data-qc="ok"]').click()); await m.waitForTimeout(800);
  await m.evaluate(() => document.querySelector('[data-qc="buy"]').click()); await m.waitForTimeout(1500);
  if (!(await m.isVisible('#pay-row'))) { if (await m.isVisible('#buy-now')) await m.click('#buy-now'); await m.fill('#lt-in', 'For you'); await m.click('#buy-next'); } await m.click('#pay-plan'); await m.waitForSelector('#w-linkcard', { timeout: 20000 });
  const link = await m.getAttribute('#w-linkcard', 'href');
  const card = p => p.evaluate(() => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(location.hash.slice(1).split('.')[0].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))));
  const r = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); r.on('pageerror', e => problems.push('them: ' + e.message));
  await r.goto(link); await r.waitForURL(u => u.pathname.startsWith('/k/')); await r.waitForSelector('#cover');
  const c = await card(r);
  assert.equal(c.sk.filter(Boolean).join(''), 'blue', 'the colour goes with its star in the link'); assert.equal(c.sk.indexOf('blue'), sk.indexOf('blue'));
  await r.waitForSelector('#seal.ready', { timeout: 20000 }); await r.click('#seal'); await r.waitForTimeout(6000);
  // a blue star is in the sky of the person who opened it (the card's own colours have no such blue at its heart)
  const blue = await r.evaluate(() => { const cv = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0], x = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < x.length; i += 4) if (x[i + 2] > 200 && x[i] < 130 && x[i + 1] > 90 && x[i + 1] < 190) n++; return n; });
  assert.ok(blue > 20, 'the star is the colour the maker chose: ' + blue);
  if (process.env.SHOT) await r.screenshot({ path: process.env.SHOT });
  assert.deepEqual(problems, []);
  console.log('starcolour ok', blue);
} finally { stop(); }
process.exit(0);
