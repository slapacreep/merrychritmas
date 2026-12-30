// The tracker's dashboard: cards can be added and removed (with a warning, and their data goes), what is removed
// returns to the Add list, and the simple cards (birthdays, deadlines, gym, conversations, recipes) keep their lists.
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8788, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('nl-dash')) localStorage.setItem('nl-dash', JSON.stringify(['birthdays', 'gym', 'family', 'period', 'calc', 'deadlines', 'routine', 'budget', 'sleep', 'pets', 'classes'])); } catch (e) {} });
  const p = await ctx.newPage(); p.on('pageerror', e => problems.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  const pick = async sel => { await p.evaluate(s => document.querySelector(s).click(), sel); await p.waitForTimeout(150); };
  // The first page: Choose below; Tracker is a card of its own under Keepsake and Invitation, and each says what it is.
  const tag = () => p.$eval('#w-tag', e => e.textContent);
  assert.equal(await tag(), 'Tap a star.'); assert.deepEqual(await p.$$eval('.w-type[data-type]', a => a.map(b => b.dataset.type)), ['card', 'invite', 'tracker']);
  { const r = await p.$$eval('.w-type[data-type]', a => a.map(b => b.getBoundingClientRect().top)); assert.ok(r[2] > r[0] + 40 && r[0] === r[1], 'Tracker sits under the other two'); }
  await pick('[data-type="card"]'); assert.equal(await tag(), 'Tap a star.');
  await pick('[data-type="invite"]'); assert.equal(await tag(), 'Tap a star.');
  await pick('[data-type="tracker"]'); assert.equal(await tag(), 'Tap a star.'); assert.equal(await p.$eval('[data-type="tracker"]', b => b.getAttribute('aria-pressed')), 'true'); assert.equal(await p.$eval('#w-next', b => b.disabled), false);
  await pick('#w-next'); await p.waitForSelector('[data-trk="gym"]');
  const openCard = async k => { await p.evaluate(() => document.getElementById('w-tracker').click()); await p.waitForSelector('[data-trk="' + k + '"]'); await p.click('[data-trk="' + k + '"]'); await p.waitForSelector('.tk-ico'); };
  // Every tracker opens on an example, marked as one, with its icon above the title. Nothing is saved until the user adds their own.
  for (const k of ['birthdays', 'gym', 'family', 'period', 'calc', 'deadlines', 'routine', 'budget', 'sleep', 'pets', 'classes']) {
    await openCard(k); assert.equal(await p.$$eval('.tk-eg', a => a.length), 1, k + ' opens on an example');
    assert.ok(await p.$eval('.tk-ico', (i) => i.compareDocumentPosition(document.querySelector('.w-body h1, h1')) & Node.DOCUMENT_POSITION_FOLLOWING), k + ': the icon is above the title');
    assert.ok((await p.textContent('.tk-page, .w-body')).length > 120, k + ' shows something');
  }
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter(k => k.indexOf('nl-t-') === 0).length), 0, 'examples are never saved');
  // Gym says what to do, in order.
  await openCard('gym'); assert.match(await p.textContent('.tk-page'), /Add exercise[\s\S]*1 · Exercise[\s\S]*2 · Details[\s\S]*3 · Day/);
  // Start my own: the example goes and the list is the user's.
  await openCard('deadlines'); await p.waitForSelector('#lf-lib .lf-card'); assert.match(await p.textContent('#lf-lib'), /Tax return/); await p.click('[data-tkeg]'); assert.equal(await p.$$eval('.tk-eg', a => a.length), 0); await p.waitForTimeout(300); assert.equal(await p.$$eval('#lf-lib .lf-card', a => a.length), 0);
  // Adding to an example replaces it with what was added.
  await openCard('birthdays'); await p.fill('#tk-t', 'Zain'); await p.fill('#tk-dd', '9'); await p.click('[data-tkadd]'); assert.equal(await p.$$eval('.tk-eg', a => a.length), 0); assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('nl-t-birthdays')).map(x => x.t)), ['Zain']);
  // Period: a flower of four petals, the phase of today lit; cycles averaged over 3, 6 or 12; a summary to download.
  await openCard('period'); assert.equal(await p.$$eval('.pd-p', a => new Set(a.map(g => g.getAttribute('transform'))).size), 4); assert.equal(await p.$$eval('.pd-p.on', a => new Set(a.map(g => g.getAttribute('transform'))).size), 1);
  assert.deepEqual(await p.$$eval('.pd-lab', a => a.map(t => t.textContent)), ['Period', 'Follicular', 'Ovulation', 'Luteal']);
  await p.click('[data-tkeg]'); assert.equal(await p.$$eval('.pd-p.on', a => new Set(a.map(g => g.getAttribute('transform'))).size), 0);
  const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  for (const n of [123, 93, 65, 35, 5]) { await p.fill('#pd-d', day(n)); await p.fill('#pd-n', '5'); await p.click('[data-pd="add"]'); }   // (cycles of 30, 28, 30, 30)
  assert.match(await p.textContent('.pd-now'), /Follicular · Cycle day 6/); assert.equal(await p.$$eval('.pd-p.on', a => new Set(a.map(g => g.getAttribute('transform'))).size), 1);
  assert.match(await p.textContent('.tk-page'), /Average cycle30 days4 \/ 6/);
  await p.click('[data-pd="win"][data-v="3"]'); assert.match(await p.textContent('.tk-page'), /Average cycle29 days3 \/ 3/, 'the last three: 28, 30, 30');
  // Round the flower, a circle for every day of each phase; today's beats. The colour is the tracker's own, from the bar at its foot.
  assert.equal(await p.$$eval('.pd-d', a => a.length), 29, 'a circle for each day of the cycle'); assert.equal(await p.$$eval('.pd-beat', a => a.length), 1); assert.equal(await p.$$eval('.pd-d.past', a => a.length), 5); assert.notEqual(await p.$eval('.pd-beat', e => getComputedStyle(e).animationName), 'none');
  // No tracker card offers a colour to choose.
  assert.equal(await p.$$eval('.tk-sw, .tk-colr, [data-tkcl]', a => a.length), 0);
  // "Follicular finished" moves on to the next phase today; finishing the last starts a new cycle.
  assert.match(await p.textContent('.pd-fin'), /Follicular finished/); await p.click('.pd-fin'); assert.match(await p.textContent('.pd-now'), /Ovulation · Cycle day 6/); await p.click('.pd-fin'); assert.match(await p.textContent('.pd-now'), /Luteal · Cycle day 6/);
  await p.click('.pd-fin'); assert.match(await p.textContent('.pd-now'), /Period · Cycle day 1/); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('nl-t-period')).length), 6);
  await p.evaluate(() => { const a = JSON.parse(localStorage.getItem('nl-t-period')); a.pop(); localStorage.setItem('nl-t-period', JSON.stringify(a)); localStorage.removeItem('nl-pd-adv'); }); await p.click('.tk-tabs [data-v="t"]');
  await p.click('.tk-tabs [data-v="g"]'); assert.ok(await p.$$eval('.tk-page svg rect, .tk-page svg path', a => a.length) > 3, 'a graph of the cycles'); assert.match(await p.textContent('.tk-page'), /Estimates only/);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-pd="dl"]')]); assert.equal(dl.suggestedFilename(), 'period-summary.html');
  { const fs = await import('node:fs'); const doc = fs.readFileSync(await dl.path(), 'utf8'); assert.match(doc, /Average cycle[\s\S]*Cycle length[\s\S]*<svg[\s\S]*First day/); assert.ok(!/<script/i.test(doc)); }
  await p.click('.tk-tabs [data-v="l"]'); assert.equal(await p.$$eval('.tk-list li', a => a.length), 5); assert.match(await p.textContent('.tk-list'), /Cycle length: 30 days/);
  // Calculations: worked out without eval, saved with the working, brought back to change, deleted.
  await openCard('calc'); await p.click('[data-tkeg]');
  for (const k of ['(', '2', '+', '3', ')', '*', '4']) await p.click('[data-ca="k"][data-v="' + k + '"]'); assert.equal(await p.textContent('#ca-r'), '= 20');
  await p.fill('#ca-t', 'Tiles'); await p.click('[data-ca="eq"]'); assert.match(await p.textContent('.tk-list'), /Tiles\(2 \+ 3\) × 4 = 20/);
  await p.fill('#ca-e', '15% x 240'); await p.press('#ca-e', 'Enter'); assert.match(await p.textContent('.tk-list li'), /15% × 240 = 36/, 'typed in, Enter saves; the newest first');
  await p.fill('#ca-e', '2 +'); await p.click('[data-ca="eq"]'); assert.equal(await p.$$eval('.tk-list li', a => a.length), 2, 'a sum that does not work out is not saved');
  await p.click('[data-ca="ed"] >> nth=1'); assert.equal(await p.inputValue('#ca-e'), '(2 + 3) × 4'); await p.fill('#ca-e', '(2 + 3) × 5'); await p.click('[data-ca="eq"]'); assert.match(await p.textContent('.tk-list'), /\(2 \+ 3\) × 5 = 25/); assert.equal(await p.$$eval('.tk-list li', a => a.length), 2);
  assert.match(await p.textContent('.tk-page'), /2 \/ 100/);
  await p.evaluate(() => { const a = []; for (let i = 0; i < 100; i++) a.push({ id: 'c' + i, at: i, e: '1+' + i, r: String(1 + i) }); localStorage.setItem('nl-t-calc', JSON.stringify(a)); });
  await p.fill('#ca-e', '9+9'); await p.click('[data-ca="eq"]'); assert.match(await p.textContent('.tk-page'), /Storage is full/); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('nl-t-calc')).length), 100);
  await p.click('.tk-rm >> nth=0'); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('nl-t-calc')).length), 99);
  // Settings: notifications and sound on or off, and storage that says what is using the space and can clear it.
  await p.click('#w-set'); assert.deepEqual(await p.$$eval('#set-pop h2', a => a.map(h => h.textContent)), ['About me', 'Notifications', 'Sound', 'Storage', 'My tracker', 'How to install on my home screen']);
  assert.deepEqual(await p.$$eval('[data-setn]', a => a.map(b => b.textContent.trim())), ['On', '\u2713 Off']);
  await p.click('[data-sets="off"]'); assert.equal(await p.evaluate(() => localStorage.getItem('nl-sound')), 'off'); assert.equal(await p.$eval('[data-sets="off"]', b => b.getAttribute('aria-pressed')), 'true');
  assert.equal(await p.$eval('.set-item .set-row span', e => e.textContent), 'Calculations', 'the biggest first'); assert.ok(await p.$$eval('.set-item', a => a.length) >= 3);
  await p.click('[data-setclr="calc"]'); assert.match(await p.textContent('#set-pop'), /Calculations[\s\S]*Removing this will delete all its data/); await p.click('[data-setno]'); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('nl-t-calc')).length), 99);
  await p.click('[data-setclr="calc"]'); await p.click('[data-setyes]'); assert.equal(await p.evaluate(() => localStorage.getItem('nl-t-calc')), '[]'); assert.ok(!(await p.$$eval('.set-item .set-row span', a => a.map(e => e.textContent))).includes('Calculations'));
  await p.click('[data-setclr="*"]'); await p.click('[data-setyes]'); assert.equal(await p.$$eval('.set-item', a => a.length), 0, 'Clear all empties every tracker'); assert.equal(await p.evaluate(() => localStorage.getItem('nl-t-period')), '[]'); await p.click('#w-set');
  // With a plan, the trackers start empty.
  await p.evaluate(() => { localStorage.removeItem('nl-t-gym'); localStorage.removeItem('nl-t-gymw'); localStorage.removeItem('nl-t-gymf'); localStorage.setItem('nl-plan', JSON.stringify({ id: 'A'.repeat(22), key: 'k'.repeat(24) })); }); await p.reload(); await p.waitForSelector('[data-type="card"]', { state: 'attached' });
  await openCard('gym'); assert.equal(await p.$$eval('.tk-eg', a => a.length), 0, 'no example for a subscriber'); assert.match(await p.textContent('.tk-page'), /This year0/);
  // Holding a card on the dashboard brings up Remove.
  await p.evaluate(() => document.getElementById('w-tracker').click()); await p.waitForSelector('[data-trk="gym"]'); { const b = await p.$eval('[data-trk="gym"]', e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await p.mouse.move(b[0], b[1]); await p.mouse.down(); await p.waitForTimeout(750); await p.mouse.up(); }
  await p.waitForSelector('.trk-row.wob'); assert.ok(await p.$$eval('[data-dashrm]', a => a.length) > 3, 'held: the cards can be removed'); assert.equal(await p.$$eval('.tk-ico', a => a.length), 0, 'and the hold did not open the card');
  // Reading: books with a summary and an analysis, to download. My family: who they are and what they like.
  await p.evaluate(() => { localStorage.setItem('nl-dash', JSON.stringify(['books', 'kin', 'secrets', 'period', 'gym'])); localStorage.removeItem('nl-t-period'); }); await p.reload(); await p.waitForSelector('[data-type="card"]', { state: 'attached' });
  await openCard('books'); await p.fill('#tk-t', 'Middlemarch'); await p.fill('#tk-x', 'George Eliot'); await p.fill('#tk-q', '5'); await p.fill('#tk-m', 'A town, a marriage, a reformer.'); await p.fill('#tk-an', 'Small unhistoric acts matter.'); await p.click('[data-tkadd]');
  await p.waitForSelector('#lf-lib .lf-card'); assert.equal(await p.$$eval('.tk-list', a => a.length), 0); assert.match(await p.textContent('#lf-lib'), /Middlemarch[\s\S]*George Eliot/); assert.match(await p.textContent('.tk-page'), /Books1/);
  { const [d2] = await Promise.all([p.waitForEvent('download'), p.click('[data-bk="dl"]')]); const fs = await import('node:fs'); const doc = fs.readFileSync(await d2.path(), 'utf8'); assert.match(doc, /Middlemarch[\s\S]*Summary[\s\S]*A town, a marriage[\s\S]*Analysis[\s\S]*Small unhistoric/); }
  await openCard('kin'); await p.fill('#tk-t', 'Amina'); await p.fill('#tk-x', 'Sister'); await p.fill('#tk-lk', 'Tea, long walks'); await p.fill('#tk-dl', 'Crowds'); await p.fill('#tk-m', 'Studying medicine'); await p.click('[data-tkadd]');
  await p.waitForSelector('#lf-lib .lf-card'); await p.click('#lf-lib .lf-card'); assert.match(await p.textContent('#lf-lib'), /Amina[\s\S]*Sister[\s\S]*Studying medicine[\s\S]*Likes[\s\S]*Tea, long walks[\s\S]*Dislikes[\s\S]*Crowds/); await p.click('[data-lib="shut"]');
  // Secrets: only the password opens them, and nothing readable is ever stored.
  await openCard('secrets'); assert.match(await p.textContent('.sec-note'), /Your secrets are Always Yours\. We cannot see it\./);
  await p.fill('#sc-pw', 'abc'); await p.fill('#sc-pw2', 'abc'); await p.click('[data-sc="set"]'); assert.match(await p.textContent('.tk-page'), /at least 6/); assert.equal(await p.evaluate(() => localStorage.getItem('nl-sec')), null);
  await p.fill('#sc-pw', 'correct horse'); await p.fill('#sc-pw2', 'correct horsE'); await p.click('[data-sc="set"]'); assert.match(await p.textContent('.tk-page'), /not the same/);
  await p.fill('#sc-pw', 'correct horse'); await p.fill('#sc-pw2', 'correct horse'); await p.click('[data-sc="set"]'); await p.waitForSelector('#sc-t', { timeout: 20000 });
  await p.fill('#sc-t', 'Safe code'); await p.fill('#sc-x', 'ZEBRA-4417-under-the-stairs'); await p.click('[data-sc="add"]'); await p.waitForFunction(() => /Safe code/.test((document.querySelector('.tk-list') || {}).textContent || ''));
  { const all = await p.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])))); assert.ok(!/ZEBRA|Safe code|correct horse/.test(all), 'neither the secret nor the password is stored in a form that can be read'); const b = JSON.parse(JSON.parse(all)['nl-sec']); assert.ok(b.s && b.i && b.c && b.v === 1); }
  await p.click('[data-sc="lock"]'); assert.equal(await p.$$eval('.tk-list', a => a.length), 0, 'locked: nothing shows');
  await p.fill('#sc-pw', 'wrong password'); await p.click('[data-sc="open"]'); await p.waitForFunction(() => /not right/.test(document.querySelector('.tk-page').textContent), null, { timeout: 20000 }); assert.equal(await p.$$eval('.tk-list', a => a.length), 0);
  await p.fill('#sc-pw', 'correct horse'); await p.press('#sc-pw', 'Enter'); await p.waitForSelector('.tk-list', { timeout: 20000 }); await p.click('.tk-det summary'); assert.match(await p.textContent('.tk-list'), /Safe codeZEBRA-4417-under-the-stairs/);
  await openCard('gym'); await openCard('secrets'); assert.equal(await p.$$eval('.tk-list', a => a.length), 0, 'leaving the page locks it'); assert.equal(await p.$$eval('#sc-pw', a => a.length), 1);
  // Period sync: over the cycles asked for, the stages the user marks give their own averages, fitted exactly to the cycle.
  await openCard('period');
  await p.evaluate(() => { const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const starts = [92, 62, 33, 3], mk = [[5, 14, 17], [6, 15, 18], [4, 13, 16]];   // cycles of 30, 29, 30: period 5,6,4; ovulation from day 14,15,13; luteal from 17,18,16
    localStorage.setItem('nl-t-period', JSON.stringify(starts.map((n, i) => ({ id: 'p' + i, at: i, d: day(n), n: mk[i] ? mk[i][0] : 5, o0: mk[i] && mk[i][1], l0: mk[i] && mk[i][2] })))); localStorage.setItem('nl-pd-sync', JSON.stringify({ from: day(92), n: 3 })); });
  await p.click('.tk-tabs [data-v="l"]'); await p.click('.tk-tabs [data-v="t"]');
  assert.match(await p.textContent('.tk-page'), /Synced 3 \/ 3/); { const t = await p.$$eval('.pd-sync tr', a => a.map(r => r.textContent)); assert.deepEqual(t, ['Period5 ± 15 days', 'Follicular8 ± 08 days', 'Ovulation3 ± 03 days', 'Luteal13.7 ± 1.514 days', 'Cycle length29.7 ± 0.630 days']); }
  assert.equal(await p.$$eval('.pd-d', a => a.length), 30, 'the ring is the fitted cycle: 5 + 8 + 3 + 14');
  await p.click('[data-pd="sync"][data-v="stop"]'); assert.match(await p.textContent('.tk-page'), /Start sync/); await p.click('[data-pd="syncopen"]'); await p.click('[data-pd="sync"][data-v="6"]'); assert.match(await p.textContent('.tk-page'), /Syncing 0 \/ 6/);
  assert.deepEqual(problems, [], 'no page errors');
  console.log('more ok');
} finally { await browser.close(); server.close(); }
