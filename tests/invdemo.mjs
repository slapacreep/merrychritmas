// "See an example" on an invitation follows the kind chosen, not always the wedding.
//   node tests/invdemo.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8798;
const html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const side = /^\/(piano|duff)\.js$/.exec(q.url); if (side) { r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end(readFileSync(new URL('../public/' + side[1] + '.js', import.meta.url))); } r.writeHead(q.url.startsWith('/api') ? 404 : 200, { 'Content-Type': 'text/html' }); r.end(q.url.startsWith('/api') ? '{}' : html); }).listen(PORT, '127.0.0.1');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
try {
  for (const [kind, title] of [['eid', 'Eid'], ['funeral', 'A farewell to'], ['birthday', 'Birthday'], ['wedding', 'Wedding']]) {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await page.goto('http://127.0.0.1:' + PORT + '/'); await page.waitForSelector('[data-type="invite"]');
    await page.click('[data-type="invite"]'); await page.click('#w-next');
    await page.click('[data-kind="' + kind + '"]'); await page.click('#w-alt');
    await page.waitForFunction((t) => document.body.innerText.includes(t), title, { timeout: 8000 });
    await page.close();
  }
  console.log('invdemo ok');
} finally { await browser.close(); server.close(); }
