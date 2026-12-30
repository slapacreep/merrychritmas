// Quick Create: the keepsake or invitation itself, open and editable, with every tool on a bar down the left.
//   node tests/invdemo.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8798;
const html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const side = /^\/(piano|strings|duff|life)\.js$/.exec(q.url); if (side) { r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end(readFileSync(new URL('../public/' + side[1] + '.js', import.meta.url))); } r.writeHead(q.url.startsWith('/api') ? 404 : 200, { 'Content-Type': 'text/html' }); r.end(q.url.startsWith('/api') ? '{}' : html); }).listen(PORT, '127.0.0.1');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
try {
  // An invitation: Quick Create opens the maker's own invitation, of the kind chosen, with the tools beside it.
  for (const kind of ['eid', 'funeral', 'birthday', 'wedding']) {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await page.goto('http://127.0.0.1:' + PORT + '/'); await page.waitForSelector('[data-type="invite"]');
    await page.click('[data-type="invite"]'); await page.click('#w-next');
    await page.click('[data-kind="' + kind + '"]'); assert.equal(await page.textContent('#w-alt'), 'Quick create / Preview'); assert.equal(await page.$('#w-ex'), null, 'See an example is gone'); await page.click('#w-alt');
    await page.waitForSelector('#qc-bar:not([hidden])', { timeout: 8000 });
    assert.ok(await page.$('#message.inv'), 'the invitation itself shows');
    await page.click('[data-qc="words"]'); await page.fill('#qc-title', 'Our day'); await page.waitForFunction(() => document.getElementById('message').innerText.includes('Our day')); await page.click('[data-qc="ok"]');
    await page.click('[data-qc="emblem"]'); await page.click('[data-qc="emflip"]'); assert.equal(await page.$$eval('#message .inv-kind', a => a.length), 0, 'the emblem can be taken away'); await page.click('#qc-pop [data-qc="ok"]');
    await page.click('[data-qc="when"]'); await page.waitForSelector('#w-body h1'); await page.click('#w-back'); await page.waitForSelector('#qc-bar:not([hidden])');
    await page.click('[data-qc="buy"]'); await page.waitForFunction(() => /ready/.test(document.getElementById('w-body').innerText));
    await page.close();
  }
  // A keepsake: every tool changes it there and then, and all of it is kept in the draft.
  const problems = [];
  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', e => problems.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]');
  await p.click('[data-type="card"]'); await p.click('#w-next'); await p.click('[data-occ="birthday"]'); await p.click('#w-alt');
  await p.waitForSelector('#qc-bar:not([hidden])'); await p.waitForTimeout(1500);
  // Three pages, as it will be met: the opening with its star to tap, the message with its stars, the ending.
  assert.deepEqual(await p.$$eval('[data-qpage]', x => x.map(b => b.dataset.qpage + (b.disabled ? 'x' : ''))), ['0x', '1', '2']); assert.match(await p.textContent('.pg-now'), /^Page 1/);
  assert.ok(await p.isVisible('#seal'), 'it opens on the opening page'); await p.waitForSelector('#seal.ready'); await p.click('#seal');
  await p.waitForFunction(() => document.querySelector('[data-qpage="2"]').getAttribute('aria-pressed') === 'true'); await p.waitForTimeout(1500);
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#message .sub')).display), 'none', 'the sign-off waits for the ending');
  if (!(await p.$('[data-qpage="3"]:not([disabled])'))) await p.click('.pg-next'); await p.click('button[data-qpage="3"]'); await p.waitForFunction(() => /Always yours,/.test(document.getElementById('end-cap').textContent) && document.getElementById('play').classList.contains('cap-on'));
  if (!(await p.$('button[data-qpage="1"]:not([disabled])'))) await p.click('.pg-prev'); await p.click('button[data-qpage="1"]'); assert.ok(await p.isVisible('#seal')); await p.click('[data-qpage="2"]'); await p.waitForTimeout(600);
  assert.equal(await p.textContent('#qc-n'), '6'); assert.ok(await p.$('#message .pl-orn'), 'the emblem shows');
  await p.click('[data-qc="plus"]'); assert.equal(await p.textContent('#qc-n'), '7'); await p.waitForSelector('#qc-pop [data-qcol="one"]'); assert.equal(await p.$$eval('#qc-pop textarea, #qc-pop input', a => a.length), 0, 'a star on the card only changes its colour');
  await p.click('[data-qc="ok"]'); await p.click('[data-qc="words"]'); await p.fill('[data-qws="6"]', 'You make every room brighter.'); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('nice-list-draft-7')).comps[6]), 'You make every room brighter.');
  await p.click('[data-qc="ok"]'); await p.click('[data-qc="minus"]'); await p.click('[data-qc="minus"]'); assert.equal(await p.textContent('#qc-n'), '5');
  await p.click('[data-qc="buy"]'); assert.ok(await p.$('#qc-to'), 'a name is asked for before buying'); assert.ok(await p.isVisible('#qc-bar'));
  await p.fill('#qc-to', 'Grandma'); await p.fill('#qc-from', 'Zain'); await p.fill('#qc-greet', 'Happy 80th');
  assert.match((await p.textContent('#message')).replace(/\s+/g, ' '), /Happy 80th ?Grandma ?Always yours, ?Zain/);
  await p.click('[data-qc="music"]'); await p.click('[data-qtune="x"]');
  await p.click('[data-qc="colours"]'); await p.click('[data-qtheme="charcoal"]'); await p.waitForTimeout(700); assert.equal(await p.$('#qc-rec:not([hidden])'), null, 'no recommendation box appears');
  assert.ok(await p.evaluate(() => document.body.classList.contains('vintage')), 'it opens in Vintage'); await p.click('#qc-style'); assert.ok(await p.evaluate(() => document.body.classList.contains('cool')), 'then Cool'); assert.equal(await p.textContent('#qc-style'), 'Cool');
  await p.click('[data-qc="fx"]'); assert.deepEqual(await p.$$eval('#qc-pop [data-qfx]', a => a.map(b => b.textContent.trim())), ['Lightning', 'Stardust', 'No stars'], 'Cool has lightning and explosion, and no flowers'); await p.click('#qc-pop [data-qc="ok"]').catch(() => {});
  await p.click('#qc-style'); assert.equal(await p.textContent('#qc-style'), 'Cute', 'then Cute');
  await p.click('#qc-style'); assert.ok(await p.evaluate(() => !document.body.classList.contains('vintage') && !document.body.classList.contains('cool')), 'then Classic (Classic, Vintage, Cool, Casual, round again)'); assert.equal(await p.textContent('#qc-style'), 'Classic');
  await p.click('#qc-style'); assert.ok(await p.evaluate(() => document.body.classList.contains('vintage') && !document.body.classList.contains('cool')), 'Vintage is on');
  await p.click('[data-qc="emblem"]'); await p.click('[data-lkec="#c1272d"]'); assert.equal(await p.$eval('#message .pl-orn svg', e => getComputedStyle(e).color), 'rgb(193, 39, 45)', 'the emblem takes the colour chosen');
  await p.click('[data-qc="emflip"]'); assert.equal(await p.$$eval('#message .pl-orn', a => a.length), 0, 'and can be removed'); await p.click('#qc-pop [data-qc="ok"]');
  await p.click('[data-qc="ending"]'); await p.click('[data-qsign="c"]'); await p.fill('#qc-sign-own', 'With all my love,'); assert.equal(await p.textContent('#message .sign'), 'With all my love,');
  for (const [tool, back] of [['gift', '#w-next'], ['opens', '#w-back']]) { await p.click('[data-qc="' + tool + '"]'); await p.waitForSelector('#w-body h1'); await p.click(back); await p.waitForSelector('#qc-bar:not([hidden])'); }
  // The ending: the sign-off, the closing photo and a look at how it ends, all in one place.
  await p.click('[data-qc="ending"]'); await p.click('[data-qc="photo"]'); await p.waitForSelector('#w-body h1'); await p.click('#w-next'); await p.waitForSelector('#qc-bar:not([hidden])');
  await p.click('[data-qc="ending"]'); await p.click('[data-qc="seeend"]'); await p.waitForSelector('[data-qc="back"]'); await p.click('[data-qc="back"]'); await p.waitForSelector('[data-qc="buy"]');
  // The effects, in turn: a birthday starts as a firework, then flame, lantern, none at all, rose, smoke, star, watercolour, and round again.
  await p.click('[data-qc="fx"]'); await p.waitForSelector('#qc-pop [data-qfx]');
  const fx = await p.$$eval('#qc-pop [data-qfx]', e => e.map(x => x.textContent.trim()));
  assert.deepEqual(fx, ['Balloon', 'Bulb', 'Firework', 'Flame', 'Flower', 'Powder', 'Star', 'No stars'], 'every style to choose from (smoke only comes from lanterns)');
  await p.click('#qc-pop [data-qfx="l"]'); assert.equal((await p.textContent('[data-qc="fx"]')).trim(), 'Flame'); await p.click('#qc-pop [data-qfx="f"]'); await p.click('[data-qc="ok"]');
  // The writing: a line of their own, made larger, and the main words dragged up the screen.
  await p.click('[data-qpage="2"]'); await p.waitForTimeout(300);
  await p.click('[data-qc="words"]'); await p.click('[data-qc="addtext"]'); await p.fill('[data-qex="0"]', 'With love from all of us'); await p.click('[data-qc="bigger"]');
  assert.equal(await p.textContent('.pl-extra'), 'With love from all of us'); await p.click('[data-qc="ok"]');
  const mid = await p.$eval('#message', e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 3]; });
  await p.mouse.move(mid[0], mid[1]); await p.mouse.down(); await p.mouse.move(mid[0], mid[1] - 120, { steps: 5 }); await p.mouse.up();
  const after = await p.$eval('#message', e => { const r = e.getBoundingClientRect(); return r.y + r.height / 3; }); assert.ok(after < mid[1] - 90, 'the words moved with the drag');
  await p.click('[data-qc="ok"]').catch(() => {});
  // A star being written holds still; let go, it drifts again. The ending's words open when touched.
  await p.click('[data-qc="plus"]'); await p.waitForSelector('#qc-pop [data-qcol="one"]'); await p.click('[data-qc="ok"]'); await p.click('[data-qc="minus"]');
  if (!(await p.$('[data-qpage="3"]:not([disabled])'))) await p.click('.pg-next'); await p.click('button[data-qpage="3"]'); await p.waitForTimeout(400); await p.click('#end-cap'); await p.waitForSelector('[data-qsign]'); await p.click('[data-qc="ok"]');
  // Played through as whoever receives it: the bar folds to one Edit button, which opens the tools again.
  await p.click('[data-qc="play"]'); await p.waitForSelector('#seal'); assert.deepEqual(await p.$$eval('#qc-bar [data-qc]', x => x.map(b => b.dataset.qc)), ['back']);
  await p.click('[data-qc="back"]'); await p.waitForSelector('[data-qc="buy"]');
  await p.click('#qc-saveb'); assert.equal(await p.evaluate(() => localStorage.getItem('nl-keep')), '1', 'Save keeps the draft for next time');
  await p.click('[data-qc="buy"]'); await p.waitForFunction(() => /ready/.test(document.getElementById('w-body').innerText));
  const d = await p.evaluate(() => JSON.parse(localStorage.getItem('nice-list-draft-7')));
  assert.deepEqual([d.to, d.from, d.greet, d.sign, d.signOwn, d.theme, d.tune, d.compN, d.em, d.fx], ['Grandma', 'Zain', 'Happy 80th', 'c', 'With all my love,', 'cream', 'x', 5, 0, 'f']);
  assert.equal(d.ex[0].t, 'With love from all of us'); assert.ok(d.ex[0].s > 1 && d.tx.y < -0.1);
  // Reset and Centre. Nothing changed, no Reset; a change brings it; it stays through a preview; pressing it puts every
  // word, place, size and choice back as they stood on the way in. Centre brings the chosen words back onto the middle line.
  const r = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); r.on('pageerror', e => problems.push(e.message));
  await r.goto('http://127.0.0.1:' + PORT + '/'); await r.waitForSelector('[data-type="card"]');
  await r.click('[data-type="card"]'); await r.click('#w-next'); await r.click('[data-occ="birthday"]'); await r.click('#w-alt'); await r.waitForSelector('#qc-bar:not([hidden])');
  await r.click('[data-qpage="2"]'); await r.waitForTimeout(400);
  const draft = () => r.evaluate(() => { const x = JSON.parse(localStorage.getItem('nice-list-draft-7')); return [x.to, x.greet, x.fx, x.compN, x.tx ? x.tx.x : 0, x.tx ? x.tx.s : 1]; });
  const first = await draft();
  assert.equal(await r.$eval('#qc-recb', e => e.hidden), true, 'nothing changed, nothing to reset');
  await r.click('[data-qc="words"]'); await r.fill('#qc-to', 'Grace'); await r.fill('#qc-greet', 'Happy days'); await r.click('[data-qc="bigger"]'); await r.click('[data-qc="ok"]');
  await r.waitForSelector('#qc-recb:not([hidden])');
  const at = await r.$eval('#message', e => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 3]; });
  await r.mouse.move(at[0], at[1]); await r.mouse.down(); await r.mouse.move(at[0] + 50, at[1] - 60, { steps: 5 }); await r.mouse.up(); await r.waitForTimeout(200);
  await r.click('[data-qc="ok"]').catch(() => {});
  let now = await draft(); assert.ok(now[4] > 0.05 && now[5] > 1, 'moved aside and made larger');
  await r.click('[data-qc="words"]'); await r.click('[data-qc="centre"]'); now = await draft(); assert.equal(now[4], 0, 'Centre brings it back onto the middle line'); assert.ok(now[5] > 1, 'and keeps its size');
  assert.equal(await r.$eval('#qc-pop', e => e.hidden), true, 'Centre on the pane puts the open card away'); await r.click('[data-qc="fx"]'); await r.click('[data-qc="plus"]'); await r.click('[data-qc="ok"]').catch(() => {});
  await r.click('[data-qc="play"]'); await r.waitForSelector('[data-qc="back"]'); assert.equal(await r.$eval('#qc-recb', e => e.hidden), true, 'no Reset while it plays through');
  await r.click('[data-qc="back"]'); await r.waitForSelector('[data-qc="buy"]'); await r.waitForSelector('#qc-recb:not([hidden])');
  const box = await r.$eval('#qc-recb', e => { const b = e.getBoundingClientRect(), t = document.querySelector('.p-top').getBoundingClientRect(); return [b.top >= t.bottom, b.right <= innerWidth, b.width >= 30]; });
  assert.deepEqual(box, [true, true, true], 'Reset sits under the top row, on the screen, large enough to press');
  await r.click('#qc-recb'); await r.click('[data-sure="y"]'); await r.waitForSelector('#qc-bar:not([hidden])'); await r.waitForTimeout(400);
  assert.deepEqual(await draft(), first, 'everything is back as it stood'); assert.equal(await r.$eval('#qc-recb', e => e.hidden), true);
  assert.equal(await r.$eval('[data-qpage][aria-pressed="true"]', e => e.dataset.qpage), '2', 'and it stays on the same page');
  await r.close();
  // One button on the side puts every piece of writing back on the middle line. Smoke and watercolour ask for one colour
  // or many. With no stars the card is plain, and a touch anywhere brings the next words. At the end the card can be
  // sent in another language: the preview plays in it, and the maker's own pages stay as they were.
  const t = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); t.on('pageerror', e => problems.push(e.message));
  await t.goto('http://127.0.0.1:' + PORT + '/'); await t.waitForSelector('[data-type="card"]');
  assert.equal(await t.$eval('#w-fest', e => e.hidden), false, 'the season button shows on the first page');
  await t.click('[data-type="card"]'); await t.click('#w-next'); await t.waitForSelector('[data-occ]');
  assert.equal(await t.$eval('#w-fest', e => e.hidden), true, 'and on no page after it');
  assert.equal(await t.$eval('[data-occ="sorry"] span:last-child', e => e.textContent), 'I am sorry');
  await t.click('[data-occ="birthday"]'); await t.click('#w-alt'); await t.waitForSelector('#qc-bar:not([hidden])'); await t.click('[data-qpage="2"]'); await t.waitForTimeout(400);
  const saved = () => t.evaluate(() => JSON.parse(localStorage.getItem('nice-list-draft-7')));
  const mm = await t.$eval('#message', e => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 3]; });
  await t.mouse.move(mm[0], mm[1]); await t.mouse.down(); await t.mouse.move(mm[0] + 40, mm[1] - 80, { steps: 5 }); await t.mouse.up(); await t.waitForTimeout(200); await t.click('[data-qc="ok"]').catch(() => {});
  assert.ok((await saved()).tx, 'the words were moved'); await t.click('#qc-bar [data-qc="centre"]'); assert.equal((await saved()).tx, null, 'Centre on the side puts everything back');
  const style = async () => (await t.textContent('[data-qc="fx"]')).trim();
  await t.click('[data-qc="fx"]'); await t.click('#qc-pop [data-qfx="w"]'); await t.waitForTimeout(150); assert.equal(await style(), 'Watercolour');
  await t.waitForSelector('[data-qc="fcs"]'); assert.equal(await t.$eval('[data-qc="fcm"]', e => e.getAttribute('aria-pressed')), 'true', 'many colours to begin with');
  await t.click('[data-qc="fcs"]'); assert.equal((await saved()).fc, 's'); await t.waitForSelector('#qc-kp:not([hidden])', { timeout: 3000 }); await t.click('#qc-kp [data-kp="ok"]');
  await t.click('[data-qc="fx"]').catch(() => {}); if (!(await t.$('#qc-pop:not([hidden]) [data-qfx="x"]'))) await t.click('[data-qc="fx"]'); await t.click('#qc-pop [data-qfx="x"]'); await t.waitForTimeout(150); await t.click('[data-qc="ok"]').catch(() => {});
  assert.equal(await t.$eval('#qc-pop', e => e.hidden), true, 'the colour choice closes with the style'); assert.equal((await t.textContent('#hint')).trim(), '', 'no stars, no messages to change');
  assert.equal((await t.textContent('#qc-n')).trim(), '0', 'the count reads nothing'); assert.equal(await t.$eval('[data-qc="minus"]', e => e.disabled), true);
  assert.equal((await saved()).fx, 'x');
  await t.click('[data-qc="words"]'); await t.fill('#qc-to', 'Grace'); await t.fill('#qc-from', 'Zain'); await t.click('[data-qc="ok"]'); await t.click('[data-qc="buy"]'); await t.waitForSelector('#tl-in');
  assert.equal(await t.$eval('#w-fest', e => e.hidden), true);
  await t.click('#buy-now'); await t.waitForTimeout(600);
  assert.deepEqual(await t.evaluate(() => { const f = getComputedStyle(document.querySelector('.buy-front')), n = getComputedStyle(document.getElementById('buy-now')); return [parseFloat(f.borderTopWidth) > 0, f.borderTopColor !== 'rgba(0, 0, 0, 0)', n.borderTopColor]; }), [true, true, 'rgba(0, 0, 0, 0)'], 'Buy now and what is under it share one outline');
  assert.equal(await t.$$eval('#tl-in option', o => o.length), 31); await t.selectOption('#tl-in', 'es'); await t.waitForSelector('.tl-note');
  assert.equal((await saved()).tl, 'es'); assert.equal((await saved()).lang, 'en'); assert.equal(await t.evaluate(() => document.documentElement.lang), 'en', 'the maker stays in its own language');
  await t.click('#w-alt'); await t.waitForSelector('#qc-bar:not([hidden])'); assert.equal((await t.textContent('#message .merry')).trim(), 'Happy Birthday');
  await t.click('[data-qc="play"]'); await t.waitForSelector('[data-qc="back"]'); assert.equal(await t.evaluate(() => document.documentElement.lang), 'es', 'the preview plays in the language it will be sent in');
  assert.ok(await t.$('#seal.bare'), 'a plain card has no star on its cover'); await t.click('.tap'); await t.waitForFunction(() => /Feliz/.test(document.getElementById('message').innerText), null, { timeout: 8000 });
  await t.click('[data-qc="back"]'); await t.waitForSelector('[data-qc="buy"]'); assert.equal(await t.evaluate(() => document.documentElement.lang), 'en'); assert.equal((await t.textContent('#message .merry')).trim(), 'Happy Birthday');
  assert.equal((await saved()).lang, 'en'); assert.equal((await saved()).comps[0], 'Happy birthday.', 'and the words written are untouched');
  await t.close();
  assert.deepEqual(problems, []);
  console.log('invdemo ok');
} finally { await browser.close(); server.close(); }
