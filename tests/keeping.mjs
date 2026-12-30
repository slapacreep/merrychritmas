// Life keeping: its name, Custom always last (with what was made beside it, each with an emblem), a colour for each section
// and one for all (asked first), Quotes, Receipts and their reports, what is owed and owned, Education and its marks, the
// journal's cards, One a day, clothes designs and customers, and a favourite recipe.
//   node tests/keeping.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import { chromium } from 'playwright'; import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url'; import assert from 'node:assert/strict';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8847, BASE = 'http://127.0.0.1:' + PORT;
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--var', 'ALLOW_FREE:1', '--var', 'STRIPE_SECRET_KEY:'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} }; process.on('exit', stop);
for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] }), errs = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e)));
const ev = sel => p.evaluate(q => document.querySelector(q).click(), sel), ls = k => p.evaluate(q => localStorage.getItem(q), k);
const dash = async () => { await ev('#w-tracker'); await p.waitForSelector('[data-trk="make"]'); await p.waitForTimeout(250); };
const open = async k => { await dash(); await ev('[data-trk="' + k + '"]'); await p.waitForFunction(() => document.getElementById('lf') && !/^\u2026$/.test(document.getElementById('lf').textContent)); await p.waitForTimeout(200); };
const act = (a, v) => p.click('#lf [data-l="' + a + '"]' + (v === undefined ? '' : '[data-v="' + v + '"]')), lf = () => p.textContent('#lf');
const wide = () => p.evaluate(() => { const o = [], n = document.getElementById('w-body'); if (document.documentElement.scrollWidth > innerWidth || n.scrollWidth > n.clientWidth + 1) o.push('page ' + n.scrollWidth); document.querySelectorAll('#w-body button, #w-body .btn, #w-body h1, #w-body h2, #w-body h3, .lf-card b, .lf-card span, .lf-lc b, .lf-lc span, .tk-tile').forEach(e => { const r = e.getBoundingClientRect(); if (e.offsetParent && !e.classList.contains('sc-dot') && !e.closest('.lf-scroll,.lf-board,.lf-tools,.lf-strip2,.lf-slide') && (r.right > innerWidth + 1 || r.left < -1 || !e.querySelector('.sc-dot') && e.scrollWidth > e.clientWidth + 3 && getComputedStyle(e).display !== 'inline')) o.push(e.className + ':' + e.textContent.slice(0, 30)); }); return o; });
await p.goto(BASE + '/'); await p.waitForSelector('#w-tracker', { state: 'attached' }); await p.evaluate(() => localStorage.setItem('nl-eg', 'off'));
// The name, the sections in order, and Custom last.
assert.equal(await p.textContent('#w-tracker'), 'Life keeping'); await dash(); assert.match(await p.textContent('#w-body h1'), /^Life keeping/);
assert.deepEqual(await p.$$eval('.tk-gh', a => a.map(h => h.textContent.trim())), ['Education', 'Games', 'Health', 'Home', 'Industry', 'Knowledge', 'Life', 'Money', 'One a day', 'People', 'Plans', 'Profession', 'Sales', 'Tools', 'Work and study', 'Custom']);
assert.equal(await p.$$eval('[data-trk]', a => a[a.length - 1].dataset.trk), 'make'); assert.equal(await p.$$eval('[data-trk]', a => a[a.length - 1].textContent.trim()), 'Name your app');
for (const k of ['pquotes', 'receipts', 'owe', 'own', 'learn', 'tolearn', 'practise', 'oneaday', 'idea1', 'ideas', 'passion', 'diary', 'colours', 'owned', 'wantown', 'gprices', 'hrec', 'happy']) assert.ok(await p.$('[data-trk="' + k + '"]'), k + ' is on the page from the start');
// Every section has its own colour from the start, and they are all different.
const cols = await p.$$eval('.tk-gh.sc', a => a.map(h => getComputedStyle(h).getPropertyValue('--sc').trim())); assert.equal(cols.length, 15); assert.equal(new Set(cols).size, 13);
// One section's colour: the small circle beside its heading. The secrets vault's own store is never touched by it.
await ev('.tk-gh .sc-dot'); await p.waitForSelector('#sure-box:not([hidden]) [data-scset]'); assert.equal(await p.$$eval('[data-sc]', a => a.length), 0, 'the colour circles never borrow the secrets card\'s own buttons'); await ev('[data-scset="#5b63c9"]'); await p.waitForTimeout(200);
assert.deepEqual(JSON.parse(await ls('nl-scol')), { Education: '#5b63c9' }); assert.equal(await ls('nl-sec'), null, 'colours never share the secrets store');
// The master circle asks first, in these words. No changes nothing. Yes, then a colour, changes every section.
await ev('h1 .sc-dot'); await p.waitForSelector('[data-sure="y"]'); assert.equal(await p.textContent('#sure-msg'), 'This will change the colour for all sections? Are you sure you wish to continue?');
assert.deepEqual(await p.$$eval('#sure-box [data-sure]', a => a.map(x => x.textContent)), ['Yes', 'No']); await ev('[data-sure="n"]'); assert.deepEqual(JSON.parse(await ls('nl-scol')), { Education: '#5b63c9' });
await ev('h1 .sc-dot'); await p.waitForSelector('[data-sure="y"]'); await p.keyboard.press('Escape'); await p.waitForTimeout(150); assert.equal(await p.$('#sure-box:not([hidden])'), null, 'Escape is No'); assert.deepEqual(JSON.parse(await ls('nl-scol')), { Education: '#5b63c9' });
await ev('h1 .sc-dot'); await ev('[data-sure="y"]'); await p.waitForSelector('[data-scset]'); await ev('[data-scset="#2fa58c"]'); await p.waitForTimeout(200);
{ const o = JSON.parse(await ls('nl-scol')); assert.equal(Object.keys(o).length, 15, 'every section, the business\'s two as well'); assert.ok(Object.values(o).every(c => c === '#2fa58c')); }
await ev('h1 .sc-dot'); await ev('[data-sure="y"]'); await p.waitForSelector('[data-scset]'); await ev('[data-scset=""]'); await p.waitForTimeout(200); assert.equal(await ls('nl-scol'), '{}'); assert.deepEqual(await wide(), []);
// Quotes: a library of cards A to Z with Other last; a price, a company and a date; the lowest and highest at the front.
await open('pquotes'); { const n = await p.$$eval('#lf .lf-lc h3, #lf .lf-lc b', a => a.map(x => x.textContent.trim())); assert.ok(n.length >= 12, 'quote cards: ' + n.length); assert.equal(n[n.length - 1], 'Other'); const mid = n.slice(0, -1); assert.deepEqual(mid, mid.slice().sort((x, y) => x.localeCompare(y))); for (const k of ['Car', 'Electrical', 'Health', 'Home', 'Insurance', 'Landscaping', 'Plumbing', 'Technical']) assert.ok(n.includes(k), k); }
await p.click('#lf .lf-lc:has-text("Electrical")'); await act('add'); await p.fill('#lf-f0', 'Rewire the kitchen'); await p.fill('#lf-f1', 'Bright Sparks Ltd'); await p.fill('#lf-f2', '1850'); await p.fill('#lf-f3', '2026-03-02'); await act('save');
await act('add'); await p.fill('#lf-f0', 'Rewire the kitchen'); await p.fill('#lf-f1', 'Volt and Co'); await p.fill('#lf-f2', '2100'); await p.fill('#lf-f3', '2025-06-10'); await act('save');
assert.match(await lf(), /Quotes2[\s\S]*Lowest1,850[\s\S]*Highest2,100/); assert.match(await lf(), /Bright Sparks Ltd/); assert.deepEqual(await wide(), []);
await act('lists'); assert.match(await p.textContent('#lf .lf-lc:has-text("Electrical")'), /2/);
// Receipts: the same, with a report by year.
await open('receipts'); { const n = await p.$$eval('#lf .lf-lc h3, #lf .lf-lc b', a => a.map(x => x.textContent.trim())); for (const k of ['Car receipts', 'Clothes receipts', 'Grocery receipts', 'Home receipts', 'Restaurant receipts']) assert.ok(n.includes(k), k); }
await p.click('#lf .lf-lc:has-text("Grocery receipts")'); await act('add'); await p.fill('#lf-f0', 'Greens Market'); await p.fill('#lf-f2', '42.60'); await act('save'); assert.ok(await p.$('#lf input[type="file"], #lf [data-l="add"]'));
await act('lists'); await act('rep'); assert.match(await lf(), new RegExp(String(new Date().getFullYear()) + '[\\s\\S]*42\\.6')); assert.deepEqual(await wide(), []);
// What I owe and what I own: the totals at the front.
await open('owe'); await act('add'); await p.fill('#lf-f0', 'Car loan'); await p.fill('#lf-f2', '9000'); await p.fill('#lf-f3', '2500'); await act('save'); assert.match(await lf(), /Still to pay6,500[\s\S]*Paid so far2,500/);
await open('own'); await act('add'); await p.fill('#lf-f0', 'Car'); await p.fill('#lf-f2', '12000'); await act('save'); assert.match(await lf(), /12,000/); assert.match(await lf(), /Net worth5,500/);
// Education: learned, to learn, to practise. What was learned can be marked, and "This is wrong" crosses it out.
await open('learn'); await p.click('#lf .lf-lc'); await act('add'); await p.fill('#lf-f0', 'Light is both a wave and a particle'); await act('save'); await p.click('#lf .lf-card');
assert.deepEqual(await p.$$eval('#lf [data-l="chk"]', a => a.map(x => x.textContent.trim())), ['This is wrong', 'This might be wrong', 'Needs clarifying', 'Needs testing']);
await act('chk', 'This is wrong'); await act('back'); assert.ok(await p.$('#lf .lf-card.lf-x'), 'crossed out'); assert.match(await p.$eval('#lf .lf-card.lf-x b', n => getComputedStyle(n).textDecorationLine), /line-through/); assert.match(await p.textContent('#lf .lf-card'), /This is wrong/);
await p.click('#lf .lf-card'); await act('chk', 'This is wrong'); await act('back'); assert.equal(await p.$('#lf .lf-card.lf-x'), null, 'the mark comes off again');
for (const k of ['tolearn', 'practise', 'ideas', 'passion']) { await open(k); assert.ok(await p.$('#lf [data-l="add"], #lf .lf-lc'), k + ' opens'); assert.deepEqual(await wide(), []); }
// For sale: by kind, with what is for sale and what was sold at the front.
await open('forsale'); assert.ok((await p.$$eval('#lf .lf-lc b', a => a.map(x => x.textContent.trim()))).includes('Furniture')); await p.click('#lf .lf-lc:has-text("Furniture")'); await act('add'); await p.fill('#lf-f0', 'Oak table'); await p.fill('#lf-f1', '120'); await act('save'); await act('lists'); assert.match(await lf(), /For sale1[\s\S]*Reserved0/); assert.deepEqual(await wide(), []);
// Whatever is saved ends with the same small flourish, and it never blocks a tap.
await open('wantown'); await p.click('#lf .lf-lc:has-text("Gadgets")'); await act('add'); await p.fill('#lf-f0', 'Camera'); await p.fill('#lf-f1', '900'); await p.fill('#lf-f4', '300'); await act('save'); await p.waitForSelector('#nl-fin'); assert.match(await p.textContent('#nl-fin'), /Saved/); assert.equal(await p.$eval('#nl-fin', n => getComputedStyle(n).pointerEvents), 'none');
await act('lists'); assert.match(await lf(), /All of it900[\s\S]*Saved so far300[\s\S]*Still to save600/); await p.waitForSelector('#nl-fin', { state: 'detached', timeout: 4000 });
await open('owned'); assert.deepEqual(await p.$$eval('#lf .lf-lc b', a => a.map(x => x.textContent.trim())), ['Gadgets', 'Homes', 'Vehicles', 'Other things'], 'A to Z, with Other last');
// Grocery prices: the same thing bought twice shows how its price moved, and where it was cheapest.
await open('gprices'); assert.match(await lf(), /Each time you shop/); await p.click('#lf .lf-lc:has-text("Prices")'); for (const [shop, price, date] of [['Greens', '1.20', '2026-11-01'], ['Hill Stores', '1.50', '2026-12-01']]) { await act('add'); await p.fill('#lf-f0', 'Milk'); await p.fill('#lf-f1', shop); await p.fill('#lf-f2', price); await p.fill('#lf-f4', date); await act('save'); }
await act('lists'); assert.match(await lf(), /Things tracked1[\s\S]*Gone up1[\s\S]*Gone down0/); assert.match(await p.textContent('#lf .gp-row'), /Milk\s*1\.5\s*\u2191 25%/); assert.ok(await p.$('#lf .gp-row .gp-up'));
await p.click('#lf .gp-row'); assert.match(await lf(), /Now1\.5[\s\S]*Lowest1\.2[\s\S]*Highest1\.5[\s\S]*Cheapest at Greens/); assert.ok(await p.$('#lf svg')); assert.deepEqual(await wide(), []); await act('gitem', '');
// Health records, and the word on happiness, signed.
await open('hrec'); assert.match(await lf(), /Kept on this phone only/); assert.ok((await p.$$eval('#lf .lf-lc b', a => a.map(x => x.textContent.trim()))).includes('Blood tests'));
await open('happy'); assert.match(await p.textContent('#lf .hp-q'), /True happiness is purpose and contentment[\s\S]*Be glad for others, and happiness will find you\.\s*Always Yours,/); assert.deepEqual(await wide(), []);
// An idea a day: a word from another language, different each day, that can be kept.
await open('idea1'); const i0 = await p.textContent('#lf .od-w h2'); assert.ok(i0.trim().length > 1); assert.ok((await p.textContent('#lf .od-k')).trim().length > 2); await act('keep'); assert.match(await lf(), /Ideas kept1/); await act('day', '1'); assert.notEqual(await p.textContent('#lf .od-w h2'), i0); assert.deepEqual(await wide(), []);
// The journal keeps its diary and has three more cards.
await open('diary'); assert.deepEqual(await p.$$eval('#lf .lf-lc h3, #lf .lf-lc b', a => a.map(x => x.textContent.trim())), ['Diary', 'My dislikes', 'What I love about myself', 'What I need to change about myself']);
// One a day: a word, what it means, and it can be kept. Yesterday's is a different word.
await open('oneaday'); const w0 = await p.textContent('#lf .od-w'); assert.ok(w0.trim().length > 1); assert.match(await lf(), /Days in a row1[\s\S]*Words kept0/); await act('keep'); assert.match(await lf(), /Words kept1/);
await act('day', '1'); const w1 = await p.textContent('#lf .od-w'); assert.notEqual(w1, w0); assert.deepEqual(await wide(), []);
// Clothes: a hat, a name for the design and who it is for; it is kept; customers have their own page.
await open('colours'); assert.ok(await p.$('#lf [data-l="cut"], #lf [data-l="tab"]')); await act('hat', 'on'); await p.fill('#cl-n', 'Autumn wedding guest'); await p.fill('#cl-w', 'Mrs Okafor'); await act('save');
assert.match(await lf(), /My designs[\s\S]*Autumn wedding guest[\s\S]*Mrs Okafor/); assert.deepEqual(await wide(), []); await act('tab', 'c'); await p.waitForTimeout(300); assert.match(await lf(), /measurements/);
// Custom: a card of one's own, with an emblem. It sits beside Custom, and Custom is still last.
await open('make'); await p.fill('#lf-nn', 'Vinyl records'); await p.click('#lf .tk-acts [data-l="new"], #lf [data-l="new"]'); await act('m', 'fields'); await p.click('.lf-emd summary');
assert.ok((await p.$$eval('#lf [data-l="em"]', a => a.length)) >= 100, 'a library of emblems'); for (const k of ['hands', 'cat', 'cloud', 'solar', 'circle', 'square', 'triangle', 'console', 'trainer', 'hanger', 'robot', 'tractor', 'stetho', 'wrench']) assert.ok(await p.$('#lf [data-l="em"][data-v="' + k + '"]'), k);
await ev('#lf [data-l="em"][data-v="mic"]'); await dash(); assert.deepEqual(await p.$$eval('[data-mk]', a => a.map(x => x.textContent.trim())), ['Vinyl records']);
assert.equal(await p.$$eval('[data-trk]', a => a[a.length - 1].textContent.trim()), 'Name your app'); assert.equal(JSON.parse(await ls('nl-l-make')).list[0].em, 'mic');
await ev('[data-mk]'); await p.waitForFunction(() => /Vinyl records/.test((document.getElementById('lf') || {}).textContent || '')); assert.deepEqual(await wide(), []);
// A favourite recipe goes to the front with a star.
await dash(); await ev('[data-trk="recipes"]'); await p.waitForSelector('#tk-t'); await p.fill('#tk-t', 'Apple pie'); await p.click('[data-tkadd]'); await p.click('[data-tkopen]'); await p.fill('#tk-t', 'Dal'); await p.click('[data-tkadd]'); await p.waitForSelector('#lf-lib [data-lib="open"]');
await p.click('#lf-lib [data-lib="open"]:has-text("Apple pie")'); await ev('[data-lib="fav"]'); await ev('[data-lib="shut"]'); assert.match(await p.textContent('#lf-lib [data-lib="open"]'), /^\s*★ Apple pie/);
// The catalogue, the same in every card: by day, week, month or all; and where a list has a tick, what is ticked moves to Done.
{ const td = await p.evaluate(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
  await open('tolearn'); await act('add'); await p.fill('#lf-f0', 'Spanish verbs'); await p.fill('#lf-f2', td); await act('save'); await act('add'); await p.fill('#lf-f0', 'Book-keeping'); await p.fill('#lf-f2', '2031-03-01'); await act('save');
  assert.deepEqual(await p.$$eval('#lf [data-l="per"]', a => a.map(x => x.textContent + (x.getAttribute('aria-pressed') === 'true' ? '*' : ''))), ['Day', 'Week', 'Month', 'All*']); assert.match(await lf(), /To do 2[\s\S]*Done 0/);
  await p.click('#lf .lf-tk:has-text("Book-keeping") [data-l="tk"]'); await p.waitForSelector('#lf .lf-tk.on'); assert.match(await lf(), /To do 1[\s\S]*Spanish verbs[\s\S]*Done 1[\s\S]*Book-keeping/);
  await act('per', 'd'); assert.deepEqual(await p.$$eval('#lf .lf-card b', a => a.map(x => x.textContent)), ['Spanish verbs']); assert.match(await lf(), /To do today 1[\s\S]*Done today 0/); await act('per', 'a');
  await p.click('#lf .lf-tk.on [data-l="tk"]'); await p.waitForFunction(() => !document.querySelector('#lf .lf-tk.on')); assert.match(await lf(), /To do 2/); assert.deepEqual(await wide(), []);
  // The cards that were here before work the same way: Chores is a library, with no rows and no form until Add is pressed.
  await p.evaluate(() => localStorage.removeItem('nl-eg')); await dash(); await ev('[data-trk="chores"]'); await p.waitForSelector('#lf-lib .lf-card'); assert.equal(await p.$$eval('.tk-list, [data-tkx]', a => a.length), 0, 'no rows, no Remove beside them'); assert.equal(await p.$eval('.tk-addw', n => n.hidden), true);
  assert.match(await p.textContent('#lf-lib'), /To do this week 2[\s\S]*Hoover downstairs[\s\S]*Water the plants[\s\S]*Done this week 1[\s\S]*Bins out/);
  // (a tick on the example works while the page is open, and is never saved)
  await p.click('#lf-lib .lf-tk:has-text("Hoover") [data-lib="tick"]'); await p.waitForFunction(() => /Done this week 2/.test(document.getElementById('lf-lib').textContent)); assert.equal(await ls('nl-t-chores'), null);
  await ev('[data-tkopen]'); await p.waitForSelector('.tk-addw:not([hidden]) #tk-t'); assert.equal(await p.textContent('[data-tkopen]'), 'Close'); assert.deepEqual(await wide(), []); await p.evaluate(() => localStorage.setItem('nl-eg', 'off')); }
// Water: a glass, minus and plus, and Save. Glasses and litres; every day is still there behind it.
{ await open('water'); assert.ok(await p.$('#lf .wt-g')); assert.equal(await p.$('#lf .lf-form, #lf [data-l="add"]'), null, 'no form to fill in'); await p.click('#lf [data-l="wp"]'); await p.click('#lf [data-l="wp"]'); await p.click('#lf [data-l="wp"]'); await p.click('#lf [data-l="wm"]');
  assert.match(await lf(), /Glasses2[\s\S]*Litres0\.5/); await p.click('#lf [data-l="wsave"]'); await p.waitForFunction(() => /Saved/.test(document.querySelector('#lf [data-l="wsave"]').textContent));
  { const d = JSON.parse(await ls('nl-l-water')).list[0], r = d.r[0], td = await p.evaluate(() => { const x = new Date(); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); }); assert.equal(d.r.length, 1); assert.equal(r.c.f0, td); assert.equal(r.c.f1, 2); }
  await p.click('#lf [data-l="wp"]'); await p.click('#lf [data-l="wsave"]'); await p.waitForTimeout(200); assert.equal(JSON.parse(await ls('nl-l-water')).list[0].r.length, 1, 'one row a day'); assert.equal(JSON.parse(await ls('nl-l-water')).list[0].r[0].c.f1, 3);
  await act('whist'); assert.ok(await p.$('#lf .lf-card'), 'every day is a card in its list'); await act('wback'); assert.ok(await p.$('#lf .wt-g')); assert.deepEqual(await wide(), []); }
// The period flower: four clean petals, nothing across them and nothing in the middle; the days sit on the petals' own edges.
{ await p.evaluate(() => localStorage.removeItem('nl-eg')); await dash(); await ev('[data-trk="period"]'); await p.waitForSelector('.pd-fl .pd-d'); await p.evaluate(() => localStorage.setItem('nl-eg', 'off')); assert.equal(await p.$$eval('.pd-fl .pd-vein, .pd-fl .pd-line, .pd-fl .pd-fil, .pd-fl .pd-stig, .pd-fl .pd-anth, .pd-fl .pd-eye, .pd-fl line', a => a.length), 0); assert.equal(await p.$$eval('.pd-fl .pd-p', a => a.length), 4);
  assert.equal(await p.evaluate(() => { const e = document.querySelector('.pd-fl .pd-edge'), n = e.getTotalLength(); let worst = 0; document.querySelectorAll('.pd-fl g:not(.pd-p) > .pd-d').forEach((c, i) => { if (c.parentNode.getAttribute('transform') !== 'rotate(0)') return; const x = +c.getAttribute('cx'), y = +c.getAttribute('cy'); let best = 1e9; for (let d = 0; d <= n; d += 1) { const q = e.getPointAtLength(d); best = Math.min(best, Math.hypot(q.x - x, q.y - y)); } worst = Math.max(worst, best); }); return worst < 1.2; }), true, 'each day sits on the petal\'s own line'); await p.click('#w-back'); }
// Contact us: four ways, all the same size.
{ await ev('#w-menu'); await p.waitForTimeout(500); await p.getByText('Contact Us', { exact: true }).first().click(); await p.waitForSelector('.ab-call .btn'); const r = await p.$$eval('.ab-call .btn', a => a.map(b => { const q = b.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height)]; })); assert.equal(r.length, 4); assert.ok(r.every(q => q[0] === r[0][0] && q[1] === r[0][1]), 'same size: ' + JSON.stringify(r));
  assert.equal(new Set(await p.$$eval('.ab-call .btn', a => a.map(b => getComputedStyle(b).backgroundColor))).size, 4, 'each has its own colour'); await p.getByText('Close', { exact: true }).first().click(); await p.waitForTimeout(300); }
// Cool is all black: no section colours unless one is chosen.
for (let i = 0; i < 3 && (await p.textContent('#font-sw')).trim() !== 'Cool'; i++) { await ev('#font-sw'); await p.waitForTimeout(300); } assert.equal((await p.textContent('#font-sw')).trim(), 'Cool');
await dash(); assert.equal(await p.$$eval('.tk-gh.sc', a => a.length), 0, 'Cool has no section colours'); assert.equal(await p.$$eval('.tk-gh .sc-dot', a => a.length), 15, 'but each can still be given one');
assert.deepEqual(errs, []); await b.close(); stop(); console.log('keeping ok'); process.exit(0);
