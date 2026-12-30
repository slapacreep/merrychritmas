// Eid and Hanukkah: the last star to be touched sends its embers up to write the blessing once (square Kufic; the scribes'
// script), it holds, the embers go home and the ending follows. On other days, lanterns still make the glowing border.
//   node tests/cal.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import http from 'node:http';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8794, W = 390, H = 844;
const html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => {
  const u = q.url.split('?')[0], f = ROOT + 'public' + u;
  if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); return r.end(readFileSync(f)); }
  r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html);
}).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled', '--use-gl=swiftshader'] });
const errors = [];
try {
  // The words are drawn by the page itself (square Kufic for Eid, the scribes' script for Hanukkah), not by a font; Classic Hanukkah is blue.
  const src = html.toString();
  for (const k of ["function calFx(f) { return false; }", "hanukkah: { c: ['l', 'own', 'blue', '']", "'بارك الله فيكم', 1", "'יְבָרֶכְךָ ה׳ וְיִשְׁמְרֶךָ', 2"]) assert.ok(src.includes(k), 'source has ' + k);
  for (const k of ['var KUF = (function', 'var HEB = (function', 'function wdStart(', 'function calEmber(']) assert.ok(!src.includes(k), 'the ember writing is gone: ' + k);
  assert.ok(!src.includes('AY Calli') && !src.includes('CAL_PHRASE'), 'the old Arabic font writing is gone');
  // Eid's stars carry only Eid du'as, in every language, and one says تقبل الله منكم in Arabic.
  assert.ok(src.includes('var EID_L = {') && src.includes("occ === 'eid' && LANG !== 'en' && EID_L[LANG]"), 'Eid has its own words in every language');
  const eidWords = JSON.parse(src.slice(src.indexOf('var EID_L = ') + 12, src.indexOf('};\n  function wordsFor') + 1));
  assert.equal(Object.keys(eidWords).length, 30, 'Eid words in all 30 other languages');
  for (const [l, w] of Object.entries(eidWords)) { assert.equal(w.length, 10, l + ': ten Eid lines'); assert.equal(w[2], 'تقبل الله منكم', l + ': the Arabic line is the third'); }
  assert.ok(src.includes('"تقبل الله منكم", "May Allah accept your fasts'), 'English Eid has the Arabic line');
  const setup = async (occ, fx) => {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => { window.NL_CAL_HOLD = 4000; window.NL_STUDIO = 1; localStorage.setItem('nl-font', 'c'); });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(String(e.stack || e).slice(0, 600)));
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
    await p.click('[data-type="card"]'); await p.waitForSelector('[data-occ="' + occ + '"]'); await p.click('[data-occ="' + occ + '"]');
    await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 }); await p.waitForTimeout(600); await p.click('.pg-next'); await p.waitForTimeout(500);
    if (fx) { await p.click('[data-qc="fx"]'); await p.click('#qc-pop [data-qfx="' + fx + '"]'); await p.waitForTimeout(300); await p.click('#qc-pop [data-qc="ok"]').catch(() => {}); }
    await p.click('[data-qc="play"]'); await p.waitForTimeout(800); await p.mouse.click(W / 2, H * 0.45); await p.waitForTimeout(2200); await p.mouse.click(W / 2, H * 0.45);
    // How much is lit: the top band (the words), and the two sides (the border).
    const area = (x, y, w, h) => p.evaluate(([x, y, w, h]) => {
      const c = document.getElementById('snow'), g = c.getContext('2d'), k = c.width / innerWidth, d = g.getImageData(x * k, y * k, w * k, h * k).data; let t = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 100) t++; return t;
    }, [x, y, w, h]);
    return { ctx, p, band: () => area(20, 80, 350, 130), sides: async () => (await area(6, 60, 44, 600)) + (await area(340, 60, 44, 600)) };
  };
  const pts = []; for (let y = 90; y < H - 110; y += 36) for (let x = 24; x < W - 40; x += 36) if (!(x > 290 && y > 395 && y < 485)) pts.push([x, y]);
  for (const [occ, fx] of [['eid', 'r'], ['hanukkah', ''], ['eid', 'n']]) {
    const { ctx, p, band, sides } = await setup(occ, fx), tag = occ + (fx ? ' ' + fx : '');
    // The blessing is one of the stars' words, opened like any other; nothing is written across the card and there is no frame.
    const want = occ === 'eid' ? 'بارك الله فيكم' : 'יְבָרֶכְךָ ה׳ וְיִשְׁמְרֶךָ', seen = new Set();
    let cnt = '';
    for (let k = 0; k < 60 && !/6 \/ 6/.test(cnt); k++) { for (const [x, y] of pts) {
      await p.mouse.click(x, y); cnt = await p.evaluate(() => document.getElementById('count').textContent);
      const bt = await p.evaluate(() => (document.getElementById('bubble') || {}).textContent || ''); if (bt) seen.add(bt.trim());
      if (/6 \/ 6/.test(cnt)) break; } }
    assert.match(cnt, /6 \/ 6/, tag + ': all six lights touched');
    const items = await p.evaluate(() => window.__studio.lights().map(l => l.item && l.item.text));
    assert.ok(items.includes(want), tag + ': one star says ' + want + ' (' + items.join(' | ') + ')');
    // (Bulbs grow their arch of leaves and lights now; every other style keeps the sides clear.)
    await p.waitForTimeout(2500); if (!/ r$/.test(tag)) assert.ok(await sides() < 3000, tag + ': no frame');
    await p.waitForFunction(() => { const s = document.getElementById('end-cap'); return s && s.textContent.trim() !== '' && +getComputedStyle(s).opacity > 0.5; }, null, { timeout: 20000 });
    assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | ').slice(0, 300));
    await ctx.close();
  }
  // On any other day too, touched bulbs hang from the arch they grow (of leaves and lights): the sides fill with it.
  {
    const { ctx, p, sides } = await setup('birthday', 'r');
    let cnt = '';
    for (let k = 0; k < 60 && !/6 \/ 6/.test(cnt); k++) { for (const [x, y] of pts) { await p.mouse.click(x, y); cnt = await p.evaluate(() => document.getElementById('count').textContent); if (/6 \/ 6/.test(cnt)) break; } }
    assert.match(cnt, /6 \/ 6/, 'birthday: all six lanterns touched');
    await p.waitForTimeout(3000); assert.ok(await sides() > 3000, 'birthday: the bulbs\' arch grows');
    assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | ').slice(0, 300));
    await ctx.close();
  }
  console.log('cal: ok');
} finally { await browser.close(); server.close(); }
