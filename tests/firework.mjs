// Fireworks: once the last has been touched they build, fill the page through the final words, and then it is as it was.
//   node tests/firework.mjs
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8799, BASE = 'http://127.0.0.1:' + PORT, DIR = '.wrangler/fwtest';
rmSync(ROOT + DIR, { recursive: true, force: true });
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', DIR, '--var', 'ALLOW_FREE:1', '--var', 'STRIPE_SECRET_KEY:'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} }; process.on('exit', stop);
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined }), problems = [];
  const play = async (calm, card) => {
    const c = await b.newContext({ viewport: { width: 390, height: 780 }, reducedMotion: calm ? 'reduce' : 'no-preference' }); await c.addInitScript(() => { window.NL_STUDIO = 1; try { localStorage.setItem('nl-font', 'c'); } catch (e) {} });
    const p = await c.newPage(); p.on('pageerror', e => problems.push(e.message)); await p.goto(BASE + '/'); await p.waitForTimeout(5500);
    await p.evaluate(k => { window.__studio.play(k, false); window.__studio.tapSeal(); }, card); await p.waitForTimeout(4500); return p;
  }, g = p => p.evaluate(() => window.__gf()), tap = (p, i) => p.evaluate(i => window.__studio.tap(window.__studio.lights()[i]), i);
  const words = ['One.', 'Two.', 'Three.', 'Four.'], card = { occ: 'birthday', to: 'Sam', from: 'Alex', theme: 'midnight', words };
  const p = await play(false, card); assert.equal((await g(p)).fx, 'f');
  for (let i = 0; i < 3; i++) await tap(p, i); await p.waitForTimeout(1500);
  assert.equal((await g(p)).on, false, 'not before the last has been touched');
  await tap(p, 3); await p.waitForTimeout(2500); const a = await g(p); assert.ok(a.on && a.lv > 0.1 && a.lv < 0.6, 'they begin to build: ' + a.lv);
  await p.waitForFunction(() => window.__gf().cap, null, { timeout: 12000 }); await p.waitForTimeout(3500); const m = await g(p);
  assert.ok(m.on && m.lv > 0.95 && m.shells > a.shells + 6 && m.n > 700, 'at their height through the final words: ' + JSON.stringify(m));
  // the whole page: something new is lit in every part of it within two seconds
  const parts = await p.evaluate(async () => { const cv = document.getElementById('snow'), x = cv.getContext('2d'), hit = new Array(15).fill(0); for (let t = 0; t < 14; t++) { const w = cv.width, h = cv.height, d = x.getImageData(0, 0, w, h).data; for (let y = 0; y < h; y += 3) for (let q = 0; q < w; q += 3) { const o = (y * w + q) * 4; if (d[o + 3] > 90) hit[Math.floor(y / h * 5) * 3 + Math.floor(q / w * 3)]++; } await new Promise(r => setTimeout(r, 180)); } return hit; });
  assert.ok(parts.every(n => n > 12), 'every part of the page is reached: ' + parts);
  await p.waitForFunction(() => !window.__gf().cap && !window.__gf().done, null, { timeout: 20000 }); await p.waitForTimeout(2500); const z = await g(p);
  assert.ok(!z.on && z.n < 40 && /^0+$/.test(z.st), 'and then it is as it was: ' + JSON.stringify(z));
  const q = await play(true, card); for (let i = 0; i < 4; i++) await tap(q, i); await q.waitForTimeout(3000); assert.equal((await g(q)).on, false, 'never for anyone who has asked for less movement');
  const v = await play(false, { ...card, occ: 'invite', inv: { kind: 'party', fx: 'f', title: 'Sam is forty', rem: ['One.', 'Two.'], n: 2 } });
  await tap(v, 0); await tap(v, 1); await v.waitForTimeout(5000); assert.ok((await g(v)).on, 'an invitation too'); await v.waitForTimeout(11500); await v.waitForFunction(() => { const e = window.__gf(); return !e.on && e.n < 40; }, null, { timeout: 8000 }).catch(() => {}); /* (the last sparks have a moment to fade) */ const e = await g(v); assert.ok(!e.on && e.n < 40, 'once, and then as before'); await tap(v, 0); await v.waitForTimeout(400); assert.equal((await g(v)).on, false);
  assert.deepEqual(problems, []); console.log('firework ok', m.n, m.shells);
} finally { stop(); }
process.exit(0);
