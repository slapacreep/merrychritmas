// The professional CV and Here's my number.
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8798, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB', acceptDownloads: true });
  await ctx.addInitScript(() => { window.NL_STUDIO = 1; });
  const p = await ctx.newPage(); p.on('pageerror', e => problems.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  const make = async (k) => { await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); await p.click('[data-type="card"]'); await p.waitForSelector(`[data-occ="${k}"]`); await p.click(`[data-occ="${k}"]`); await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 }); await p.waitForTimeout(2500); };
  const words = () => p.$$eval('#cv-q span', a => a.map(e => { const r = e.getBoundingClientRect(); return { t: e.textContent, l: r.left, r: r.right, wide: e.scrollWidth > e.clientWidth + 1 }; }));
  // A CV: five stars, no more and no fewer, with the five qualities showing before anything is touched.
  await make('cv'); let q = await words(); assert.deepEqual(q.map(x => x.t), ['Organised', 'Good communicator', 'Problem solver', 'Team player', 'Quick to learn']); assert.ok(q.every(x => !x.wide && x.l >= 0 && x.r <= 390));
  assert.ok(!await p.$eval('[data-qc="plus"]', b => b.disabled) && await p.$eval('[data-qc="minus"]', b => b.disabled), 'five is the fewest'); assert.equal(await p.$('[data-qc="ending"]'), null);
  // Up to ten, the arch opening into a full circle; no word over another, over the name or off the screen.
  const clash = () => p.evaluate(() => { const R = e => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, e.textContent]; }, a = [...document.querySelectorAll('#cv-q span')].map(R), m = [...document.querySelectorAll('#message .merry, #message .to-name, #message .bc-a, #message .pl-orn')].map(R), hit = (x, y) => x[0] < y[2] - 1 && y[0] < x[2] - 1 && x[1] < y[3] - 1 && y[1] < x[3] - 1, out = []; a.forEach((x, i) => { a.slice(i + 1).concat(m).forEach(y => { if (hit(x, y)) out.push(x[4] + ' / ' + y[4]); }); if (x[0] < 0 || x[2] > innerWidth) out.push(x[4]); }); return out; });
  for (let n = 6; n <= 10; n++) { await p.click('[data-qc="plus"]'); await p.waitForTimeout(1300); assert.equal((await words()).length, n); assert.deepEqual(await clash(), [], n + ' stars'); }
  assert.ok(await p.$eval('[data-qc="plus"]', b => b.disabled), 'ten is the most'); { const l = await p.evaluate(() => window.__studio.lights().map(l => [l.x, l.y])), ys = l.map(q => q[1]), mid = (Math.max(...ys) + Math.min(...ys)) / 2; assert.equal(l.filter(q => q[1] < mid - 1).length, 5 - l.filter(q => Math.abs(q[1] - mid) <= 1).length / 2, 'as many above as below: a full circle'); }
  assert.equal((await p.evaluate(() => window.__studio.card())).comps.length, 10); for (let n = 9; n >= 5; n--) { await p.click('[data-qc="minus"]'); await p.waitForTimeout(500); }
  await p.click('[data-qc="words"]'); await p.fill('#qc-greet', 'Maya Patel'); await p.fill('[data-qws="0"]', 'Calm'); await p.click('#qc-pop [data-qc="ok"]'); await p.waitForTimeout(700); assert.equal((await words())[0].t, 'Calm', 'a quality rewritten shows at once');
  const c = await p.evaluate(() => window.__studio.card()); assert.equal(c.occ, 'cv'); assert.equal(c.comps.length, 5); assert.ok(c.bc.ph);
  await p.click('[data-qc="play"]'); await p.waitForTimeout(5000); q = await words(); assert.equal(q.length, 5); assert.ok(q.every(x => x.r > x.l && !x.wide), 'they show on the finished card too');
  // A tap on a star shines it and brings up no second copy of its words.
  await p.evaluate(() => window.__studio.tap(window.__studio.lights()[0])); await p.waitForTimeout(900); assert.equal(await p.$eval('#bubble', b => b.classList.contains('on')).catch(() => false), false);
  // Here's my number: the number, large, with ways to use it; it needs a name and a number and nothing else.
  await make('number'); await p.click('[data-qc="words"]'); await p.fill('#qc-from', 'Sam'); await p.fill('#qc-bcph', '+44 7700 900123'); await p.click('#qc-pop [data-qc="ok"]'); await p.waitForTimeout(400);
  assert.equal(await p.$('.num-big'), null, 'the number itself is not written on the card'); assert.ok(!(await p.textContent('#message')).includes('7700'), 'nowhere in the message'); assert.deepEqual(await p.$$eval('#message .bc-a', a => a.map(b => b.textContent.trim())), ['I’ll take care of it.'], 'one button');
  const n = await p.evaluate(() => window.__studio.card()); assert.equal(n.occ, 'number'); assert.equal(n.bc.ph, '+44 7700 900123');
  // The ending asks who it is from.
  await p.click('[data-qc="ending"]'); await p.waitForTimeout(700); assert.equal(await p.inputValue('#qc-pop #qc-from'), 'Sam');
  assert.deepEqual(problems, [], 'no page errors: ' + problems.join(' | '));
  console.log('cv ok');
} finally { await browser.close(); server.close(); }
