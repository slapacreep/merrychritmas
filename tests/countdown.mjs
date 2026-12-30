// A countdown keepsake, an award keepsake, and an Awards invitation.
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8776, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB', acceptDownloads: true });
  await ctx.addInitScript(() => { window.NL_STUDIO = 1; });
  const p = await ctx.newPage(); p.on('pageerror', e => problems.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  const home = async () => { await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); };
  // Countdown: an event and its moment; the card carries the instant, so everyone counts down to the same one.
  await home(); await p.click('[data-type="card"]'); await p.waitForSelector('[data-occ="countdown"]'); await p.click('[data-occ="countdown"]');
  await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 }); await p.waitForTimeout(1200); await p.click('[data-qc="words"]'); await p.waitForSelector('#qc-cdd');
  assert.equal(await p.inputValue('#qc-greet'), 'Our holiday', 'it opens with an example'); assert.match(await p.inputValue('#qc-cdd'), /^\d{4}-\d\d-\d\d$/); assert.equal(await p.inputValue('#qc-cdt'), '09:00');
  await p.fill('#qc-greet', 'Lisbon'); await p.fill('#qc-cdd', '2031-07-01'); await p.fill('#qc-cdt', '06:30');
  const card = await p.evaluate(() => window.__studio.card()); assert.equal(card.occ, 'countdown'); assert.equal(card.cd.d, '2031-07-01'); assert.equal(card.cd.t, '06:30'); assert.equal(card.cd.ts, new Date('2031-07-01T06:30:00').getTime(), 'the instant itself travels in the card');
  await p.click('#qc-pop [data-qc="ok"]'); await p.waitForSelector('#cd-live');
  assert.deepEqual(await p.$$eval('#cd-live small', a => a.map(x => x.textContent)), ['Days', 'Hours', 'Minutes', 'Seconds']);
  // Every number and every word sits inside its own box, on the narrowest phone and in the longest words.
  for (const w of [320, 360, 390, 430]) { await p.setViewportSize({ width: w, height: 844 }); await p.waitForTimeout(1300); if (process.env.SHOT) { await p.screenshot({ path: process.env.SHOT + 'cd' + w + '.png' }); console.log(await p.$eval('#cd-live', e => [e.clientWidth, e.style.cssText, [...e.children].map(d => [d.clientWidth, d.getBoundingClientRect().width, d.children[1].clientWidth])])); } assert.deepEqual(await p.$$eval('#cd-live > div', a => a.filter(d => { const b = d.getBoundingClientRect(), g = document.createRange(); return [...d.children].some(c => { g.selectNodeContents(c); const t = g.getBoundingClientRect(); return t.left < b.left + 2 || t.right > b.right - 2; }); }).map(d => d.textContent)), [], 'inside its box at ' + w); }
  await p.setViewportSize({ width: 390, height: 844 });
  const d1 = await p.$eval('#cd-live', e => e.textContent); await p.waitForTimeout(2200); assert.notEqual(await p.$eval('#cd-live', e => e.textContent), d1, 'it ticks');
  assert.ok(+(await p.$eval('#cd-live b', b => b.textContent)) > 1000, 'days to go'); assert.match(await p.textContent('#message'), /Lisbon/);
  // A day already here says so.
  await p.click('[data-qc="words"]'); await p.fill('#qc-cdd', '2020-01-01'); await p.click('#qc-pop [data-qc="ok"]'); await p.waitForTimeout(1300); assert.match(await p.textContent('#cd-live'), /Today is the day/);
  // Award: a keepsake of its own; Awards: an invitation of its own, with a date and a place already filled.
  await home(); await p.click('[data-type="card"]'); await p.waitForSelector('[data-occ="award"]'); assert.match(await p.textContent('[data-occ="award"]'), /Award/);
  await p.click('[data-occ="award"]'); await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 }); await p.waitForTimeout(1200);
  assert.match(await p.textContent('#message'), /You have earned this/); await p.click('[data-qc="words"]'); assert.match(await p.inputValue('[data-qws="0"]'), /^For always going further/);
  await home(); await p.click('[data-type="invite"]'); await p.waitForSelector('[data-kind="awards"]'); assert.match(await p.textContent('[data-kind="awards"]'), /Awards/);
  await p.click('[data-kind="awards"]'); await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 }); await p.waitForTimeout(1200);
  const inv = await p.evaluate(() => window.__studio.card()); assert.equal(inv.inv ? inv.inv.kind : inv.kind, 'awards');
  // Secret: a password is set in Words, kept only as a fingerprint, and the card is locked by it.
  await home(); await p.click('[data-type="card"]'); await p.waitForSelector('[data-occ="secret"]'); await p.click('[data-occ="secret"]');
  await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 }); await p.waitForTimeout(1200); await p.click('[data-qc="words"]'); await p.waitForSelector('#qc-pw');
  await p.fill('#qc-pw', 'ab'); await p.click('[data-qc="pwset"]'); assert.ok(await p.$('#qc-pw'), 'too short a password is not taken');
  await p.fill('#qc-pw', 'Blue lagoon 7'); await p.click('[data-qc="pwset"]'); await p.waitForTimeout(3200); await p.click('[data-qc="words"]'); await p.waitForSelector('.qc-pwset'); assert.match(await p.textContent('.qc-pwset'), /Locked/);
  const sec = await p.evaluate(() => window.__studio.card()); assert.equal(sec.occ, 'secret'); assert.ok(sec.place && sec.place.say && sec.place.say.h && sec.place.say.s, 'the lock travels in the card'); assert.ok(!JSON.stringify(sec).includes('lagoon'), 'the password itself is never in the card');
  await p.click('[data-qc="pwx"]'); await p.waitForSelector('#qc-pw'); assert.ok(!(await p.evaluate(() => window.__studio.card())).place, 'and can be taken off again');
  // Holi wears its own faith's star, as every religious keepsake does; Powder is one press away.
  await home(); await p.click('[data-type="card"]'); await p.waitForSelector('[data-occ="holi"]'); await p.click('[data-occ="holi"]');
  await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 }); await p.waitForTimeout(1200); assert.match(await p.textContent('[data-qc="fx"]'), /Hinduism/);
  assert.deepEqual(problems, [], 'no page errors');
  console.log('countdown ok');
} finally { await browser.close(); server.close(); }
