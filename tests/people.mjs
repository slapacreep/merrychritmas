// "My people": a list kept on the phone, days that come round by themselves, and the sent and received lists.
//   node tests/people.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8796;
const html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const side = /^\/(piano|strings|duff|life)\.js$/.exec(q.url); if (side) { r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end(readFileSync(new URL('../public/' + side[1] + '.js', import.meta.url))); } r.writeHead(q.url.startsWith('/api') ? 404 : 200, { 'Content-Type': 'text/html' }); r.end(q.url.startsWith('/api') ? '{}' : html); }).listen(PORT, '127.0.0.1');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 375, height: 760 } });
const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const open = async () => { await page.goto('http://127.0.0.1:' + PORT + '/'); await page.waitForSelector('#w-tracker', { state: 'attached' }); await page.evaluate(() => document.getElementById('w-tracker').click()); await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('nl-dash') || 'null') || ['birthdays', 'convos', 'gifts', 'goals', 'invites', 'stories']; if (!a.includes('people')) a.push('people'); localStorage.setItem('nl-dash', JSON.stringify(a)); }); await page.click('[data-trk="people"]'); await page.waitForSelector('.pp-tabs'); };
try {
  // Without a plan, My people shows an example, and adding a person leads to the subscription page.
  await page.goto('http://127.0.0.1:' + PORT + '/'); await page.waitForSelector('#w-tracker', { state: 'attached' }); await page.evaluate(() => document.getElementById('w-tracker').click()); await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('nl-dash') || 'null') || ['birthdays', 'convos', 'gifts', 'goals', 'invites', 'stories']; if (!a.includes('people')) a.push('people'); localStorage.setItem('nl-dash', JSON.stringify(a)); }); await page.click('[data-trk="people"]'); await page.waitForSelector('.pp-row');
  assert.ok(await page.locator('.pp-row', { hasText: 'Maya' }).count(), 'an example is shown');
  assert.ok(await page.locator('.pl-tips', { hasText: 'This is an example' }).count());
  await page.click('#w-next'); await page.waitForSelector('#pr-sub', { state: 'attached' });
  assert.equal(await page.locator('#pp-name').count(), 0, 'no person can be added without a plan');
  // With a plan (held on this phone), the real tracker opens.
  await page.addInitScript(() => { try { localStorage.setItem('nl-plan', JSON.stringify({ id: 'P'.repeat(22), key: 'k'.repeat(32) })); } catch (e) {} });
  await open();
  assert.ok(await page.locator('.pl-tips', { hasText: 'Nothing yet.' }).count(), 'an empty list says so');
  // Add a person with a birthday.
  await page.click('#w-next'); await page.fill('#pp-name', 'Sam');
  await page.fill('input[type=date]', '2000-07-04'); await page.dispatchEvent('input[type=date]', 'change');
  await page.click('[data-pp="adddate"]');
  await page.selectOption('select[data-i="1"][data-pp-f="kind"]', 'eidfitr'); await page.waitForTimeout(100);
  assert.ok(await page.locator('select[data-pp-f="adj"]').count(), 'Eid offers a day later');
  assert.ok(await page.locator('.pp-date .pl-tips', { hasText: /\d/ }).count(), 'its next day is shown');
  await page.click('#w-next'); await page.waitForSelector('.pp-row');
  assert.equal(await page.locator('.pp-row').count(), 2, 'both days are listed');
  // The list is on this phone, and survives a reload.
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('nl-people')));
  assert.equal(stored.people[0].name, 'Sam'); assert.equal(stored.people[0].dates.length, 2);
  await open(); assert.equal(await page.locator('.pp-row').count(), 2, 'kept after a reload');
  // Send by hand: the keepsake opens at its greeting, for them.
  const birthday = page.locator('.pp-row', { hasText: 'Birthday' }).locator('[data-pp="send"]');
  await birthday.click(); await page.waitForSelector('#gr-show');
  assert.ok((await page.textContent('#gr-show')).length > 0, 'the greeting is shown');
  // A card sent on a plan from a person's day is kept, so the next time that day comes the same card is updated, not sent again.
  const PID = (await page.evaluate(() => JSON.parse(localStorage.getItem('nl-people')).people[0].id));
  await page.evaluate((pid) => {
    const shared = { url: 'https://alwaysyours.io/k/birthday?t=black#x.y', title: 'For Sam', id: 'A'.repeat(22), key: 'k', short: 'https://alwaysyours.io/happy-birthday/abcd1234#zz', sub: true, draft: '{}' };
    localStorage.setItem('nl-pcard-' + pid + '.birthday', JSON.stringify({ at: Date.now(), v: { 'nice-list-shared': JSON.stringify(shared), 'nice-list-draft-7': JSON.stringify({ occ: 'birthday', to: 'Sam' }) } }));
  }, PID);
  await open();
  const upd = page.locator('.pp-row', { hasText: 'Birthday' }).locator('[data-pp="update"]');
  assert.equal(await upd.count(), 1, 'a day with a kept card says Update');
  assert.equal(await page.locator('.pp-row', { hasText: 'Eid' }).locator('[data-pp="send"]').count(), 1, 'a day with none still says Send');
  await upd.click(); await page.waitForSelector('#c-note', { state: 'attached', timeout: 8000 }); await page.waitForTimeout(600);
  assert.ok(await page.evaluate(() => /Sam/.test(localStorage.getItem('nice-list-draft-7') || '')), 'the kept card is brought back');
  assert.ok(await page.evaluate(() => !sessionStorage.getItem('nl-pp-edit')), 'and opened for changing once');
  await open(); await page.click('[data-pp="edit"]'); await page.waitForSelector('[data-pp="newcard"]');
  await page.click('[data-pp="newcard"]'); await page.waitForTimeout(200);
  assert.equal(await page.locator('[data-pp="newcard"]').count(), 0, 'New card next time forgets the kept one');
  // Sent and received lists.
  await page.evaluate(() => {
    localStorage.setItem('nl-sent', JSON.stringify([{ id: 'abc', url: 'https://alwaysyours.io/k/birthday', title: 'For Sam', occ: 'birthday', to: 'Sam', at: Date.now() }]));
    localStorage.setItem('nl-card-xyz', 'x'); localStorage.setItem('nl-received', JSON.stringify([{ id: 'xyz', occ: 'eid', from: 'Lee', to: 'Sam', at: Date.now() }]));
  });
  await open(); await page.click('[data-v="sent"]'); assert.equal(await page.locator('.pp-row').count(), 1, 'the sent list shows what was sent');
  await page.click('[data-v="got"]'); assert.equal(await page.locator('.pp-card').count(), 1, 'received keepsakes are cards');
  await page.click('[data-pp="view"][data-v="list"]'); assert.equal(await page.locator('.pp-row').count(), 1, 'or a list');
  // A name the maker typed is never translated.
  assert.ok(await page.locator('[data-keep]', { hasText: 'Lee' }).count());
  // Remove the person.
  await page.click('[data-v="soon"]'); await page.locator('.pp-main').first().click(); await page.waitForSelector('#pp-name');
  await page.click('#w-alt'); await page.waitForSelector('.pp-tabs');
  assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('nl-people')))).people.length, 0, 'removed');
  // A custom day asks what it is called, and the list shows that name.
  await open(); await page.click('#w-next'); await page.fill('#pp-name', 'Kit');
  await page.selectOption('select[data-pp-f="kind"]', 'other'); await page.waitForSelector('input[data-pp-f="n"]');
  await page.fill('input[data-pp-f="n"]', 'Graduation'); await page.fill('input[type=date]', '2030-06-20'); await page.dispatchEvent('input[type=date]', 'change');
  await page.click('#w-next'); await page.waitForSelector('.pp-row');
  assert.ok(await page.locator('.pp-row', { hasText: 'Graduation' }).count(), 'the custom name is shown in the list');
  assert.deepEqual(errors, []);
  console.log('people ok');
} finally { await browser.close(); server.close(); }
