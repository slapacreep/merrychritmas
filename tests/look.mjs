// Look: each style has its own first layout and three more; the one chosen travels with the invitation, is kept when the style
// changes, and no word of it runs off the page. Keepsakes and polls have no Look.
import assert from 'node:assert/strict'; import http from 'node:http'; import { chromium } from 'playwright'; import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8842, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] }), problems = [];
const NAMES = { c: ['Original', 'Arch', 'Signature', 'Numerals', 'Note', 'Whisper'], m: ['Original', 'Gazette', 'Medallion', 'Ticket', 'Postcard', 'Snapshot'], k: ['Original', 'Poster', 'Big date', 'Grid', 'Chat', 'Neon'], r: ['Original', 'Wreath', 'Cloud', 'Bow', 'Note', 'Doodle'] };
try {
  for (const look of ['c', 'm', 'k', 'r']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, locale: 'en-GB', isMobile: true, hasTouch: true }); await ctx.addInitScript(l => localStorage.setItem('nl-font', l), look); const p = await ctx.newPage(); p.on('pageerror', e => problems.push(e.message));
    const press = s => p.evaluate(s => document.querySelector(s).click(), s);
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="invite"]', { state: 'attached' }); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
    await press('[data-type="invite"]'); await p.waitForSelector('[data-kind="dinner"]', { state: 'attached' }); await press('[data-kind="dinner"]'); await p.waitForSelector('#qc-pager', { state: 'visible', timeout: 25000 }); await p.waitForTimeout(1200);
    await press('[data-qc="look"]'); assert.deepEqual(await p.$$eval('.ly-t', a => a.map(b => b.textContent)), NAMES[look]);
    for (const n of [1, 2, 3, 4, 5, 0]) {
      await press('[data-qly="' + n + '"]'); await p.waitForTimeout(500);
      const got = await p.evaluate(() => { const m = document.getElementById('message'), bar = document.getElementById('qc-bar').getBoundingClientRect(); return { cls: m.className, out: [...m.querySelectorAll('p, h1, h2, button, a')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > bar.left + 1); }).map(e => e.className) }; });
      assert.equal(got.cls.includes('ly' + look + n), n > 0, look + n); assert.deepEqual(got.out, [], look + n + ' stays clear of the pane'); assert.equal(await p.getAttribute('[data-qly="' + n + '"]', 'aria-pressed'), 'true');
    }
    await press('[data-qly="2"]'); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('nice-list-draft-7')).inv.ly), 2, 'kept with the invitation');
    await ctx.close();
  }
  const p = await browser.newPage(); await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); await p.click('[data-type="card"]'); await p.click('[data-occ="birthday"]'); await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 }); assert.equal(await p.$('[data-qc="look"]'), null, 'keepsakes have no Look');
  assert.deepEqual(problems, []); console.log('look ok');
} finally { await browser.close(); server.close(); }
