// My profession and My stage of life: the search finds a job by the word people use, each job opens its own kit of cards
// and tools, the tools do their sums, what is written is kept when the job changes, and nothing runs outside its box.
//   node tests/prof.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import { chromium } from 'playwright'; import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url'; import assert from 'node:assert/strict';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8849, BASE = 'http://127.0.0.1:' + PORT;
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--var', 'ALLOW_FREE:1', '--var', 'STRIPE_SECRET_KEY:'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} }; process.on('exit', stop);
for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] }), errs = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e)));
const ev = sel => p.evaluate(q => document.querySelector(q).click(), sel), ls = k => p.evaluate(q => localStorage.getItem(q), k);
const dash = async () => { await ev('#w-tracker'); await p.waitForSelector('[data-trk="make"]'); await p.waitForTimeout(250); };
const open = async k => { await dash(); await ev('[data-trk="' + k + '"]'); await p.waitForFunction(() => document.getElementById('lf') && !/^\u2026$/.test(document.getElementById('lf').textContent)); await p.waitForTimeout(200); };
const act = (a, v) => p.click('#lf [data-l="' + a + '"]' + (v === undefined ? '' : '[data-v="' + v + '"]')), lf = () => p.textContent('#lf');
const cards = () => p.$$eval('#lf .lf-lc b', a => a.map(x => x.textContent.trim()));
const wide = () => p.evaluate(() => { const o = [], n = document.getElementById('w-body'); if (document.documentElement.scrollWidth > innerWidth || n.scrollWidth > n.clientWidth + 1) o.push('page ' + n.scrollWidth); document.querySelectorAll('#w-body button, #w-body .btn, #w-body h1, #w-body h2, #w-body h3, .lf-card b, .lf-card span, .pf-out dt, .pf-out dd').forEach(e => { const r = e.getBoundingClientRect(); if (e.offsetParent && !e.classList.contains('sc-dot') && !e.closest('.lf-scroll,.lf-board') && (r.right > innerWidth + 1 || r.left < -1 || !e.querySelector('.sc-dot') && e.scrollWidth > e.clientWidth + 3 && getComputedStyle(e).display !== 'inline')) o.push(e.className + ':' + e.textContent.slice(0, 30)); }); return o; });
await p.goto(BASE + '/'); await p.waitForSelector('#w-tracker', { state: 'attached' }); await p.evaluate(() => localStorage.setItem('nl-eg', 'off'));
// The section and its card.
await dash(); assert.ok((await p.$$eval('.tk-gh', a => a.map(h => h.textContent.trim()))).includes('Profession')); assert.equal((await p.textContent('[data-trk="prof"]')).trim(), 'My profession');
// Over a thousand kinds of work, found by the word people really use.
await open('prof'); const ph = await p.getAttribute('#pf-q', 'placeholder'), nJobs = +ph.replace(/\D/g, ''); assert.ok(nJobs >= 1000, ph);
assert.ok((await p.$$eval('#lf .lf-lc', a => a.length)) >= 28, 'the families of work'); assert.deepEqual(await wide(), []);
await p.fill('#pf-q', 'policeman'); await p.waitForSelector('#lf .pf-job'); assert.equal(await p.$eval('#lf .pf-job b', n => n.textContent), 'Police officer'); assert.equal(await p.evaluate(() => document.activeElement.id), 'pf-q', 'typing is never interrupted');
await p.fill('#pf-q', 'fireman'); assert.equal(await p.$eval('#lf .pf-job b', n => n.textContent), 'Firefighter');
await p.fill('#pf-q', 'zzzz'); assert.match(await lf(), /Nothing by that name yet/); assert.equal(await p.inputValue('#pf-n'), 'zzzz');
await p.fill('#pf-q', 'police'); await p.click('#lf .pf-job:has-text("Police officer")'); await p.waitForSelector('#lf .pf-me');
// The police officer's own kit: the job's cards, the family's, and everyone's; and the tools of the work.
assert.match(await p.textContent('#lf .pf-me'), /Police officer\s*Emergency services/); let c = await cards();
for (const n of ['Patrol plans', 'Pocket-book reminders', 'Incidents I attended', 'Court and hearing dates', 'Powers, laws and procedures', 'Fitness tests', 'Certificates and training', 'Shifts and overtime', 'Wins and praise']) assert.ok(c.includes(n), n);
assert.ok(c.length >= 20, 'cards: ' + c.length); assert.deepEqual(c, c.slice().sort((x, y) => x.localeCompare(y)), 'A to Z'); assert.match(await lf(), /Keep names and personal details out/);
assert.ok((await p.$$eval('#lf .lf-lc svg', a => a.length)) >= c.length - 2, 'each card has its emblem'); assert.deepEqual(await wide(), []);
const tools = await p.$$eval('#lf .pf-tools button', a => a.map(x => x.textContent.trim())); assert.ok(tools.includes('Speed, distance and time') && tools.includes('Hours and pay'), tools.join());
await act('ptool', 'speed'); await p.fill('#pt-d', '30'); await p.fill('#pt-m', '30'); assert.match(await p.textContent('#pt-out'), /Speed \(km an hour\)60/); assert.equal(await p.evaluate(() => document.activeElement.id), 'pt-m'); assert.deepEqual(await wide(), []); await act('ptool', '');
// A card is written in, and the page comes back to the kit.
await p.click('#lf .lf-lc:has-text("Patrol plans")'); await act('add'); await p.fill('#lf-f0', 'Market square'); await p.fill('#lf-f2', 'Be seen at closing time'); await act('save'); assert.match(await lf(), /Market square/); assert.equal(await p.$('#lf .pf-me'), null, 'inside a card, only the card');
await act('lists'); await p.waitForSelector('#lf .pf-me'); assert.match(await p.textContent('#lf .lf-lc:has-text("Patrol plans")'), /1 entry/);
assert.equal(JSON.parse(await ls('nl-l-prof')).job, 'Police officer'); assert.ok(JSON.parse(await ls('nl-l-pf-emergency')).list.some(l => l.n === 'Patrol plans' && l.r.length === 1));
// Another job: its own cards and sums. The first is one tap away, with everything still in it.
await act('pchange'); await p.fill('#pf-q', 'sparky'); await p.click('#lf .pf-job:has-text("Electrician")'); await p.waitForSelector('#lf .pf-me'); c = await cards();
for (const n of ['Circuit schedules', 'Test results and certificates', 'Jobs', 'Quotes I have given', 'Invoices sent', 'Parts I keep in the van']) assert.ok(c.includes(n), n);
await act('ptool', 'ohm'); await p.fill('#pt-v', '230'); await p.fill('#pt-i', '10'); assert.match(await p.textContent('#pt-out'), /Ohms23[\s\S]*Watts2,300/); await act('ptool', '');
assert.deepEqual(await p.$$eval('#lf .pf-past button', a => a.map(x => x.textContent.trim())), ['Police officer']); await act('ppast', '0'); await p.waitForSelector('#lf .pf-me'); assert.match(await p.textContent('#lf .pf-me'), /Police officer/);
assert.match(await p.textContent('#lf .lf-lc:has-text("Patrol plans")'), /1 entry/, 'nothing was lost');
// By family, and work that is not in the list.
await act('pchange'); await p.click('#lf .lf-lc:has-text("Farming and the land")'); assert.ok((await p.$$eval('#lf .pf-job', a => a.length)) >= 40); await p.click('#lf .pf-job:has-text("Beekeeper")'); await p.waitForSelector('#lf .pf-me'); c = await cards(); for (const n of ['Hives', 'Hive inspections', 'Honey harvests', 'Weather and rain']) assert.ok(c.includes(n), n);
await act('ptool', 'due'); await p.fill('#pt-a', '2026-01-01'); assert.match(await p.textContent('#pt-out'), /Days283/); await act('ptool', '');
await act('pchange'); await p.click('#lf .pf-own summary'); await p.fill('#pf-n', 'Kite maker'); await p.selectOption('#pf-k', 'make'); await act('padd'); await p.waitForSelector('#lf .pf-me'); assert.match(await p.textContent('#lf .pf-me'), /Kite maker\s*Engineering, making and repair/); assert.deepEqual(await wide(), []);
// A stage of life.
await open('stage'); assert.ok((await p.$$eval('#lf .lf-lc', a => a.length)) >= 15); assert.deepEqual(await wide(), []); await p.click('#lf .lf-lc:has-text("Caring for someone")'); await p.waitForSelector('#lf .pf-me'); c = await cards();
for (const n of ['Medicines', 'Medicines given', 'Appointments', 'Falls and incidents', 'Time for me', 'Their stories and wishes']) assert.ok(c.includes(n), n); assert.match(await lf(), /exactly as the label says/);
await act('pchange'); await p.click('#lf .lf-lc:has-text("At school")'); await p.waitForSelector('#lf .pf-me'); c = await cards(); for (const n of ['Homework', 'Timetable', 'Tests and exams', 'Revision notes']) assert.ok(c.includes(n), n);
await act('ptool', 'grade'); await p.fill('#pt-g', '42'); await p.fill('#pt-o', '60'); assert.match(await p.textContent('#pt-out'), /Percentage70%/); await act('ptool', '');
await act('pchange'); await p.click('#lf .lf-lc:has-text("Retired")'); await p.waitForSelector('#lf .pf-me'); c = await cards(); for (const n of ['Pension and income', 'Stories for the grandchildren', 'Where the important papers are']) assert.ok(c.includes(n), n); assert.deepEqual(await wide(), []);
// Still there after the page is loaded again.
await p.reload(); await p.waitForSelector('#w-tracker', { state: 'attached' }); await open('prof'); assert.match(await p.textContent('#lf .pf-me'), /Kite maker/); await act('ppast', '1').catch(() => {}); 
assert.deepEqual(errs, []); await b.close(); stop(); console.log('prof ok: ' + nJobs + ' kinds of work'); process.exit(0);
