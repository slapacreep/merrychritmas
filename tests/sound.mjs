// The sound effect is chosen beside the music, not instead of it: it is kept in the draft and in the card, plays at a touch, and
// each style offers only its own. The garland grows at one pace, before and after the last star.
import assert from 'node:assert/strict'; import http from 'node:http'; import { chromium } from 'playwright'; import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8799, html = readFileSync(ROOT + 'source/index.html', 'utf8');
assert.doesNotMatch(html, /G\.full \? 4\.5/, 'the garland does not hurry once every star is touched');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] }), problems = [];
try {
  for (const [look, list, on] of [['c', [], null], ['m', [], null], ['k', ['Lightning', 'Stardust', 'None'], 'None'], ['r', [], null]]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB', hasTouch: true }); await ctx.addInitScript(l => { window.NL_STUDIO = 1; if (!localStorage.getItem('nl-font')) localStorage.setItem('nl-font', l); }, look);
    const p = await ctx.newPage(); p.on('pageerror', e => problems.push(e.message)); await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
    await p.click('[data-type="card"]'); await p.waitForSelector('[data-occ="birthday"]'); await p.click('[data-occ="birthday"]'); await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 }); await p.waitForTimeout(1200); await p.click('[data-qc="music"]'); await p.waitForTimeout(400);
    assert.deepEqual(await p.$$eval('[data-qse]', a => a.map(b => b.textContent.trim())), list, look); if (on) assert.equal(await p.textContent('[data-qse][aria-pressed="true"]'), on);
    if (list.length) { const song = await p.textContent('[data-qtune][aria-pressed="true"]'); await p.click('[data-qse="x"]'); await p.waitForTimeout(200); assert.equal(await p.textContent('[data-qse][aria-pressed="true"]'), 'None'); assert.equal(await p.textContent('[data-qtune][aria-pressed="true"]'), song, 'the song stays as it was');
      assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('nice-list-draft-7')).se), 'x'); assert.equal(await p.evaluate(() => window.__studio.card().se), 'x', 'it travels in the card'); }
    await ctx.close();
  }
  assert.deepEqual(problems, []); console.log('sound ok');
} finally { await browser.close(); server.close(); }
