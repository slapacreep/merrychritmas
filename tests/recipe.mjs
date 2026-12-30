// A recipe as a keepsake: the dish, who it serves, its ingredients and its method, and the whole of it on one sheet.
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8778, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await ctx.addInitScript(() => { window.NL_STUDIO = 1; });
  const p = await ctx.newPage(); p.on('pageerror', e => problems.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  await p.click('[data-type="card"]'); await p.waitForSelector('[data-occ="recipe"]'); assert.match(await p.textContent('[data-occ="recipe"]'), /Recipe/);
  await p.click('[data-occ="recipe"]'); await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 }); await p.waitForTimeout(1200);
  await p.click('[data-qc="words"]'); await p.waitForSelector('#qc-rcing');
  // It opens with an example recipe: the dish, who it serves, its ingredients, and its method one step to a star.
  assert.equal(await p.inputValue('#qc-greet'), 'Fluffy pancakes'); assert.match(await p.inputValue('#qc-to'), /Serves 4/); assert.match(await p.inputValue('#qc-rcing'), /200 g plain flour\n2 tsp baking powder/);
  assert.match(await p.inputValue('[data-qws="0"]'), /^1\. Whisk/); assert.ok(await p.$('#qc-from'), 'it is signed, as from someone\'s kitchen');
  await p.fill('#qc-greet', 'Nana\'s apple pie'); await p.fill('#qc-to', 'Serves 8 \u00b7 1 hour'); await p.fill('#qc-rcing', '6 apples\n  \n<b>200 g</b> flour\n100 g butter');
  const card = await p.evaluate(() => window.__studio.card()); assert.equal(card.occ, 'recipe'); assert.deepEqual(card.rc, { ing: '6 apples\n<b>200 g</b> flour\n100 g butter' }, 'the ingredients travel in the card, blank lines gone');
  await p.click('#qc-pop [data-qc="ok"]'); await p.waitForTimeout(600);
  assert.match(await p.textContent('#message'), /Nana's apple pie[\s\S]*Serves 8/); assert.equal(await p.$$eval('#message [data-rc="open"]', a => a.length), 1, 'a button for the whole recipe');
  // The whole recipe on one sheet: ingredients to tick off, the method in order.
  await p.evaluate(() => { window.__rc = 1; }); await p.click('[data-qc="play"]').catch(() => {}); await p.waitForTimeout(1500);
  await p.evaluate(() => document.querySelector('#message [data-rc="open"]').click()); 
  if (!(await p.$('#rc-sheet'))) { await p.evaluate(() => { const b = document.querySelector('[data-qc="ok"], #qc-done'); }); }
  await p.waitForSelector('#rc-sheet', { timeout: 5000 });
  assert.deepEqual(await p.$$eval('#rc-sheet .rc-ing span', a => a.map(x => x.textContent)), ['6 apples', '<b>200 g</b> flour', '100 g butter'], 'shown as written, never as markup');
  assert.equal(await p.$$eval('#rc-sheet .rc-steps li', a => a.length), 6); assert.match(await p.$eval('#rc-sheet .rc-steps li', e => e.textContent), /^Whisk/, 'the sheet numbers the steps itself');
  await p.click('#rc-sheet .rc-ing label'); assert.equal(await p.$eval('#rc-i0', c => c.checked), true, 'an ingredient can be ticked off');
  await p.click('#rc-sheet [data-rc="close"]'); assert.equal(await p.$('#rc-sheet'), null);
  assert.deepEqual(problems, [], 'no page errors');
  console.log('recipe ok');
} finally { await browser.close(); server.close(); }
