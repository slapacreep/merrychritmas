// The tracker's dashboard: cards can be added and removed (with a warning, and their data goes), what is removed
// returns to the Add list, and the simple cards (birthdays, deadlines, gym, conversations, recipes) keep their lists.
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8787, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('nl-eg', 'off'); } catch (e) {} });
  const p = await ctx.newPage(); p.on('pageerror', e => problems.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  await p.evaluate(() => localStorage.setItem('nl-dash', JSON.stringify(['birthdays', 'routine'])));
  await p.evaluate(() => document.getElementById('w-tracker').click()); await p.waitForSelector('[data-trk="routine"]');
  await p.waitForSelector('#w-tracker[aria-current="true"]'); // the Tracker button shows we are in the tracker
  { const on = await p.$eval('#w-tracker', b => getComputedStyle(b).borderTopColor), off = await p.$eval('#w-biz', b => getComputedStyle(b).borderTopColor); assert.notEqual(on, off, 'the chosen button has the darker edge'); }
  await p.click('[data-trk="routine"]'); await p.waitForSelector('[data-rt="tab"]');
  assert.match(await p.textContent('h1'), /My routine/); assert.deepEqual(await p.$$eval('.rt-who .w-pick', a => a.map(b => b.textContent)), ['Me']);
  // Nothing yet: Add leads to Edit. A step needs what and when; Enter adds it.
  await p.click('.tk-acts [data-rt="tab"]'); await p.waitForSelector('#rt-t');
  await p.fill('#rt-t', 'Stretch'); await p.click('[data-rt="add"]'); assert.equal(await p.$$eval('.tk-list li', a => a.length), 0, 'no time, no step');
  await p.fill('#rt-h', '00:00'); await p.press('#rt-t', 'Enter'); await p.waitForSelector('.tk-list li');
  await p.fill('#rt-t', 'Read'); await p.fill('#rt-h', '23:59'); await p.click('[data-rt="add"]');
  await p.fill('#rt-t', 'Lunch'); await p.fill('#rt-h', '13:00'); await p.click('[data-rt="days"][data-v="wk"]'); assert.equal(await p.inputValue('#rt-t'), 'Lunch', 'choosing days keeps what was typed'); await p.click('[data-rt="add"]');
  assert.deepEqual(await p.$$eval('.tk-list li b', a => a.map(b => b.textContent)), ['Stretch', 'Lunch', 'Read'], 'in time order');
  assert.match(await p.textContent('.tk-list'), /Every day[\s\S]*Weekdays/);
  // Picked days, then change a step.
  await p.click('[data-rt="ed"] >> nth=1'); assert.equal(await p.inputValue('#rt-t'), 'Lunch'); await p.fill('#rt-t', 'Lunch out'); await p.click('[data-rt="days"][data-v=""]'); await p.click('[data-rt="dow"][data-v="' + new Date().getDay() + '"]'); await p.click('[data-rt="add"]');
  assert.deepEqual(await p.$$eval('.tk-list li b', a => a.map(b => b.textContent)), ['Stretch', 'Lunch out', 'Read']);
  // Today: time order under Morning, Afternoon, Evening; Now and Next; a tap ticks off.
  await p.click('.tk-tabs [data-v="t"]'); await p.waitForSelector('.rt-li');
  assert.deepEqual(await p.$$eval('.tk-page h2', a => a.map(h => h.textContent)), ['Morning', 'Afternoon', 'Evening']);
  assert.match(await p.textContent('#rt-now'), /Now/); assert.match(await p.textContent('#rt-now'), /Next/);
  assert.match(await p.textContent('.tk-page'), /Done0 \/ 3/);
  for (let i = 0; i < 3; i++) await p.click('.rt-tick[aria-pressed="false"]');
  assert.match(await p.textContent('.tk-page'), /Done3 \/ 3/); assert.match(await p.textContent('.tk-page'), /Days in a row1/, 'a full day counts');
  await p.click('.rt-tick >> nth=0'); assert.match(await p.textContent('.tk-page'), /Done2 \/ 3/); assert.match(await p.textContent('.tk-page'), /Days in a row0/);
  // A new day starts clean.
  await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('nl-rt-done')); o.d = '2020-01-01'; localStorage.setItem('nl-rt-done', JSON.stringify(o)); }); await p.click('.tk-tabs [data-v="t"]');
  assert.match(await p.textContent('.tk-page'), /Done0 \/ 3/, 'ticks start again each day');
  // Per person: each has their own routine; removing one asks first.
  await p.click('.tk-tabs [data-v="e"]'); await p.fill('#rt-p', 'Noor'); await p.press('#rt-p', 'Enter'); await p.waitForSelector('.rt-who [data-v="Noor"][aria-pressed="true"]');
  assert.equal(await p.$$eval('.tk-list li', a => a.length), 0, 'a new person starts empty');
  await p.fill('#rt-t', 'School'); await p.fill('#rt-h', '08:30'); await p.click('[data-rt="add"]'); assert.deepEqual(await p.$$eval('.tk-list li b', a => a.map(b => b.textContent)), ['School']);
  await p.click('.rt-who [data-v=""]'); assert.equal(await p.$$eval('.tk-list li', a => a.length), 3);
  await p.click('.rt-who [data-v="Noor"]'); await p.click('[data-rt="prm"]'); assert.match(await p.textContent('.tk-page'), /Removing this will delete all its data/); await p.click('[data-rt="pyes"]');
  assert.deepEqual(await p.$$eval('.rt-who .w-pick', a => a.map(b => b.textContent)), ['Me']); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('nl-t-routine')).length), 3);
  await p.click('[data-rt="rm"] >> nth=0'); assert.equal(await p.$$eval('.tk-list li', a => a.length), 2);
  // In another language.
  await p.selectOption('#w-lang', 'fr'); await p.waitForFunction(() => /Ma routine/.test(document.querySelector('h1').textContent), null, { timeout: 20000 }); assert.match(await p.textContent('.tk-page'), /Modifier|Aujourd/);
  assert.deepEqual(problems, [], 'no page errors');
  console.log('routine ok');
} finally { await browser.close(); server.close(); }
