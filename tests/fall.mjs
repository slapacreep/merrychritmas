// How the stars come (together, or one by one), chosen by the maker and kept for the person who opens it; and a Casual keepsake opens as Casual.
//   node tests/fall.mjs
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8803, BASE = 'http://127.0.0.1:' + PORT, DIR = '.wrangler/falltest';
rmSync(ROOT + DIR, { recursive: true, force: true });
execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'always-yours', '--local', '--persist-to', DIR], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, CI: '1' } });
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', DIR, '--var', 'ALLOW_FREE:1', '--var', 'LINK_SECRET:sub-only-secret-0123456789abcdefghijklmnop', '--var', 'STRIPE_SECRET_KEY:'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} }; process.on('exit', stop);
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
  const problems = [], b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const room = async (look, occ) => { const c = await b.newContext({ viewport: { width: 396, height: 780 }, hasTouch: true, isMobile: true, locale: 'en-GB' }); await c.addInitScript(l => { window.NL_STUDIO = 1; try { localStorage.setItem('nl-font', l); } catch (e) {} }, look); const m = await c.newPage(); m.on('pageerror', e => problems.push(e.message));
    await m.goto(BASE + '/'); await m.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); await m.waitForTimeout(1500);
    await m.click('[data-type="card"]'); await m.click('#w-next'); await m.evaluate(o => document.querySelector(`[data-occ="${o}"]`).click(), occ); await m.waitForTimeout(400); await m.click('#w-alt'); await m.waitForSelector('#qc-pager', { state: 'visible', timeout: 25000 }); await m.waitForTimeout(3500); await m.evaluate(() => document.querySelector('[data-qpage="2"]').click()); await m.waitForTimeout(900); return m; };
  const press = async (p, s) => { await p.evaluate(s => document.querySelector(s).click(), s); await p.waitForTimeout(700); }, seen = p => p.evaluate(() => window.__gf().out.split('').filter(x => x === '1').length), touch = p => p.evaluate(() => { const g = window.__gf(), l = window.__studio.lights(), i = l.findIndex((o, n) => o.state === 0 && g.out[n] === '1'); if (i >= 0) window.__studio.tap(l[i]); return i; });
  const m = await room('c', 'kwanzaa'); await press(m, '#qc-bar [data-qc="fx"]');
  assert.deepEqual(await m.$$eval('[data-qfo]', a => a.map(x => [x.textContent, x.getAttribute('aria-pressed')])), [['Fall one by one', 'true'], ['Fall together', 'false']], 'one by one to begin with');
  await press(m, '[data-qfo="t"]'); assert.equal(await m.getAttribute('[data-qfo="t"]', 'aria-pressed'), 'true'); assert.equal(await m.evaluate(() => JSON.parse(localStorage.getItem('nice-list-draft-7')).fo), 't', 'kept with the draft');
  await press(m, '[data-qfo=""]'); assert.equal(await m.getAttribute('[data-qfo=""]', 'aria-pressed'), 'true');
  await m.waitForTimeout(9000); assert.ok(await seen(m) > 3, 'all are there to be written while it is made');
  await press(m, '#qc-pop [data-qc="ok"]'); await press(m, '#qc-bar [data-qc="buy"], [data-qc="buy"]'); await m.waitForTimeout(800);
  await m.fill('#qc-pop input[placeholder="Their name"]', 'Grace'); await m.fill('#qc-pop input[placeholder="Your name"]', 'James'); await m.waitForTimeout(300); await press(m, '#qc-pop [data-qc="ok"]'); await press(m, '[data-qc="buy"]'); await m.waitForTimeout(1000);
  const pay = async p => { if (!(await p.isVisible('#pay-row'))) { if (await p.isVisible('#buy-now')) await p.click('#buy-now'); await p.fill('#lt-in', 'For you'); await p.click('#buy-next'); } await p.click('#pay-plan'); await p.waitForSelector('#w-linkcard', { timeout: 20000 }); return p.getAttribute('#w-linkcard', 'href'); };
  const open = async link => { const c = await b.newContext({ viewport: { width: 390, height: 844 } }); await c.addInitScript(() => { window.NL_STUDIO = 1; }); const r = await c.newPage(); r.on('pageerror', e => problems.push('them: ' + e.message)); await r.goto(link); await r.waitForSelector('#seal.ready', { timeout: 25000 }); await r.click('#seal'); await r.waitForTimeout(3600); return r; };
  const r = await open(await pay(m));
  assert.equal(await seen(r), 1, 'one star, and only one'); await r.waitForTimeout(3500); assert.equal(await seen(r), 1, 'the next waits for it');
  assert.ok(await touch(r) >= 0); await r.waitForTimeout(900); assert.ok((await r.textContent('#bubble')).trim().length > 5, 'its words appear'); assert.equal(await seen(r), 1, 'and are seen before another comes');
  await r.waitForTimeout(3300); assert.equal(await seen(r), 2, 'then the next one falls'); for (let i = 0; i < 6; i++) { assert.ok(await touch(r) >= 0, 'star ' + (i + 2)); await r.waitForTimeout(3400); }
  await r.waitForFunction(() => window.__gf().cap, null, { timeout: 15000 }); await r.waitForFunction(() => !window.__gf().cap && !window.__gf().done, null, { timeout: 25000 }); await r.waitForTimeout(3500); assert.equal(await seen(r), 1, 'and it begins again with one');
  const k = await room('r', 'birthday'); await press(k, '#qc-bar [data-qc="plus"]'); await press(k, '[data-qc="buy"]'); await k.waitForTimeout(800); await k.fill('#qc-pop input[placeholder="Their name"]', 'Grace'); await k.fill('#qc-pop input[placeholder="Your name"]', 'James'); await k.waitForTimeout(300); await press(k, '#qc-pop [data-qc="ok"]'); await press(k, '[data-qc="buy"]'); await k.waitForTimeout(1000);
  const v = await open(await pay(k)); assert.ok(await v.evaluate(() => document.body.classList.contains('casual')), 'a Casual keepsake opens as Casual'); assert.equal(await v.evaluate(() => window.__studio.lights().length), 7);
  // star position: an arch of five to eleven, or a full circle of twenty-two, kept for the person who opens it
  const g = await room('c', 'birthday'); await press(g, '#qc-bar [data-qc="fx"]');
  assert.deepEqual(await g.$$eval('[data-qfo]', a => a.map(x => x.textContent)), ['Fall one by one', 'Fall together', 'Arch', 'Together', 'Full circle']); assert.match(await g.textContent('.fo-l'), /position/i);
  const cnt = () => g.evaluate(() => { const d = JSON.parse(localStorage.getItem('nice-list-draft-7')); return [d.fo, d.compN, new Set(d.comps.slice(0, d.compN).filter(Boolean)).size]; });
  await press(g, '[data-qfo="a"]'); assert.deepEqual(await cnt(), ['a', 7, 7]); for (const n of [5, 7, 9, 11]) { await press(g, `[data-qfon="${n}"]`); assert.deepEqual(await cnt(), ['a', n, n]); }
  await press(g, '[data-qfo="c"]'); assert.deepEqual(await cnt(), ['c', 22, 22], 'every star has words of its own'); await press(g, '[data-qfo=""]'); assert.deepEqual(await cnt(), ['', 6, 6], 'and the first six come back'); await press(g, '[data-qfo="c"]');
  await press(g, '#qc-pop [data-qc="ok"]'); await press(g, '[data-qc="buy"]'); await g.waitForTimeout(800); await g.fill('#qc-pop input[placeholder="Their name"]', 'Grace'); await g.fill('#qc-pop input[placeholder="Your name"]', 'James'); await g.waitForTimeout(300); await press(g, '#qc-pop [data-qc="ok"]'); await press(g, '[data-qc="buy"]'); await g.waitForTimeout(1000);
  const q = await open(await pay(g)); await q.waitForTimeout(8000); const ring = await q.evaluate(() => window.__studio.lights().map(l => [l.x, l.y])); assert.equal(ring.length, 22);
  const mx = ring.reduce((a, p) => a + p[0], 0) / 22, my = ring.reduce((a, p) => a + p[1], 0) / 22, rr = ring.map(p => Math.hypot(p[0] - mx, p[1] - my)); assert.ok(Math.max(...rr) - Math.min(...rr) < 1, 'a true circle'); assert.equal(await seen(q), 22, 'all of them there');
  // an invitation: one star at a time in its own place, and its words with their spaces
  const ic = await b.newContext({ viewport: { width: 396, height: 780 } }); await ic.addInitScript(() => { window.NL_STUDIO = 1; }); const i = await ic.newPage(); i.on('pageerror', e => problems.push('inv: ' + e.message)); await i.goto(BASE + '/'); await i.waitForTimeout(5000);
  await i.evaluate(() => { window.__studio.play({ occ: 'invite', inv: { kind: 'wedding', fo: 'o', fx: 'n', title: 'Amira and Sam', rem: ['Come as you are.', 'Dancing until late.', 'Bring a story.'], n: 3 }, from: 'Alex', theme: 'midnight' }, false); window.__studio.tapSeal(); }); await i.waitForTimeout(3500);
  assert.equal(await seen(i), 1); await touch(i); await i.waitForTimeout(1500); assert.ok(['Come as you are.', 'Dancing until late.', 'Bring a story.'].includes(await i.evaluate(() => document.querySelector('#inv-note').innerText.trim())), 'read as written: ' + await i.evaluate(() => document.querySelector('#inv-note').innerText));
  assert.equal(await i.evaluate(() => document.querySelector('#inv-note').className), 'inv-note on loop lit', 'and in their full size and light'); await i.waitForTimeout(3500); assert.equal(await seen(i), 2);
  assert.deepEqual(problems, []); console.log('fall ok');
} finally { stop(); }
process.exit(0);
