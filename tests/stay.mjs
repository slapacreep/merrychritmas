// Touching a choice on a page (an occasion, a kind of invitation) never moves the page: it stays exactly where it was.
import http from 'node:http';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
const html = readFileSync(new URL('../source/index.html', import.meta.url));
const server = http.createServer((q, r) => { const api = q.url.startsWith('/api'); r.writeHead(api ? 404 : 200, { 'Content-Type': api ? 'application/json' : 'text/html' }); r.end(api ? '{}' : html); }).listen(8873);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
try {
  for (const [w, h] of [[390, 844], [375, 667], [320, 568]]) {
    const p = await (await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true })).newPage();
    await p.goto('http://127.0.0.1:8873/');
    for (const [type, sel] of [['card', '[data-occ="wedding"]'], ['card', '[data-occ="baby"]'], ['invite', '[data-kind="picnic"]']]) {
      await p.click(`[data-type="${type}"]`); await p.click('#w-next'); await p.waitForTimeout(1100);
      await p.$eval(sel, e => e.scrollIntoView({ block: 'center' })); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(900); await p.$eval(sel, e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(400);
      const before = await p.evaluate(() => [document.getElementById('w-body').scrollTop, scrollY]);
      { const at = await p.$eval(sel, e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await p.touchscreen.tap(...at); } await p.waitForTimeout(400);   // (a real finger: the test tool's own tap scrolls first)
      assert.deepEqual(await p.evaluate(() => [document.getElementById('w-body').scrollTop, scrollY]), before, `${w}x${h} ${sel}: the page did not move`);
      await p.click('#w-back'); await p.waitForTimeout(250);
    }
    await p.context().close();
  }
  console.log('stay ok: choosing never moves the page');
} finally { await browser.close(); server.close(); }
