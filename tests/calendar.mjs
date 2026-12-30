// My calendar: every occasion with its day already on it, with My people, events of the person's own and the invitations, on this phone alone.
//   node tests/calendar.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const PORT = 8897, ROOT = fileURLToPath(new URL('../public', import.meta.url));
const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 900));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB', hasTouch: true, isMobile: true }), page = await ctx.newPage(), errors = [], sent = [];
page.on('pageerror', e => errors.push(e.message)); page.on('request', r => { if (r.method() === 'POST') sent.push(r.url() + ' ' + (r.postData() || '')); });
const open = async () => { await page.goto(`http://127.0.0.1:${PORT}/`); await page.waitForSelector('[data-type="tracker"]'); await page.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); await page.waitForTimeout(600); await page.evaluate(() => document.querySelector('[data-type="tracker"]').click()); await page.waitForSelector('[data-trk="cal"]'); await page.waitForTimeout(500); await page.evaluate(() => document.querySelector('[data-trk="cal"]').click()); await page.waitForSelector('#cl-cal'); await page.waitForTimeout(500); };
const tap = async (s, w = 250) => { await page.evaluate(s => document.querySelector(s).click(), s); await page.waitForTimeout(w); };
try {
  await open();
  // 1. Nothing kept yet: the celebrations are already there; no planner and no Plans; adding someone needs a plan.
  assert.ok(await page.locator('.cl-card').count() >= 2); assert.doesNotMatch(await page.textContent('#cl-in'), /This is an example/); assert.equal(await page.locator('[data-cl="edit"]').count(), 0);
  // One event chosen: the month it falls in next, and fifty years of it.
  const RAM = ['8 February 2027', '28 January 2028', '16 January 2029', '5 January 2030', '26 December 2030'];
  assert.ok(await page.locator('#cl-evt option').count() > 40); await page.selectOption('#cl-evt', 'f:ramadan'); await page.waitForTimeout(300);
  assert.equal(await page.locator('.cl-card').count(), 1); assert.match(await page.textContent('.cl-card'), /Ramadan[\s\S]*Approximate date/); await tap('[data-cl="years"]');
  const yrs = await page.$$eval('.cl-yrs li', a => a.map(x => x.textContent)); assert.ok(yrs.length >= 45, String(yrs.length)); if (Date.now() < Date.UTC(2027, 1, 8)) RAM.forEach((d, i) => assert.match(yrs[i], new RegExp('Begins around \\w+,? ' + d)));
  // A celebration can be told of every year, and its keepsake is made ready to open on the day.
  await tap('.cl-card [data-cl="send"]'); await tap('[data-cl="auto"]', 400); assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('nl-cl-auto')).ramadan), 1); await tap('[data-cl="auto"]', 400);
  // An event of one's own is written, changed and removed on the calendar itself.
  await page.selectOption('#cl-evt', ''); await page.waitForTimeout(200); await tap('[data-cl="add"]'); await tap('[data-cl="adde"]'); await tap('[data-cl="save"]'); assert.match(await page.textContent('.cl-form'), /give it a name/);
  await page.fill('#cl-t', 'Flight <b>home</b>'); await page.fill('#cl-d', (new Date().getFullYear() + 1) + '-05-04'); await tap('[data-cl="save"]'); assert.ok((await page.$$eval('.cl-card b', a => a.map(x => x.textContent))).includes('Flight <b>home</b>'));
  await tap('.k-ev [data-cl="edit"]'); await page.fill('#cl-t', 'Flight'); await tap('[data-cl="save"]'); assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('nl-t-events')).map(x => x.t)), ['Flight']);
  await tap('.k-ev [data-cl="edit"]'); await tap('[data-cl="drop"]'); assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('nl-t-events')).length), 0);
  await tap('[data-cl="add"]'); await tap('[data-cl="addp"]', 900); assert.match(await page.textContent('#w-body h1'), /Pricing/);
  // 2. Real days: a birthday (29 February in a common year is kept on the 28th), an event and a feast, each in its own colour.
  const now = new Date(), iso = n => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  await page.evaluate(([a, b]) => { localStorage.setItem('nl-people', JSON.stringify({ people: [{ id: 'aaaaaaaa', name: 'Maya', g: '@family', dates: [{ k: 'birthday', d: '1990' + a.slice(4), adj: 0 }, { k: 'christmas', d: '', adj: 0 }] }, { id: 'bbbbbbbb', name: 'Omar<b>', g: 'Book club', dates: [{ k: 'birthday', d: '1992-02-29', adj: 0 }] }], remind: false })); localStorage.setItem('nl-t-events', JSON.stringify([{ id: 'e1', t: 'Maths exam', k: 'exam', d: b, st: [], at: 1 }])); }, [iso(0), iso(0)]);
  await open(); assert.doesNotMatch(await page.textContent('#cl-in'), /This is an example/);
  await tap(`[data-cl="day"][data-v="${iso(0)}"]`); assert.deepEqual(await page.$$eval('.cl-card .cl-tx b', a => a.map(x => x.textContent)), ['Maths exam', 'Maya']);
  assert.match(await page.textContent('.cl-card.k-bday'), new RegExp('Birthday · Age ' + (now.getFullYear() - 1990))); assert.equal(await page.locator(`[data-v="${iso(0)}"] .cl-dot`).count(), 2, 'one mark for each kind');
  // 3. Person by person, with the labels as filters; a name is only ever text.
  await tap('[data-cl="tab"][data-v="p"]'); assert.deepEqual(await page.$$eval('.cl-labs button', a => a.map(x => x.textContent)), ['All', 'Family', 'Book club']); assert.ok(await page.locator('.cl-p h2', { hasText: 'Omar<b>' }).count());
  await tap('[data-cl="lab"][data-v="Book club"]'); assert.equal(await page.locator('.cl-p').count(), 1); const next = [0, 1].map(n => now.getFullYear() + n).map(y => y + (y % 4 === 0 && (y % 100 || y % 400 === 0) ? '-02-29' : '-02-28')).find(d => d >= iso(0));
  assert.match(await page.textContent('.cl-p .cl-card'), new RegExp('\\b' + +next.slice(8) + '\\s*Feb'));
  await tap('[data-cl="tab"][data-v="m"]'); await tap('[data-cl="kind"][data-v="ev"]'); await tap(`[data-cl="day"][data-v="${iso(0)}"]`); await page.evaluate(d => { if (!document.querySelector(`[data-v="${d}"][aria-pressed="true"]`)) document.querySelector(`[data-v="${d}"]`).click(); }, iso(0)); await page.waitForTimeout(200); assert.equal(await page.locator('.cl-card.k-ev').count(), 0, 'a colour turned off hides its days');
  // 4. Send: the keepsake that matches the day, already for that person; nothing about the list has left the phone.
  await tap('.cl-card.k-bday [data-cl="send"]'); await tap('[data-cl="keep"]'); await page.waitForSelector('#qc-pager', { state: 'visible', timeout: 25000 }); await page.waitForTimeout(3000);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('nice-list-draft-7'))); assert.equal(st.occ, 'birthday'); assert.equal(st.to, 'Maya');
  assert.ok(!sent.some(x => /Maya|Omar|Maths/.test(x)), 'nothing in the calendar is sent anywhere'); assert.deepEqual(errors, []);
  console.log('calendar ok');
} finally { await browser.close(); srv.kill(); }
