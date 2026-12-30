// Cute begins with stars that turn into bubbles and cupcakes, and a sad day with none until the maker adds them; Kwanzaa's stars are flames (plain stars in Cute, which has no flame).
//   node tests/casualstars.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8801, BASE = 'http://127.0.0.1:' + PORT, DIR = '.wrangler/castest';
rmSync(ROOT + DIR, { recursive: true, force: true });
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', DIR, '--var', 'ALLOW_FREE:1', '--var', 'STRIPE_SECRET_KEY:'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} }; process.on('exit', stop);
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined }), problems = [];
  const make = async (look, occ, inv) => {
    const c = await b.newContext({ viewport: { width: 396, height: 780 }, locale: 'en-GB' }); await c.addInitScript(l => { try { localStorage.setItem('nl-font', l); } catch (e) {} }, look);
    const p = await c.newPage(); p.on('pageerror', e => problems.push(e.message)); await p.goto(BASE + '/'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); await p.waitForTimeout(1200);
    await p.evaluate(i => document.querySelector(i ? '[data-type="invite"], [data-type="invitation"]' : '[data-type="card"]').click(), inv); await p.waitForTimeout(500); await p.evaluate(() => { const n = document.querySelector('#w-next'); if (n && !document.querySelector('[data-occ], [data-kind]')) n.click(); }); const s = inv ? `[data-kind="${occ}"]` : `[data-occ="${occ}"]`; await p.waitForSelector(s, { state: 'attached' }); await p.waitForTimeout(1000); await p.evaluate(s => document.querySelector(s).click(), s); await p.waitForTimeout(600); await p.evaluate(() => { const a = document.querySelector('#w-alt'); if (a && a.offsetParent) a.click(); });
    await p.waitForSelector('#qc-pager', { state: 'visible', timeout: 25000 }); await p.waitForTimeout(2500); await p.evaluate(() => document.querySelector('[data-qpage="2"]')?.click()); await p.waitForTimeout(800); return p;
  };
  const now = p => p.evaluate(() => [document.querySelector('#qc-n').textContent, document.querySelector('[data-qc="fx"]').textContent.trim(), window.__lights().length]), press = async (p, s) => { await p.evaluate(s => document.querySelector(s).click(), s); await p.waitForTimeout(900); };
  const CATS = ['Activities', 'Aliens', 'Animals', 'Beach', 'Clothes', 'Country', 'Fantasy', 'Food', 'History', 'Instruments', 'Motor', 'Nature', 'Objects', 'Online', 'Professions', 'Religion', 'Romance', 'Space', 'Tools', 'Travel', 'Wedding'], tiles = p => p.$$eval('#qc-pop .qc-tile', a => a.map(x => x.textContent));
  const cat = async (p, t) => { await p.evaluate(t => [...document.querySelectorAll('#qc-pop [data-qcat]')].find(x => x.textContent.trim() === t).click(), t); await p.waitForTimeout(500); };
  for (const [occ, inv] of [['birthday', false], ['party', true]]) {
    const p = await make('r', occ, inv), n = await now(p); assert.ok(+n[0] > 0 && n[1] === 'Party', occ + ': a party, the cake first: ' + n); await press(p, '#qc-bar [data-qc="fx"]');
    assert.deepEqual(await tiles(p), ['Always Yours', 'Animations'], 'two main categories'); const all = []; await cat(p, 'Always Yours'); all.push(...await tiles(p)); assert.ok(all.includes('Bulb') && all.includes('Flower'), 'our own: ' + all); await press(p, '[data-qcat="-1"]'); await cat(p, 'Animations');
    assert.deepEqual((await tiles(p)).filter(x => x !== 'Your own picture'), CATS, 'every category, A to Z'); assert.equal((await tiles(p)).includes('Your own picture'), !inv, 'a picture of your own on a keepsake');
    for (const c of CATS) { if (c === 'Country') continue; await cat(p, c); const t = await tiles(p); assert.ok(c === 'Aliens' || t.includes('Mix'), c + ' has a Mix: ' + t); all.push(...t); await press(p, '[data-qcat="-2"]'); }
    const no = all.filter(x => /Mosaic|Firework$|Flame|Powder|Lightning|lightning|Stardust/.test(x)); assert.deepEqual(no, [], 'no mosaic, firework, flame, powder or lightning in Cute');
    for (const x of ['Breakfast', 'Bubbles', 'Desserts', 'Fast food', 'Fruit', 'Mix', 'Knitting and crafts', 'Watercolour', 'Teacher', 'Surgeon', 'Islam', 'Planets', 'Black holes', 'Supernova', 'Jungle', 'Spices']) assert.ok(all.includes(x), x + ' in ' + all.join());
    if (inv) assert.match(await p.textContent('.cas-j'), /^[A-Z]( & [A-Z])* x$/, 'signed with a letter and an x'); await p.context().close();
  }
  for (const [occ, inv] of [['rip', false]]) {
    const p = await make('r', occ, inv); assert.deepEqual((await now(p)).slice(0, 2), ['0', 'No stars'], occ + ': none to begin with');
    if (inv) assert.equal(await p.textContent('#inv-note'), '', 'and nothing asks for one to be touched');
    await press(p, '#qc-bar [data-qc="plus"]'); assert.deepEqual(await now(p), ['1', 'Star', 1], occ + ': the first comes alone, a plain star');
    await press(p, '#qc-bar [data-qc="plus"]'); assert.equal((await now(p))[0], '2'); assert.equal((await now(p))[2], 2);
    await press(p, '#qc-bar [data-qc="minus"]'); await press(p, '#qc-bar [data-qc="minus"]'); assert.deepEqual((await now(p)).slice(0, 2), ['0', 'No stars']); await p.context().close();
  }
  for (const look of ['c', 'm', 'k']) { const p = await make(look, 'kwanzaa', false); assert.deepEqual((await now(p)).slice(0, 2), ['7', look === 'k' ? 'Lightning' : 'Flame'], 'Kwanzaa is a flame, and in Cool lightning, which comes before every other rule: ' + look); await p.context().close(); }
  const k = await make('r', 'kwanzaa', false); assert.deepEqual((await now(k)).slice(0, 2), ['7', 'Star'], 'Cute has no flame: Kwanzaa has its plain stars'); await k.context().close();
  const t = await make('r', 'todo', false); assert.ok(+(await now(t))[0] > 0, 'a list keeps its lines');
  assert.deepEqual(problems, []); console.log('casualstars ok');
} finally { stop(); }
process.exit(0);
