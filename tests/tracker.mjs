// The tracker's dashboard: cards can be added and removed (with a warning, and their data goes), what is removed
// returns to the Add list, and the simple cards (birthdays, deadlines, gym, conversations, recipes) keep their lists.
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8783, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const LIFE = ['food', 'maths', 'wordsmith', 'hangman', 'moneygame', 'about', 'attended', 'boards', 'colours', 'compass', 'dictionary', 'draw', 'favs', 'guides', 'history', 'howto', 'instruments', 'job', 'learn', 'make', 'network', 'pages', 'pay', 'quotes', 'rates', 'rota', 'scanner', 'score', 'sheets', 'slides', 'taxes', 'tools', 'trails', 'work', 'shopping', 'subs', 'watch', 'water', 'mood', 'diary', 'packing', 'car', 'homeinv', 'wish', 'plants', 'baby', 'places', 'tolearn', 'practise', 'oneaday', 'pquotes', 'receipts', 'owe', 'own', 'ideas', 'passion', 'prof', 'stage', 'forsale', 'owned', 'wantown', 'gprices', 'hrec', 'happy', 'idea1'];   // (these are looked at in life.mjs)
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('nl-eg', 'off'); } catch (e) {} });
  const p = await ctx.newPage(); p.on('pageerror', e => problems.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  await p.evaluate(() => { localStorage.setItem('nl-dash', JSON.stringify(['birthdays', 'convos', 'gifts', 'goals', 'invites', 'stories'])); document.getElementById('w-tracker').click(); }); await p.waitForSelector('[data-trk]');
  const cards = () => p.$$eval('.trk-row [data-trk]', a => a.map(b => b.dataset.trk));
  assert.match(await p.textContent('.w-tag'), /Apps to help with life\. Hold on an app to remove it\. You can always bring it back\./);
  assert.deepEqual(await cards(), ['birthdays', 'convos', 'gifts', 'invites', 'stories', 'goals'], 'the first dashboard: People, then Plans, A to Z in each');
  assert.deepEqual(await p.$$eval('.tk-gh', a => a.filter(h => !h.closest('.tk-addg')).map(h => h.textContent)), ['People', 'Plans'], 'grouped under short headings; empty groups are not shown');
  assert.equal(await p.$$eval('[data-trk="people"]', a => a.length), 0, 'My people has given way to Birthdays and Important conversations');
  // Settings: a gear at the top right that is always turning.
  assert.notEqual(await p.$eval('#w-set svg', e => getComputedStyle(e).animationName), 'none', 'the gear turns');
  { const r = await p.$eval('#w-set', e => e.getBoundingClientRect().toJSON()); assert.ok(r.right > 390 - 40 && r.top < 80, 'top right'); }
  await p.click('#w-set'); assert.deepEqual(await p.$$eval('#set-pop h2', a => a.map(b => b.textContent.trim())), ['About me', 'Notifications', 'Sound', 'Storage', 'My tracker', 'How to install on my home screen']); await p.click('#w-set'); await p.waitForFunction(() => document.getElementById('set-pop').hidden, null, { timeout: 3000 });
  // Add: only what is not on the dashboard, and it leaves the list once added.
  await p.click('[data-dash="add"]');
  assert.deepEqual((await p.$$eval('[data-dashadd]', a => a.map(b => b.dataset.dashadd).filter(k => !/^b(crm|clm|docs|kit|ledger|receipts|owe|own|tax)$/.test(k)))).filter(k => !LIFE.includes(k)), ['classes', 'calm', 'diet', 'gym', 'medicine', 'medit', 'weight', 'period', 'sleep', 'chores', 'meals', 'restaurants', 'pets', 'recipes', 'books', 'prayers', 'secrets', 'legacy', 'budget', 'family', 'mentors', 'circle', 'kin', 'people', 'deadlines', 'events', 'holidays', 'routine', 'planner', 'calc']);
  assert.deepEqual((await p.$$eval('.tk-addg .tk-gh', a => a.map(h => h.textContent))).filter(g => g !== 'Industry' && g !== 'Sales'), ['Education', 'Games', 'Health', 'Home', 'Knowledge', 'Life', 'Money', 'One a day', 'People', 'Plans', 'Profession', 'Tools', 'Work and study', 'Custom'], 'Custom is always last');
  await p.click('[data-dashadd="gym"]'); await p.click('[data-dashadd="deadlines"]'); await p.click('[data-dashadd="recipes"]'); await p.click('[data-dashadd="medicine"]'); await p.click('[data-dashadd="restaurants"]'); await p.click('[data-dashadd="sleep"]'); await p.click('[data-dashadd="pets"]'); await p.click('[data-dashadd="family"]'); for (const k of ['chores', 'holidays', 'budget', 'classes']) await p.click('[data-dashadd="' + k + '"]');
  assert.equal((await cards()).length, 18); assert.deepEqual(await p.$$eval('.tk-gh', a => a.filter(h => !h.closest('.tk-addg')).map(h => h.textContent)), ['Education', 'Health', 'Home', 'Money', 'People', 'Plans']); assert.deepEqual((await p.$$eval('[data-dashadd]', a => a.map(b => b.dataset.dashadd).filter(k => !/^b(crm|clm|docs|kit|ledger|receipts|owe|own|tax)$/.test(k)))).filter(k => !LIFE.includes(k)), ['calm', 'diet', 'medit', 'weight', 'period', 'meals', 'books', 'prayers', 'secrets', 'legacy', 'mentors', 'circle', 'kin', 'people', 'events', 'routine', 'planner', 'calc']);
  // Gym: exercises to pick from or your own; a log; a table by week or month; graphs of one or all; my weight.
  await p.click('[data-trk="gym"]'); await p.waitForSelector('[data-gy="ex"]');
  assert.ok((await p.$$eval('[data-gy="ex"]', a => a.map(b => b.textContent))).includes('Squat'), 'exercises are there to pick from');
  await p.click('[data-gy="add"]'); assert.match(await p.textContent('.tk-page'), /Pick an exercise/);
  await p.fill('#gy-own', 'Kettlebell swing'); await p.click('[data-gy="exadd"]');
  assert.equal(await p.$eval('[data-gy="ex"][aria-pressed="true"]', b => b.textContent), 'Kettlebell swing', 'your own exercise is added and chosen');
  await p.fill('#gy-s', '3'); await p.fill('#gy-n', '12'); await p.fill('#gy-w', '16'); await p.keyboard.press('Enter');   // (Enter adds, as the button does)
  await p.waitForSelector('#lf-lib .lf-card'); assert.match(await p.textContent('#lf-lib'), /Gym Library[\s\S]*Kettlebell swing[\s\S]*3 \u00d7 12 \u00b7 16 kg/, 'what was done is a card in the Gym Library');
  // Food: as many meals a day as were eaten, each with its meal; the day shows its totals.
  await p.click('[data-gy="tab"][data-v="food"]'); await p.fill('#gf-t', 'Porridge with banana'); await p.fill('#gf-c', '350'); await p.fill('#gf-p', '12'); await p.click('[data-gy="fadd"]');
  await p.click('[data-gy="meal"][data-v="Lunch"]'); await p.fill('#gf-t', 'Chicken salad'); await p.fill('#gf-c', '520'); await p.fill('#gf-p', '40'); await p.click('[data-gy="fadd"]');
  assert.match(await p.textContent('.tk-list'), /870 kcal · 52 g[\s\S]*Porridge with banana[\s\S]*Breakfast[\s\S]*Chicken salad[\s\S]*Lunch/, 'two meals under one day, with the day\'s totals');
  assert.deepEqual(await p.$$eval('.tk-w b', a => a.map(b => b.textContent)), ['2', '870', '52 g']); await p.click('[data-gy="tab"][data-v="log"]');
  // A year of squats and curls, to see the table and the graphs.
  await p.evaluate(() => { const a = JSON.parse(localStorage.getItem('nl-t-gym')), d = (m) => { const x = new Date(); x.setDate(1); x.setMonth(x.getMonth() - m); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-01'; };
    for (let m = 11; m >= 0; m--) { a.push({ id: 's' + m, at: 20 - m, d: d(m), t: 'Squat', n: 5, w: 60 + (11 - m) * 5 }); a.push({ id: 'p' + m, at: 40 - m, d: d(m), t: 'Push-ups', n: 10 + (11 - m) * 2 }); } localStorage.setItem('nl-t-gym', JSON.stringify(a)); });
  await p.click('[data-gy="tab"][data-v="table"]');
  assert.deepEqual(await p.$$eval('.tk-table tbody th', a => a.map(b => b.textContent)), ['Kettlebell swing', 'Push-ups', 'Squat']);
  assert.equal(await p.$$eval('.tk-table thead th', a => a.length), 13, 'twelve months across');
  assert.deepEqual(await p.$$eval('.tk-table tbody tr:nth-child(3) td', a => [a[0].textContent, a[11].textContent]), ['60', '115'], 'the best of each month');
  assert.deepEqual(await p.$$eval('.tk-table tbody tr:nth-child(2) td', a => [a[0].textContent, a[11].textContent]), ['10', '32'], 'reps where no weight is logged');
  await p.click('[data-gy="per"][data-v="w"]'); assert.equal(await p.$$eval('.tk-table thead th', a => a.length), 13, 'or twelve weeks');
  await p.click('[data-gy="per"][data-v="m"]'); await p.click('[data-gy="tograph"]');
  assert.equal(await p.$$eval('.tk-chart polyline', a => a.length), 2, 'every exercise with a year behind it has its line'); assert.equal(await p.$$eval('.tk-keys li', a => a.length), 3, 'and its place in the key');
  assert.match(await p.textContent('.tk-keys'), /Squat\+91\.7%/);
  await p.click('[data-gy="gx"][data-v="Squat"]'); assert.equal(await p.$$eval('.tk-chart polyline', a => a.length), 1);
  assert.deepEqual(await p.$$eval('.tk-w b', a => a.map(b => b.textContent)), ['60', '115', '115', '+92%'], 'started at, current, best, change');
  // My weight: its own card under Health. The weight now, where it started, and the change since the first weigh-in; every weigh-in is a card in its library.
  await p.evaluate(() => localStorage.setItem('nl-t-gymw', JSON.stringify([{ id: 'w1', at: 1, d: '2026-10-01', w: 80 }, { id: 'w2', at: 2, d: '2026-11-15', w: 78.2 }])));
  assert.equal(await p.$('[data-gy="tab"][data-v="weight"]'), null, 'weight is no longer a tab inside Gym');
  await p.click('#w-back'); await p.waitForSelector('[data-trk="sleep"]'); if (!(await p.$('[data-dashadd="weight"]'))) await p.click('[data-dash="add"]'); await p.click('[data-dashadd="weight"]'); if (await p.getAttribute('[data-dash="add"]', 'aria-pressed') === 'true') await p.click('[data-dash="add"]');
  assert.equal(await p.$eval('[data-trk="weight"]', b => b.closest('.trk-row').previousElementSibling.textContent), 'Health'); await p.click('[data-trk="weight"]');
  await p.fill('#tkw-v', '76.5'); await p.click('[data-tkw]');
  await p.fill('#tkw-d', '2026-09-01'); await p.fill('#tkw-v', '82'); await p.click('[data-tkw]');   // (a weigh-in from before, entered with its date)
  assert.match(await p.textContent('.tk-w'), /Started at82 kg/, 'a dated weigh-in takes its place in time');
  await p.waitForSelector('#lf-lib .lf-card'); assert.equal(await p.textContent('#lf-lib h2'), 'Weight Library'); assert.equal(await p.$$eval('#lf-lib .lf-card', a => a.length), 4);
  await p.click('#lf-lib .lf-cards > :last-child'); assert.match(await p.textContent('#lf-lib .lf-open h2'), /82 kg/); await p.click('[data-lib="rm"]'); await p.click('[data-lib="rmno"]'); await p.click('[data-lib="rm"]'); await p.click('[data-lib="rmyes"]'); await p.waitForSelector('#lf-lib .lf-card');
  assert.deepEqual(await p.$$eval('.tk-w b', a => a.map(b => b.textContent)), ['76.5 kg', '80 kg', '\u22123.5 kg'], 'current, started at, change');
  assert.ok(await p.$('.tk-chart polyline'), 'a line of every weigh-in'); assert.equal(await p.$$eval('#lf-lib .lf-card', a => a.length), 3);
  await p.click('[data-tkwu="lb"]'); assert.match(await p.textContent('.tk-w b'), /lb$/); await p.click('[data-tkwu="kg"]');
  const box = await p.$eval('.tk-wadd', e => { const r = e.getBoundingClientRect(), b = e.querySelector('.btn').getBoundingClientRect(); return r.left >= 0 && b.right <= innerWidth && b.width > 30; }); assert.ok(box, 'the weight box fits the screen');
  await p.click('#w-back'); await p.waitForSelector('[data-trk="sleep"]');
  const hs = await p.$$eval('.trk-row .tk-card', a => a.map(c => Math.round(c.querySelector('button').getBoundingClientRect().height) + '@' + Math.round(c.getBoundingClientRect().top))); const rows = {}; hs.forEach(x => { const [h, t] = x.split('@'); (rows[t] = rows[t] || []).push(h); });
  assert.ok(Object.values(rows).every(r => r.every(h => h === r[0])), 'cards in a row are the same size: ' + hs.join(' '));
  // Sleep journal: slept at, woke at, dreamt about; hours worked out; averages; a graph.
  await p.click('[data-trk="sleep"]'); await p.waitForSelector('#sl-b');
  await p.fill('#sl-b', '23:30'); await p.fill('#sl-u', '07:00'); await p.click('[data-sl="q"][data-v="4"]'); await p.fill('#sl-k', '1'); await p.fill('#sl-x', 'Flying over the sea'); await p.click('[data-sl="add"]');
  assert.deepEqual(await p.$$eval('.tk-w b', a => a.slice(0, 2).map(b => b.textContent)), ['7h 30m', '7h 30m'], 'last night, and the average');
  assert.deepEqual(await p.$$eval('.tk-w b', a => a.slice(3).map(b => b.textContent)), ['23:30', '07:00', '0h 30m'], 'usual bedtime and wake time, and the debt against 8 hours');
  await p.click('[data-sl="goal"][data-v="-0.5"]'); assert.equal(await p.$$eval('.tk-w b', a => a[5].textContent), '0h 00m', 'a lower goal, no debt');
  await p.click('[data-sl="tab"][data-v="journal"]'); assert.match(await p.textContent('.tk-list'), /23:30 → 07:00 · 7h 30m · ★★★★☆[\s\S]*Times woken: 1[\s\S]*Dreamt about: Flying over the sea/);
  await p.click('[data-sl="tab"][data-v="graph"]'); assert.equal(await p.$$eval('.tk-chart rect', a => a.length), 1); assert.ok(await p.$('.tk-chart .goal'));
  await p.click('[data-sl="per"][data-v="y"]'); assert.equal(await p.$$eval('.tk-chart rect', a => a.length), 1);
  await p.click('#w-back'); await p.waitForSelector('[data-trk="birthdays"]');
  // Birthdays: grouped by month, each month in its own colour, which can be changed.
  await p.click('[data-trk="birthdays"]'); await p.waitForSelector('#tk-dd');
  await p.fill('#tk-t', 'Amira'); await p.fill('#tk-dd', '14'); await p.selectOption('#tk-mm', '0'); await p.fill('#tk-yy', '1990'); await p.click('[data-tkadd]');
  { const now = new Date(), had = now.getMonth() > 0 || now.getDate() >= 14, age = now.getFullYear() - 1990 - (had ? 0 : 1); assert.match(await p.textContent('.tk-month'), new RegExp('Amira1990 · Age ' + age), 'the year they were born, and their age today'); }
  assert.equal(await p.$$eval('[data-trk="people"]', a => a.length), 0, 'no anniversaries or Christmas here: birthdays only'); assert.match(await p.textContent('.tk-page, .w-body'), /Upcoming/);
  await p.evaluate(() => { const t = new Date(Date.now() + 3 * 864e5), a = JSON.parse(localStorage.getItem('nl-t-birthdays')); a.push({ id: 'soon', at: 9, t: 'Soon Sam', dd: t.getDate(), mm: t.getMonth(), yy: t.getFullYear() - 30 }); localStorage.setItem('nl-t-birthdays', JSON.stringify(a)); }); await p.click('#w-back'); await p.click('[data-trk="birthdays"]'); await p.waitForSelector('.tk-month');
  assert.match(await p.textContent('.tk-up'), /Soon Sam[\s\S]*Age 30/, 'who is coming up, and the age they will be'); await p.evaluate(() => { const a = JSON.parse(localStorage.getItem('nl-t-birthdays')).filter(x => x.id !== 'soon'); localStorage.setItem('nl-t-birthdays', JSON.stringify(a)); }); await p.click('#w-back'); await p.click('[data-trk="birthdays"]'); await p.waitForSelector('.tk-month');
  await p.fill('#tk-t', 'Noor'); await p.fill('#tk-dd', '3'); await p.selectOption('#tk-mm', '0'); await p.click('[data-tkadd]');
  await p.fill('#tk-t', 'Sam'); await p.fill('#tk-dd', '9'); await p.selectOption('#tk-mm', '5'); await p.click('[data-tkadd]');
  assert.equal(await p.$$eval('.tk-month', a => a.length), 2);
  const jan = await p.$eval('[data-tkm="0"]', b => getComputedStyle(b).backgroundColor), jun = await p.$eval('[data-tkm="5"]', b => getComputedStyle(b).backgroundColor);
  assert.notEqual(jan, jun, 'each month has its own colour');
  assert.deepEqual(await p.$$eval('.tk-month:has([data-tkm="0"]) b', a => a.map(b => b.textContent)), ['Noor', 'Amira'], 'in date order within the month');
  assert.equal(await p.$$eval('.tk-sw, .tk-colr, [data-tkcol]', a => a.length), 0, 'there is no colour to choose');
  await p.click('.tk-month [data-tkx]'); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('nl-t-birthdays')).length), 2);
  await p.click('#w-back'); await p.waitForSelector('[data-trk="deadlines"]');
  // Medicine: what, how much and when. Restaurants: where, and what to order.
  await p.click('[data-trk="medicine"]'); await p.waitForSelector('#tk-m'); await p.fill('#tk-t', 'Vitamin D'); await p.fill('#tk-x', '1 tablet'); await p.fill('#tk-m', 'With breakfast'); await p.click('[data-tkadd]');
  await p.waitForSelector('#lf-lib .lf-card'); assert.equal(await p.$$eval('.tk-list', a => a.length), 0, 'a library of cards, no rows'); assert.match(await p.textContent('#lf-lib'), /To do today 1[\s\S]*Vitamin D[\s\S]*1 tablet[\s\S]*With breakfast/); assert.equal(await p.$eval('.tk-addw', n => n.hidden), true, 'the form closes behind Add');
  assert.ok(await p.$('#tk-t + label.tk-phb #tk-file'), 'the photo sits right under the medicine\'s name');
  await p.click('#lf-lib [data-lib="tick"]'); await p.waitForSelector('#lf-lib .lf-tk.on'); assert.equal(await p.$eval('#lf-lib .lf-tk.on [data-lib="tick"]', b => b.getAttribute('aria-pressed') + b.textContent), 'true\u2713 Taken today'); assert.match(await p.textContent('#lf-lib'), /To do today 0[\s\S]*Done today 1/); await p.click('#w-back'); await p.waitForSelector('[data-trk="restaurants"]');
  await p.click('[data-trk="restaurants"]'); await p.waitForSelector('#tk-m'); await p.fill('#tk-t', 'Dishoom'); await p.fill('#tk-x', 'Covent Garden'); await p.fill('#tk-m', 'Black daal'); await p.click('[data-tkadd]');
  await p.waitForSelector('#lf-lib .lf-card'); assert.match(await p.textContent('#lf-lib'), /Dishoom[\s\S]*Covent Garden[\s\S]*Black daal/); assert.equal(await p.$$eval('#lf-lib [data-lib="per"]', a => a.length), 0, 'nothing dated: no day, week or month to choose'); await p.click('#w-back'); await p.waitForSelector('[data-trk="deadlines"]');
  // Pet tracker: a pet; its vet visits with the vet's notes and the next visit; its weight; its foods.
  await p.click('[data-trk="pets"]'); await p.waitForSelector('#pt-name'); await p.fill('#pt-name', 'Milo'); await p.click('[data-pt="petadd"]');
  await p.fill('#pt-r', 'Vaccination'); await p.fill('#pt-x', 'Booster given. Keep him calm today.'); await p.fill('#pt-nx', '2031-06-01'); await p.click('[data-pt="vadd"]');
  assert.match(await p.textContent('.tk-w'), /Next visit/); assert.match(await p.textContent('.tk-list'), /Vaccination[\s\S]*Booster given[\s\S]*Next visit/);
  await p.click('[data-pt="tab"][data-v="w"]'); await p.fill('#pt-w', '12'); await p.click('[data-pt="wadd"]'); await p.fill('#pt-w', '12.6'); await p.click('[data-pt="wadd"]');
  assert.deepEqual(await p.$$eval('.tk-w b', a => a.map(b => b.textContent)), ['12.6 kg', '12 kg', '+0.6 kg']); assert.ok(await p.$('.tk-chart polyline'));
  await p.click('[data-pt="tab"][data-v="f"]'); await p.fill('#pt-f', 'Salmon kibble'); await p.fill('#pt-fx', 'Twice a day'); await p.click('[data-pt="fadd"]'); assert.match(await p.textContent('.tk-list'), /Salmon kibble[\s\S]*Twice a day/);
  await p.fill('#pt-name', 'Luna'); await p.click('[data-pt="petadd"]'); await p.click('[data-pt="tab"][data-v="f"]'); assert.equal(await p.$$eval('.tk-list', a => a.length), 0, 'each pet has its own');
  await p.click('#w-back'); await p.waitForSelector('[data-trk="deadlines"]');
  // Family tree: people with their dates, each child on a branch from its parent; a tree to follow.
  await p.click('[data-trk="family"]'); await p.waitForSelector('#fm-t');
  await p.fill('#fm-t', 'Ibrahim Khan'); await p.fill('#fm-b', '1932-03-04'); await p.fill('#fm-dd', '2010-08-11'); await p.click('[data-fm="add"]');
  // With people on the tree, a relative is added to whoever is chosen: partner, child, sibling, parent.
  assert.deepEqual(await p.$$eval('[data-fm="rel"]', a => a.map(b => b.textContent)), ['Parent', 'Partner', 'Child', 'Sibling']);
  await p.click('[data-fm="rel"][data-v="partner"]'); await p.fill('#fm-t', 'Amina'); await p.click('[data-fm="add"]');
  await p.click('[data-fm="rel"][data-v="child"]'); await p.fill('#fm-t', 'Yusuf'); await p.fill('#fm-b', '1958-05-01'); await p.click('[data-fm="add"]');
  await p.click('[data-fm="rel"][data-v="child"]'); await p.fill('#fm-t', 'Fatima'); await p.fill('#fm-b', '1961-09-12'); await p.click('[data-fm="add"]');
  assert.equal(await p.$$eval('.fam-p', a => a.length), 4); assert.equal(await p.$$eval('.fam-wed', a => a.length), 1, 'partners are joined');
  { const f = await p.evaluate(() => JSON.parse(localStorage.getItem('nl-t-family'))), id = n => f.find(x => x.t === n).id; assert.equal(f.find(x => x.t === 'Amina').sp, id('Ibrahim Khan')); assert.deepEqual([f.find(x => x.t === 'Yusuf').par, f.find(x => x.t === 'Yusuf').par2], [id('Ibrahim Khan'), id('Amina')], 'a child belongs to both partners'); }
  { const y = n => p.$eval('.fam-p[aria-label="' + n + '"] .fam-box', r => +r.getAttribute('y')), x = n => p.$eval('.fam-p[aria-label="' + n + '"] .fam-box', r => +r.getAttribute('x')); assert.equal(await y('Ibrahim Khan'), await y('Amina'), 'partners share a row'); assert.ok(await y('Yusuf') > await y('Amina'), 'children are a row below'); assert.equal(await y('Yusuf'), await y('Fatima')); assert.ok(await x('Yusuf') < await x('Fatima'), 'the elder first'); }
  await p.click('.fam-p[aria-label="Yusuf"]'); await p.click('[data-fm="rel"][data-v="sibling"]'); await p.fill('#fm-t', 'Zara'); await p.click('[data-fm="add"]');
  { const f = await p.evaluate(() => JSON.parse(localStorage.getItem('nl-t-family'))), z = f.find(x => x.t === 'Zara'), y = f.find(x => x.t === 'Yusuf'); assert.deepEqual([z.par, z.par2], [y.par, y.par2], 'a sibling has the same parents'); }
  await p.click('.fam-p[aria-label="Amina"]'); await p.click('[data-fm="rel"][data-v="parent"]'); await p.fill('#fm-t', 'Halima'); await p.click('[data-fm="add"]');
  assert.ok(await p.$eval('.fam-p[aria-label="Halima"] .fam-box', r => +r.getAttribute('y')) < await p.$eval('.fam-p[aria-label="Amina"] .fam-box', r => +r.getAttribute('y')), 'a parent is a row above');
  // Each card keeps the colour it is given.
  await p.click('.fam-p[aria-label="Zara"]'); await p.reload(); await p.waitForSelector('[data-type="card"]', { state: 'attached' }); await p.evaluate(() => document.getElementById('w-tracker').click()); await p.click('[data-trk="family"]'); await p.waitForSelector('.fam-p');
  // One ink, and names set whole: every name's lines join up to the name itself, and none is wider than its card.
  assert.equal(await p.$$eval('[data-fm="col"], .fam-sw', a => a.length), 0);
  for (const g of await p.$$eval('.fam-p', a => a.map(e => ({ n: e.getAttribute('aria-label'), t: [...e.querySelectorAll('.fam-name')].map(x => x.textContent).join(' '), w: Math.max(...[...e.querySelectorAll('text')].map(x => x.getBBox().width)), b: +e.querySelector('.fam-box').getAttribute('width') })))) { assert.equal(g.t, g.n); assert.ok(g.w <= g.b - 12, g.n + ' fits its card'); }
  await p.click('.fam-p[aria-label="Ibrahim Khan"]'); assert.match(await p.textContent('.fam-card'), /Ibrahim Khan[\s\S]*Born[\s\S]*1932[\s\S]*Died[\s\S]*2010[\s\S]*Amina/);
  await p.click('#w-back'); await p.waitForSelector('[data-trk="deadlines"]');
  // Chores: who and how often, ticked when done today. Holidays: where and when, with the days to go.
  await p.click('[data-trk="chores"]'); await p.waitForSelector('#tk-m'); assert.deepEqual(await p.$$eval('#tk-m option', a => a.map(o => o.textContent)), ['Every day', 'Every week', 'Every month', 'Once']); await p.fill('#tk-t', 'Bins out'); await p.fill('#tk-x', 'Zain'); await p.selectOption('#tk-m', 'Every week'); await p.click('[data-tkadd]');
  // A library of cards: to do and done, by day, week or month. Ticked, a card moves to Done (and back when the tick is taken off).
  await p.waitForSelector('#lf-lib .lf-card'); assert.equal(await p.$$eval('.tk-list', a => a.length), 0); assert.deepEqual(await p.$$eval('#lf-lib [data-lib="per"]', a => a.map(b => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : ''))), ['Day', 'Week*', 'Month', 'All']);
  assert.match(await p.textContent('#lf-lib'), /To do this week 1[\s\S]*Bins out[\s\S]*Zain · Every week[\s\S]*Done this week 0/);
  await p.click('[data-tkopen]'); await p.fill('#tk-t', 'Water the plants'); await p.selectOption('#tk-m', 'Every day'); await p.click('[data-tkadd]'); await p.click('[data-tkopen]'); await p.fill('#tk-t', 'Clean the oven'); await p.selectOption('#tk-m', 'Every month'); await p.click('[data-tkadd]'); await p.waitForFunction(() => /To do this week 2/.test(document.getElementById('lf-lib').textContent));
  await p.click('#lf-lib [data-lib="per"][data-v="d"]'); assert.deepEqual(await p.$$eval('#lf-lib .lf-card b', a => a.map(b => b.textContent)), ['Water the plants'], 'by the day: only what is daily');
  await p.click('#lf-lib [data-lib="per"][data-v="m"]'); assert.deepEqual(await p.$$eval('#lf-lib .lf-card b', a => a.map(b => b.textContent)), ['Bins out', 'Clean the oven', 'Water the plants'], 'by the month: everything');
  await p.click('#lf-lib .lf-tk:has-text("Bins out") [data-lib="tick"]'); await p.waitForSelector('#lf-lib .lf-tk.on'); assert.match(await p.textContent('#lf-lib'), /To do this month 2[\s\S]*Done this month 1[\s\S]*Bins out/); assert.equal(await p.textContent('#lf-lib .lf-tk.on [data-lib="tick"]'), '\u2713 Done');
  assert.equal(await p.evaluate(() => { const x = JSON.parse(localStorage.getItem('nl-t-chores')).find(c => c.t === 'Bins out'), d = new Date(), t = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); return x.tk === t && x.log.join() === t; }), true);
  await p.click('#lf-lib .lf-tk.on [data-lib="tick"]'); await p.waitForFunction(() => /To do this month 3/.test(document.getElementById('lf-lib').textContent)); assert.equal(await p.$$eval('#lf-lib .lf-tk.on', a => a.length), 0);
  await p.reload(); await p.waitForSelector('[data-type="card"]', { state: 'attached' }); await p.evaluate(() => document.getElementById('w-tracker').click()); await p.waitForSelector('[data-trk="chores"]'); await p.click('[data-trk="chores"]'); await p.waitForSelector('#lf-lib .lf-card'); assert.equal(await p.$eval('#lf-lib [data-lib="per"][aria-pressed="true"]', b => b.textContent), 'Month', 'the view chosen is remembered'); await p.click('#w-back'); await p.waitForSelector('[data-trk="holidays"]');
  await p.click('[data-trk="holidays"]'); await p.waitForSelector('#tk-d2'); await p.fill('#tk-t', 'Lisbon'); await p.fill('#tk-d', '2031-07-01'); await p.fill('#tk-d2', '2031-07-08'); await p.click('[data-tkadd]');
  await p.waitForSelector('#lf-lib .lf-card'); assert.match(await p.textContent('#lf-lib'), /Lisbon[\s\S]*2031/); await p.click('#lf-lib [data-lib="per"][data-v="m"]'); assert.equal(await p.$$eval('#lf-lib .lf-card', a => a.length), 0, 'not this month'); await p.click('#lf-lib [data-lib="per"][data-v="a"]'); assert.equal(await p.$$eval('#lf-lib .lf-card', a => a.length), 1); await p.click('#w-back'); await p.waitForSelector('[data-trk="budget"]');
  // Budget: income and spending by category, and what is left for the month.
  await p.click('[data-trk="budget"]'); await p.waitForSelector('#bd-a'); await p.click('[data-bd="kind"][data-v="in"]'); await p.fill('#bd-a', '2000'); await p.fill('#bd-t', 'Salary'); await p.click('[data-bd="add"]');
  await p.click('[data-bd="kind"][data-v="out"]'); await p.click('[data-bd="cat"][data-v="Bills"]'); await p.fill('#bd-a', '650.5'); await p.click('[data-bd="add"]');
  assert.deepEqual(await p.$$eval('.tk-w b', a => a.map(b => b.textContent.replace(/[^0-9.]/g, ''))), ['2000', '650.50', '1349.50'], 'income, spent, left'); assert.match(await p.textContent('.bud-cats'), /Bills/);
  await p.click('[data-bd="tab"][data-v="g"]'); assert.equal(await p.$$eval('.tk-chart', a => a.length), 2); await p.click('#w-back'); await p.waitForSelector('[data-trk="classes"]');
  // Classes: a timetable by weekday, and assignments with due dates that can be ticked done.
  await p.click('[data-trk="classes"]'); await p.waitForSelector('#cl-t'); await p.click('[data-cl="day"][data-v="2"]'); await p.fill('#cl-t', 'Maths'); await p.fill('#cl-st', '11:00'); await p.fill('#cl-x', 'Room 4'); await p.click('[data-cl="add"]');
  assert.match(await p.textContent('.tk-list'), /11:00[\s\S]*Maths[\s\S]*Room 4/); await p.click('[data-cl="day"][data-v="3"]'); assert.equal(await p.$$eval('.tk-list', a => a.length), 0, 'each day has its own classes');
  await p.click('[data-cl="tab"][data-v="w"]'); await p.fill('#cw-t', 'Essay'); await p.fill('#cw-c', 'History'); await p.fill('#cw-d', '2031-03-01'); await p.click('[data-cl="wadd"]');
  assert.deepEqual(await p.$$eval('.tk-w b', a => a.map(b => b.textContent)), ['1', '0', '0']); await p.click('[data-cl="done"]'); assert.deepEqual(await p.$$eval('.tk-w b', a => a.map(b => b.textContent)), ['0', '0', '1']);
  await p.click('#w-back'); await p.waitForSelector('[data-trk="deadlines"]');
  // Deadlines need a date.
  await p.click('[data-trk="deadlines"]'); await p.waitForSelector('#tk-d');
  await p.fill('#tk-t', 'Tax return'); await p.click('[data-tkadd]'); assert.equal(await p.$$eval('#lf-lib .lf-card', a => a.length), 0);
  await p.fill('#tk-d', '2031-01-31'); await p.click('[data-tkadd]'); await p.waitForSelector('#lf-lib .lf-card'); assert.match(await p.textContent('#lf-lib'), /To do 1[\s\S]*Tax return[\s\S]*Done 0/); await p.click('#lf-lib [data-lib="per"][data-v="w"]'); assert.equal(await p.$$eval('#lf-lib .lf-card', a => a.length), 0, 'not due this week'); await p.click('#lf-lib [data-lib="per"][data-v="a"]'); await p.click('#lf-lib [data-lib="tick"]'); await p.waitForSelector('#lf-lib .lf-tk.on'); assert.match(await p.textContent('#lf-lib'), /To do 0[\s\S]*Done 1[\s\S]*Tax return/); assert.equal(await p.evaluate(() => { const x = JSON.parse(localStorage.getItem('nl-t-deadlines'))[0]; return x.done === 1 && /^\d{4}-\d\d-\d\d$/.test(x.dn); }), true);
  await p.click('#w-back'); await p.waitForSelector('[data-trk="goals"]');
  // A goal and an accomplishment can each be removed.
  await p.click('[data-trk="goals"]'); await p.waitForSelector('#gl-t'); await p.fill('#gl-t', 'Run 5k'); await p.click('#gl-save');
  await p.waitForSelector('[data-glx]'); assert.match(await p.textContent('[data-glx]'), /Remove/); await p.click('[data-glx]'); assert.equal(await p.$$eval('[data-glx]', a => a.length), 0);
  await p.click('#w-back'); await p.waitForSelector('[data-trk="gym"]');
  // Remove: the cards wobble with a minus; a warning; Back keeps it, Continue takes it off and deletes its data.
  await p.click('[data-dash="rm"]');
  assert.ok(await p.$('.trk-row.wob'), 'the cards wobble'); assert.equal(await p.$$eval('.tk-minus', a => a.length), 19);
  await p.click('[data-trk="gym"]', { force: true }); assert.ok(await p.$('.trk-row.wob'), 'a card does not open while removing');
  await p.click('[data-dashrm="gym"]', { force: true }); assert.match(await p.textContent('.tk-ask'), /Removing this will delete all its data/);
  assert.deepEqual(await p.$$eval('.tk-ask .btn', a => a.map(b => b.textContent)), ['Continue', 'Back']);
  await p.click('[data-dash="no"]'); assert.ok((await cards()).includes('gym'));
  await p.click('[data-dashrm="gym"]', { force: true }); await p.click('[data-dash="yes"]');
  assert.ok(!(await cards()).includes('gym')); assert.equal(await p.evaluate(() => localStorage.getItem('nl-t-gym')), null, 'its data is gone'); assert.equal(await p.evaluate(() => localStorage.getItem('nl-gym-ex')), null); assert.ok(await p.evaluate(() => localStorage.getItem('nl-t-gymw')), 'weight is its own card now, and stays');
  await p.click('[data-dash="rm"]'); await p.click('[data-dash="add"]');
  assert.deepEqual((await p.$$eval('[data-dashadd]', a => a.map(b => b.dataset.dashadd).filter(k => !/^b(crm|clm|docs|kit|ledger|receipts|owe|own|tax)$/.test(k)))).filter(k => !LIFE.includes(k)), ['calm', 'diet', 'gym', 'medit', 'period', 'meals', 'books', 'prayers', 'secrets', 'legacy', 'mentors', 'circle', 'kin', 'people', 'events', 'routine', 'planner', 'calc'], 'what is removed returns to the Add list');
  await p.reload(); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); await p.evaluate(() => document.getElementById('w-tracker').click()); await p.waitForSelector('[data-trk]');
  assert.equal((await cards()).length, 18, 'the dashboard is remembered');
  assert.deepEqual(problems, [], 'no page errors');
  console.log('tracker ok');
} finally { await browser.close(); server.close(); }
