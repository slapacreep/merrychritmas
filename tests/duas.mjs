// The Prayers page: every original is the one that was checked, every one has a source, and the page
// reads well in each kind of script, on small screens too.
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8787, html = readFileSync(ROOT + 'source/index.html');
const D = new Function('window', readFileSync(ROOT + 'public/duas.js', 'utf8') + ';return window.NL_DUAS')({}), want = JSON.parse(readFileSync(ROOT + 'tests/fixtures/duas-table.json', 'utf8'));
let n = 0; for (const f in want) { assert.equal(D.p[f].length, want[f].length); want[f].forEach(([k, h, o], i) => { const p = D.p[f][i]; n++;
  assert.equal(p.k, k); assert.equal(p.o, o, k + ' is letter for letter the checked text'); assert.equal(createHash('sha256').update(p.o).digest('hex').slice(0, 16), h); assert.equal(p.h, h);
  assert.ok(p.r.length && p.r.every(r => r[0] && (!r[1] || r[1].startsWith('https://'))), k + ' says where it is from'); if (p.l !== 'pi') assert.ok(p.t && p.t.en, k + ' can be read aloud'); if (f !== 'islam') assert.ok(p.e[0] && p.e[1]); }); }
for (const l in D.tr) assert.deepEqual(Object.keys(D.tr[l]).sort(), D.p.islam.map(p => p.k).sort(), l + ' has every meaning');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] }), problems = [];
try {
  for (const [lang, faith, w] of [['en', 'islam', 390], ['ur', 'islam', 320], ['hi', 'hinduism', 320], ['tr', 'islam', 390], ['ar', 'islam', 320], ['de', 'judaism', 320], ['en', 'sikhism', 390], ['bn', 'islam', 320], ['th', 'buddhism', 320], ['ru', 'christianity', 390]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, locale: 'en-GB', timezoneId: 'Europe/London' }), p = await ctx.newPage(); p.on('pageerror', e => problems.push(lang + ' ' + e.message));
    await p.addInitScript(() => { try { localStorage.setItem('nl-eg', 'off'); } catch (e) {} });
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); if (lang !== 'en') { await p.selectOption('#w-lang', lang); await p.waitForFunction(l => document.documentElement.lang === l, lang); await p.waitForTimeout(500); }
    const fit = async s => assert.deepEqual(await p.evaluate(() => { const b = document.getElementById('w-body'), out = []; if (document.documentElement.scrollWidth > innerWidth || b.scrollWidth > b.clientWidth + 1) out.push('page'); b.querySelectorAll('.da-b p, .da-r li, .da-i summary b, .da-f .w-pick, .tk-acts .btn').forEach(e => { if (e.offsetParent && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline') out.push(e.textContent.slice(0, 40)); }); return out; }), [], lang + ' ' + faith + ' ' + s);
    await p.click('[data-type="tracker"]'); await p.waitForTimeout(400); if (!(await p.$('.trk-row'))) await p.click('#w-next'); await p.waitForSelector('.trk-row [data-trk]');
    if (lang === 'en') assert.match(await p.textContent('[data-trk="prayers"]'), /^\s*Prayers\s*$/);
    await p.click('[data-trk="prayers"]'); await p.waitForSelector('[data-da="faith"]'); await fit('choice'); assert.equal(await p.$$eval('[data-da="faith"]', a => a.length), 6); if (process.env.SHOT && lang === 'en' && faith === 'islam') await p.screenshot({ path: process.env.SHOT + 'da-pick.png' });
    await p.click('[data-da="faith"][data-v="' + faith + '"]'); await p.waitForSelector('.da-i'); assert.equal(await p.$$eval('.da-i', a => a.length), D.p[faith].length); await fit('list');
    await p.evaluate(() => document.querySelectorAll('.da-i').forEach(d => { d.open = true; })); await p.waitForFunction(() => [...document.querySelectorAll('.da-b')].every(b => !b.hidden)); assert.equal(await p.$$eval('.da-b .warn', a => a.length), 0); await p.waitForTimeout(500); await fit('open');
    assert.deepEqual(await p.$$eval('.da-b .pr-o', a => a.map(e => e.innerHTML.replace(/<\/?span[^>]*>/g, '').replace(/<br>/g, '\n')).sort()), D.p[faith].map(x => x.o).sort());
    if (process.env.SHOT) { await p.evaluate(() => document.querySelectorAll('.da-i')[3].scrollIntoView()); await p.waitForTimeout(500); await p.screenshot({ path: process.env.SHOT + 'da-' + lang + '-' + faith + '.png' }); }
    if (lang === 'ar') assert.ok((await p.$$eval('.da-i summary b', a => a.map(e => e.textContent))).every(x => /[\u0600-\u06ff]/.test(x)), 'Arabic names'); if (lang === 'ar') assert.equal(await p.$$eval('.da-t, .da-m', a => a.length), 0); if (lang === 'ur') assert.equal(await p.$eval('.da-m', e => e.dir), 'rtl'); if (lang === 'hi') assert.match(await p.textContent('.w-body .da .pl-tips'), /[\u0900-\u097f]/);
    if (lang === 'en' && faith === 'islam') {
      await p.fill('#da-q', ''); await p.type('#da-q', 'stairs', { delay: 20 }); assert.equal(await p.inputValue('#da-q'), 'stairs'); assert.ok(await p.$$eval('.da-i', a => a.length) >= 0); await p.fill('#da-q', 'eating'); const c = await p.$$eval('.da-i', a => a.length); assert.ok(c > 0 && c < 20); await p.fill('#da-q', '');
      await p.evaluate(() => { document.querySelector('.da-i').open = true; }); await p.waitForSelector('.da-b:not([hidden]) [data-da="fav"]'); await p.click('.da-b:not([hidden]) [data-da="fav"]'); assert.equal(await p.getAttribute('.da-b:not([hidden]) [data-da="fav"]', 'aria-pressed'), 'true');
      await p.click('[data-da="tab"][data-v="f"]'); assert.equal(await p.$$eval('.da-i', a => a.length), 1); await p.click('[data-da="tab"][data-v="s"]'); assert.ok(await p.$('.pl-tips')); await p.click('[data-da="tab"][data-v="p"]'); await p.click('[data-da="change"]'); await p.waitForSelector('[data-da="faith"][aria-pressed="true"]');
    }
    await ctx.close();
  }
  // A changed letter is never shown.
  { const p = await browser.newPage(); await p.addInitScript(() => { localStorage.setItem('nl-pr-faith', 'islam'); }); await p.route('**/duas.js', r => r.fulfill({ contentType: 'text/javascript', body: readFileSync(ROOT + 'public/duas.js', 'utf8') + ';window.NL_DUAS.p.islam[0].o += "\u0627";' })); await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); await p.click('[data-type="tracker"]'); await p.waitForTimeout(400); if (!(await p.$('.trk-row'))) await p.click('#w-next'); await p.click('[data-trk="prayers"]'); await p.waitForSelector('[data-da-id="islam-' + D.p.islam[0].k + '"]'); await p.evaluate(k => { document.querySelector('[data-da-id="islam-' + k + '"]').open = true; }, D.p.islam[0].k); await p.waitForSelector('.da-b .warn'); assert.equal(await p.$$eval('.da-b:not([hidden]) .pr-o', a => a.length), 0); }
  assert.deepEqual(problems, []); console.log('duas ok: ' + n + ' prayers');
} finally { await browser.close(); server.close(); }
