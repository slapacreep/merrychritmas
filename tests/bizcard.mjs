// A business card: the sender's name, what they do, and their details, with a button for each (call, email, website,
// map) and one that saves them as a contact. Its stars are its services. The details travel in the card, made safe.
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8781, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await ctx.addInitScript(() => { window.NL_STUDIO = 1; });
  const p = await ctx.newPage(); p.on('pageerror', e => problems.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  await p.click('[data-type="card"]'); await p.waitForSelector('[data-occ="bizcard"]');
  assert.match(await p.textContent('[data-occ="bizcard"]'), /Business card/);
  await p.click('[data-occ="bizcard"]'); await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 }); await p.waitForTimeout(1200);
  await p.click('[data-qc="words"]'); await p.waitForSelector('#qc-bcph');
  // It opens already filled with an example, so every button is there from the start.
  assert.match(await p.inputValue('#qc-bcph'), /^\+44 7700 900\d{3}$/, 'an example phone number'); assert.match(await p.inputValue('#qc-bcem'), /@[a-z]+\.example$/); assert.match(await p.inputValue('#qc-bcweb'), /\.example$/); assert.ok((await p.inputValue('#qc-bcloc')).length > 3); assert.ok((await p.inputValue('#qc-greet')).length > 3);
  assert.deepEqual(await p.$$eval('#message .bc-acts a, #message .bc-acts button', a => a.map(b => b.textContent.trim())), ['Call', 'Email', 'Website', 'Open in Maps', 'Save contact']);
  assert.ok(!/Mulish/.test(await p.$eval('#message .merry', e => getComputedStyle(e).fontFamily).catch(() => '')), 'Classic keeps its own face');
  // Its stars are services.
  assert.equal(await p.inputValue('[data-qws="0"]'), 'Wedding photography');
  await p.fill('#qc-greet', 'Maya Patel'); await p.fill('#qc-to', 'Wedding photographer'); await p.fill('#qc-bcph', '+44 7700 900123'); await p.fill('#qc-bcem', 'maya@example.com');
  await p.fill('#qc-bcweb', 'mayapatel.example'); await p.fill('#qc-bcloc', 'Richmond, London');
  await p.click('#qc-pop [data-qc="ok"]'); await p.waitForTimeout(500);
  const card = await p.evaluate(() => window.__studio.card());
  assert.equal(card.occ, 'bizcard'); assert.deepEqual(card.bc, { ph: '+44 7700 900123', em: 'maya@example.com', web: 'mayapatel.example', loc: 'Richmond, London' });
  // Anything unsafe is left out.
  await p.click('[data-qc="words"]'); await p.fill('#qc-bcem', 'not an email'); await p.fill('#qc-bcweb', 'javascript:alert(1)'); await p.click('#qc-pop [data-qc="ok"]'); await p.waitForTimeout(300);
  const bad = await p.evaluate(() => window.__studio.card()); assert.equal(bad.bc.em, ''); assert.equal(bad.bc.web, '');
  await p.click('[data-qc="words"]'); await p.fill('#qc-bcem', 'maya@example.com'); await p.fill('#qc-bcweb', 'mayapatel.example'); await p.click('#qc-pop [data-qc="ok"]'); await p.waitForTimeout(300);
  // The buttons, on the card itself.
  await p.click('[data-qc="play"]'); await p.waitForTimeout(1500); await p.mouse.click(195, 420); await p.waitForTimeout(1500);
  await p.waitForSelector('.bc-acts', { timeout: 6000 });
  const hrefs = await p.$$eval('.bc-acts a', a => a.map(x => x.getAttribute('href')));
  assert.deepEqual(hrefs.slice(0, 3), ['tel:+447700900123', 'mailto:maya@example.com', 'https://mayapatel.example']); assert.match(hrefs[3], /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=Richmond%2C%20London$/);
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), p.click('#bc-save')]);
  const vcf = readFileSync(await dl.path(), 'utf8');
  assert.match(dl.suggestedFilename(), /^Maya-Patel\.vcf$/); assert.match(vcf, /BEGIN:VCARD/); assert.match(vcf, /FN:Maya Patel/); assert.match(vcf, /TITLE:Wedding photographer/); assert.match(vcf, /TEL;TYPE=CELL:\+44 7700 900123/); assert.match(vcf, /EMAIL:maya@example\.com/);
  assert.deepEqual(problems, [], 'no page errors: ' + problems.join(' | '));
  console.log('bizcard ok');
} finally { await browser.close(); server.close(); }
