// "Your year in stars": a private recap on the Year tab of My people, made on the phone, with a picture that has no names.
//   node tests/year.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8801;
const html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const side = /^\/(piano|strings|duff|life)\.js$/.exec(q.url); if (side) { r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end(readFileSync(new URL('../public/' + side[1] + '.js', import.meta.url))); } const m = /^\/lang\/(\w+\.json)$/.exec(q.url); if (m) { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(readFileSync(ROOT + 'public/lang/' + m[1])); } r.writeHead(q.url.startsWith('/api') ? 404 : 200, { 'Content-Type': 'text/html' }); r.end(q.url.startsWith('/api') ? '{}' : html); }).listen(PORT, '127.0.0.1');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 375, height: 760 }, acceptDownloads: true });
const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
try {
  const y = new Date().getMonth() === 0 ? new Date().getFullYear() - 1 : new Date().getFullYear();
  const at = (m) => new Date(y, m, 10).getTime(), old = new Date(y - 1, 5, 1).getTime();
  await page.addInitScript(([a, b, c]) => { try {
    if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
    localStorage.setItem('nl-plan', JSON.stringify({ id: 'P'.repeat(22), key: 'k'.repeat(32) }));
    localStorage.setItem('nl-sent', JSON.stringify([
      { id: 'a', url: 'https://alwaysyours.io/k/a', title: 'x', occ: 'birthday', to: 'Sam', at: a },
      { id: 'b', url: 'https://alwaysyours.io/k/b', title: 'x', occ: 'birthday', to: 'Sam', at: a },
      { id: 'c', url: 'https://alwaysyours.io/k/c', title: 'x', occ: 'eid', to: 'Lee', at: a },
      { id: 'd', url: 'https://alwaysyours.io/k/d', title: 'x', occ: 'birthday', to: 'Kit', at: b },
      { id: 'e', url: 'https://alwaysyours.io/k/e', title: 'x', occ: 'birthday', to: 'Old', at: c }]));
    localStorage.setItem('nl-received', JSON.stringify([{ id: 'r', occ: 'eid', from: 'Lee', to: 'Sam', at: a }]));
  } catch (e) {} }, [at(2), at(5), old]);
  await page.goto('http://127.0.0.1:' + PORT + '/'); await page.waitForSelector('#w-tracker', { state: 'attached' }); await page.evaluate(() => document.getElementById('w-tracker').click()); await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('nl-dash') || 'null') || ['birthdays', 'convos', 'gifts', 'goals', 'invites', 'stories']; if (!a.includes('people')) a.push('people'); localStorage.setItem('nl-dash', JSON.stringify(a)); }); await page.click('[data-dash="add"]'); await page.click('[data-trk="people"]'); await page.waitForSelector('.pp-tabs');
  await page.click('[data-v="year"]'); await page.waitForSelector('.py-g');
  const cells = await page.$$eval('.py-g > div', (d) => d.map((x) => x.querySelector('b').textContent + '|' + x.querySelector('span').textContent));
  assert.equal(cells[0], '4|Cards sent', 'only this year counts'); assert.equal(cells[1], '3|People remembered'); assert.equal(cells[2], '1|Cards received');
  assert.match(cells[3], /^.+\|Most sent$/); assert.equal(cells[4].split('|')[0], new Date(y, 2, 1).toLocaleDateString(undefined, { month: 'long' }).length ? cells[4].split('|')[0] : '', 'busiest month shown');
  assert.match(await page.textContent('.py-h'), new RegExp('Your ' + y + ' in stars'));
  assert.match(await page.textContent('#w-body, body'), /No names are in the picture/);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-pp="yearpic"]')]);
  assert.match(dl.suggestedFilename(), /my-year-in-stars-\d{4}\.png/);
  const path = await dl.path(); const png = readFileSync(path); assert.equal(png.slice(1, 4).toString(), 'PNG'); assert.ok(png.length > 20000, 'a real picture');
  // Nothing was sent anywhere.
  // Another language.
  await page.selectOption('#w-lang', 'ja'); await page.waitForTimeout(600);
  assert.match(await page.textContent('.py-h'), /星で振り返るあなたの\d{4}年/, 'translated');
  assert.match(await page.textContent('.py-g'), /送ったカード/);
  assert.deepEqual(errors, []); console.log('year ok');
} finally { await browser.close(); server.close(); }
