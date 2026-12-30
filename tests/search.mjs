// Search: the small glass by the progress line finds any keepsake, invitation, tracker card or page, and goes there.
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8784, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const problems = [];
try {
  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true })).newPage(); await p.addInitScript(() => { try { localStorage.setItem('nl-eg', 'off'); } catch (e) {} }); p.on('pageerror', e => problems.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  // On phones of every width the buttons, Tracker among them, stay on one line.
  await p.evaluate(() => document.getElementById('w-tracker').click());
  for (const w of [430, 390, 375, 360]) { await p.setViewportSize({ width: w, height: 844 }); await p.waitForTimeout(120); const m = await p.$$eval('.w-top > *', a => a.map(e => e.getBoundingClientRect()).filter(r => r.width && r.height > 10).map(r => Math.round(r.top + r.height / 2))); assert.ok(Math.max(...m) - Math.min(...m) < 6, 'one line at ' + w + ': ' + m); }
  await p.setViewportSize({ width: 390, height: 844 }); await p.click('#w-back');
  // It sits just to the left of the progress line.
  const a = await p.$eval('#w-find', e => e.getBoundingClientRect().right), b = await p.$eval('#w-bar', e => e.getBoundingClientRect().left); assert.ok(a <= b + 1, 'the glass is left of the line');
  const find = async q => { await p.click('#w-find'); await p.waitForSelector('#find-pop.in'); await p.fill('#find-q', q); return p.$$eval('#find-list [data-find]', l => l.map(x => x.getAttribute('data-find'))); };
  // Typing narrows the list; what begins with the words comes first; accents and capitals do not matter.
  assert.deepEqual(await find('PRAY'), ['c:prayer', 'i:prayer', 't:guides', 't:prayers']);
  await p.keyboard.press('Escape'); await p.waitForFunction(() => document.getElementById('find-pop').hidden);
  assert.ok((await find('wedding')).includes('i:wedding')); assert.equal((await p.$$('#find-list [data-find]')).length >= 2, true);
  await p.fill('#find-q', 'zzzz'); assert.equal(await p.$$eval('#find-list [data-find]', l => l.length), 0); assert.match(await p.textContent('#find-list'), /Nothing here yet/);
  await p.fill('#find-q', '<img src=x onerror=window.__pwn=1>'); assert.equal(await p.evaluate(() => window.__pwn), undefined);
  // Choosing a keepsake goes to it, chosen.
  await p.fill('#find-q', 'get well'); await p.click('[data-find="c:getwell"]');
  await p.waitForFunction(() => { const b = document.querySelector('[data-occ="getwell"]'); return b && b.getAttribute('aria-pressed') === 'true'; }, null, { timeout: 8000 });
  // An invitation.
  assert.deepEqual(await find('survey'), []); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await find('picnic'); await p.click('[data-find="i:picnic"]'); await p.waitForFunction(() => { const b = document.querySelector('[data-kind="picnic"]'); return b && b.getAttribute('aria-pressed') === 'true'; }, null, { timeout: 8000 });
  // A tracker card, even one not on the dashboard yet: it is added and opened.
  await find('events'); await p.click('[data-find="t:events"]'); await p.waitForFunction(() => /Events planner/.test((document.querySelector('#w-body h1') || {}).textContent || ''), null, { timeout: 8000 });
  // Every app is on the page from the first visit, the calculator too.
  await p.click('#w-back'); await p.waitForSelector('.trk-row'); { const c = await p.$$eval('.trk-row [data-trk]', a => a.map(b => b.dataset.trk)); assert.ok(c.length >= 30 && c.includes('planner') && c.includes('gym') && c.includes('calc'), c.join()); }
  // The planner: what is written in it, and what the rest of the tracker holds for the day, in one place.
  await p.evaluate(() => { const n = new Date(), y = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0'); localStorage.setItem('nl-t-deadlines', JSON.stringify([{ id: 'x', t: 'Tax return', d: y }])); localStorage.setItem('nl-t-birthdays', JSON.stringify([{ id: 'y', t: 'Amira', dd: n.getDate(), mm: n.getMonth() }])); });
  await p.click('[data-trk="planner"]'); await p.waitForSelector('#pn-t'); assert.match(await p.textContent('.pn-list'), /Amira[\s\S]*Birthdays/); assert.match(await p.textContent('.pn-list'), /Tax return[\s\S]*Deadlines/);
  await p.fill('#pn-t', 'Tea with <b>Noor</b>'); await p.fill('#pn-h', '15:30'); await p.click('[data-pn="add"]'); await p.fill('#pn-t', 'Breakfast'); await p.fill('#pn-h', '08:00'); await p.click('[data-pn="add"]');
  assert.deepEqual(await p.$$eval('.pn-list li:not(.pn-from) b', a => a.map(b => b.textContent)), ['Breakfast', 'Tea with <b>Noor</b>'], 'in order of time, and only ever as words');
  await p.click('[data-pn="tick"]'); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('nl-t-planner')).filter(x => x.done).length), 1);
  await p.click('[data-pn="tab"][data-v="w"]'); assert.equal(await p.$$eval('.pn-wd', a => a.length), 7); await p.click('[data-pn="tab"][data-v="m"]'); assert.equal((await p.textContent('.pn-c.now i')), '4');
  await p.click('[data-pn="go"][data-v="1"]'); assert.equal(await p.$$eval('.pn-c.now', a => a.length), 0); await p.click('.pn-now'); assert.equal(await p.$$eval('.pn-list li', a => a.length), 4);
  // The meal planner keeps what is typed, and the planner shows it.
  await p.click('#w-back'); await p.click('[data-trk="meals"]'); await p.waitForSelector('.pn-wd.now'); assert.equal(await p.$$eval('[data-mld]', a => a.length), 21); await p.fill('.pn-wd.now [data-mlm="Dinner"]', 'Roast salmon'); await p.press('.pn-wd.now [data-mlm="Dinner"]', 'Tab');
  await p.click('[data-ml="7"]'); assert.equal(await p.$$eval('.pn-wd.now', a => a.length), 0); await p.click('[data-ml="-7"]'); assert.equal(await p.inputValue('.pn-wd.now [data-mlm="Dinner"]'), 'Roast salmon');
  await p.click('#w-back'); await p.click('[data-trk="planner"]'); assert.match(await p.textContent('.pn-list'), /Dinner · Roast salmon/); await p.click('#w-back');
  // Settings sits at the left where the language runs right to left, clear of the menu.
  for (const w of [390, 1200]) { await p.setViewportSize({ width: w, height: 844 }); await p.evaluate(() => { document.documentElement.dir = 'rtl'; }); await p.waitForTimeout(150); const g = await p.$eval('#w-set', e => e.getBoundingClientRect().left), m = await p.$eval('#w-menu', e => e.getBoundingClientRect().left); assert.ok(g < 60 && m > w - 120, 'mirrored at ' + w + ': ' + g + ', ' + m); await p.evaluate(() => { document.documentElement.dir = 'ltr'; }); }
  await p.setViewportSize({ width: 390, height: 844 });
  // A page; and Enter takes the first result.
  await p.click('#w-find'); await p.fill('#find-q', 'pricing'); await p.keyboard.press('Enter'); await p.waitForFunction(() => /Pricing|plan/i.test((document.querySelector('#w-body') || {}).textContent || ''), null, { timeout: 8000 });
  // Mentors: a mentor, who they are, and their teachings, kept to be read again.
  await find('mentor'); await p.click('[data-find="t:mentors"]'); await p.waitForFunction(() => /Mentors/.test((document.querySelector('#w-body h1') || {}).textContent || ''), null, { timeout: 8000 });
  await p.fill('#tk-t', 'Mr Hale'); await p.fill('#tk-x', 'My first teacher'); await p.fill('#tk-m', 'Measure twice.\nSay less.'); await p.click('[data-tkadd]');
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('nl-t-mentors'))); assert.equal(saved.length, 1); assert.equal(saved[0].m, 'Measure twice.\nSay less.');
  assert.match(await p.textContent('#w-body'), /Mr Hale/);
  // Settings: the whole tracker as one page, to download or print. It holds what was written and never the locked secrets.
  await p.evaluate(() => localStorage.setItem('nl-sec', JSON.stringify({ v: 1, c: 'LOCKEDBLOB' })));
  await p.click('#w-set'); await p.waitForSelector('[data-setout="dl"]'); assert.deepEqual(await p.$$eval('[data-setout]', l => l.map(b => b.textContent)), ['Download', 'Print']);
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }), p.click('[data-setout="dl"]')]); assert.equal(dl.suggestedFilename(), 'always-yours-tracker.html');
  const doc = (await import('node:fs')).readFileSync(await dl.path(), 'utf8'); assert.match(doc, /Mentors/); assert.match(doc, /Mr Hale/); assert.match(doc, /Measure twice\./); assert.doesNotMatch(doc, /LOCKEDBLOB|<script/);
  assert.deepEqual(problems, [], 'no page errors');
  console.log('search ok');
} finally { await browser.close(); server.close(); }
