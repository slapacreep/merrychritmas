// Stars pulse together with the song and with nothing else; a brushed flower stays in front of the leaves; the flame has
// no dancing lights. Checks the page's own code (so an old flutter cannot creep back), and that with no song every star
// is at rest.
//   node tests/unison.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const src = readFileSync(ROOT + 'source/index.html', 'utf8'), at = src.indexOf('<script id="nl-main"');

// 1. No star flickers by itself: every glow on a star comes from the song.
const forbidden = [
  'Math.sin(now / 62 + l.p)', 'Math.sin(now / 29 + l.p * 3)', 'u * Math.PI * 6',            // a touched star's flare
  'Math.sin(now / 1100 + m.p)', 'Math.sin(now / 800 + m.p)', 'Math.sin(now / 1300 + sp.p)', // the sky's stars and specks
  'Math.sin(now / q.f + q.p)',                                                              // the far pin-point stars
  'Math.sin(now / 1100 + n.i)', 'Math.sin(now / 900 + n.i)', 'Math.sin(now / 180 + sk * 2', // the stars of a list
  'Math.sin(now / 85 + k * 1.9', 'Math.sin(now / 420 + k * 1.7)', 'Math.sin(tt * 41 + i * 2.1)',  // beads, the frame's stars, sparks
];
const lone = forbidden.filter((f) => src.includes(f));
assert.deepEqual(lone, [], 'no star flickers by itself: ' + lone.join(' | '));
// ...and they do not take turns: all of them swell together.
assert.ok(!/turnNote|turnBeat|turnPool/.test(src), 'the stars swell together, not one at a time');

// 2. The flame has no dancing lights: no veils of colour roaming the screen, no embers rising from it.
const fl = src.slice(src.indexOf('function drawFlame('), src.indexOf('// ---------- Lantern: a small light'));
assert.ok(fl.length > 500 && !/S\.shade|bits\.push/.test(fl), 'the flame draws no roaming veils and sheds no embers');

// 3. A brushed leaf rustles in its own place inside the arch (never lifted out of it), a brushed flower in front.
{ const g = src.slice(src.indexOf('function gardenDraw(')), ly = src.slice(src.indexOf('function gardenLayer('), src.indexOf('function gardenDraw('));
  const arch = g.indexOf('cx.drawImage(lay, 0, 0, W, H)'), bloom = g.indexOf("if (o.it.k !== 'l') shkDraw(o)");
  assert.ok(arch > 0 && bloom > arch && !/it\.k === 'l'\) shkDraw/.test(g) && /kind === 'l' && it\.sh && now - it\.sh < 900\) \{ var rt/.test(ly) && /it\.img && it\.k !== 'l'\) shk\.push/.test(src), 'brushed leaves stay in the arch, brushed flowers in front (' + [arch, bloom] + ')'); }

// 4. With no song every star is at rest, however long you look.
writeFileSync('/tmp/unison-page.html', src.slice(0, at) + '<script>window.NL_STUDIO = 1;</script>' + src.slice(at));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--autoplay-policy=no-user-gesture-required', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(() => { try { localStorage.setItem('nl-fest-mute', '1'); } catch (e) {} });
await page.goto('file:///tmp/unison-page.html'); await page.waitForTimeout(6500);
{ let top = 0; for (let i = 0; i < 40; i++) { top = Math.max(top, await page.evaluate(() => window.__studio.mus().bn)); await page.waitForTimeout(75); }
  assert.equal(top, 0, 'no song: the stars never swell (' + top + ')'); }
// 5. The star on the first page is on every card but a bare one, and Gift has one too; a flame's and a lantern's lights are
//    shining stars until they are touched (so the page draws them as stars, then burns them up).
assert.ok(/function burnK\(/.test(src) && /bk < 0\.997\) mixDraw\(l, now, holi, function \(\) \{ drawBall/.test(src), 'a flame or lantern light is a shining star until it is touched');
{ const PORT = 8772, html = readFileSync(ROOT + 'source/index.html');
  const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.json') ? 'application/json' : 'application/octet-stream' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
  const b2 = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] });
  for (const occ of ['gift', 'birthday', 'christmas']) {
    const p = await (await b2.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', (e) => errors.push(String(e)));
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
    await p.click('[data-type="card"]'); await p.waitForSelector('[data-occ]'); await p.click('[data-occ="' + occ + '"]');
    await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 12000 }); await p.waitForTimeout(800);
    const seal = await p.$eval('#seal', (e) => ({ bare: e.classList.contains('bare'), w: e.getBoundingClientRect().width }));
    assert.equal(seal.bare, false, occ + ': the first page has its star');
    // the pane is put away with a full-width button at its very foot, in view without scrolling
    const hide = await p.evaluate(() => { const h = document.getElementById('qc-hide').getBoundingClientRect(), bar = document.getElementById('qc-bar').getBoundingClientRect(), btns = [...document.querySelectorAll('#qc-bar .qc-b')].map(b => b.getBoundingClientRect().bottom); return { w: h.width, bw: bar.width, h: h.height, foot: bar.bottom - h.bottom, last: h.top - Math.max(...btns.filter(y => y <= h.top + 1)) }; });
    assert.ok(hide.h >= 36 && hide.w >= hide.bw - 14 && hide.foot >= -1 && hide.foot <= 10 && hide.last >= -1, occ + ': the button that puts the pane away is at the foot of the pane (' + JSON.stringify(hide) + ')');
    await p.close();
  }
  await b2.close(); server.close(); }
assert.deepEqual(errors, [], 'no page errors');
await browser.close();
console.log('Stars in unison: all checks passed.');
