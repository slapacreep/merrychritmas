// The maker as people now meet it: pick, press Create, and the create screen opens. Run in a browser that does not
// announce itself as automated, since the old question-a-page path is kept for automated browsers only.
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8771, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.json') ? 'application/json' : 'application/octet-stream' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] });
const problems = [];
try {
  for (const [w, h] of [[390, 844], [320, 568], [1280, 800]]) {
    const p = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage(); p.on('pageerror', e => problems.push(e.message));
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
    assert.equal(await p.evaluate(() => navigator.webdriver), false);
    await p.click('[data-type="card"]'); await p.click('#w-next'); await p.waitForSelector('[data-occ]');
    await p.click('[data-occ="birthday"]');
    assert.equal((await p.textContent('#w-next')).trim(), 'Create'); assert.equal(await p.$eval('#w-alt', e => e.hidden || !e.textContent.trim()), true, 'no Quick create button');
    await p.click('#w-next'); await p.waitForSelector('#creating'); assert.match(await p.textContent('#creating'), /Creating/); assert.equal(await p.$$eval('#creating .cr-star', x => x.length), 3);
    if (process.env.SHOT && w === 390) { await p.waitForTimeout(1300); await p.screenshot({ path: '/tmp/em/crc.png' }); } await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 }); await p.waitForSelector('#creating', { state: 'detached', timeout: 4000 });
    assert.equal(await p.$eval('#qc-buyc', e => { const r = e.getBoundingClientRect(); return r.left < 40 && r.top < 40 && Math.abs(r.width - r.height) < 1 && getComputedStyle(e).borderRadius === '50%' && !e.closest('#qc-bar'); }), true, 'Buy is a round button at the top left, outside the pane');
    assert.equal(await p.evaluate(() => { const b = document.getElementById('qc-bar').getBoundingClientRect(); return b.left > innerWidth / 2 && document.getElementById('play').classList.contains('dock-r'); }), true, 'the pane begins on the right');
    assert.deepEqual(await p.$$eval('.p-top > *', x => x.filter(e => e.offsetParent).map(e => e.textContent.trim())), ['Guide', 'Modern', 'Recommended', 'Home']); assert.equal(await p.$eval('#qc-help', e => e.classList.contains('glow')), true, 'Guide glows the first time');
    assert.match(await p.textContent('.pg-now'), /^Page 1/);
    const fit = await p.$eval('#qc-bar', e => [e.scrollHeight - e.clientHeight, Math.round(e.getBoundingClientRect().width)]); assert.ok(fit[0] <= 1 || h < 600, 'the pane fits (or scrolls, on a small screen) at ' + w + 'x' + h + ' (' + fit[0] + ')');
    if (process.env.SHOT) await p.screenshot({ path: '/tmp/em/cr' + w + '.png' });
    await p.click('[data-qc="words"]'); await p.fill('#qc-to', 'Grace'); assert.ok(await p.$('#qc-tl'), 'Translate into is in Words'); await p.click('#qc-pop [data-qc="ok"]');
    // The guide walks the pane one part at a time, each ringed with a sentence beside it that stays on the screen.
    assert.equal((await p.textContent('#qc-help')).trim(), 'Guide'); await p.click('#qc-help'); await p.waitForSelector('#tour.on'); let stops = 1;
    assert.equal(await p.evaluate(() => { const d = document.querySelector('.tour-dim'), r = document.querySelector('.tour-ring').getBoundingClientRect(), e = document.elementFromPoint(innerWidth - 20, innerHeight - 20); return getComputedStyle(d).boxShadow.includes('9999px') && r.width > 20 && !!e.closest('#tour'); }), true, 'everything else is in shadow and the part is ringed');
    while (await p.$('.tour-b [data-tour="1"]')) { await p.click('.tour-b [data-tour="1"]'); stops++; await p.waitForTimeout(900); assert.equal(await p.$eval('.tour-card', e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 && e.querySelector('.tour-t').textContent.length > 10; }), true, 'guide card ' + stops + ' ' + JSON.stringify(await p.$eval('.tour-card', e => [e.getBoundingClientRect().toJSON(), innerWidth, innerHeight, e.textContent.slice(0,60)])) + ' fits at ' + w); }
    assert.ok(stops >= 14, 'every part of the pane is explained (' + stops + ')'); await p.click('.tour-b [data-tour="end"]'); await p.waitForSelector('#tour', { state: 'detached', timeout: 3000 });   // (it fades away, then is gone)
    // A touched star's own panel also changes the star style, there and then.
    await p.click('[data-qpage="2"]'); await p.waitForTimeout(500); await p.click('[data-qc="plus"]'); await p.waitForSelector('#qc-pop:not([hidden]) [data-qc="fxset"][data-v="l"]');
    await p.click('[data-qc="fxset"][data-v="l"]'); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('nice-list-draft-7')).fx), 'l'); assert.match((await p.textContent('#hint')).trim(), /^Tap a (star|rose|flame|lantern|firework) to change it$/, 'the hint names what is there to tap');
    await p.click('#qc-pop [data-qc="ok"]');
    // Gift opens as a panel over the create screen, and Done returns to it.
    await p.click('[data-qc="gift"]'); await p.waitForSelector('#builder.sheet'); assert.equal(await p.$eval('#play', e => !e.hidden && e.classList.contains('under')), true, 'the card stays in view behind the panel');
    if (process.env.SHOT && w === 390) await p.screenshot({ path: '/tmp/em/crg.png' });
    await p.click('#w-next'); await p.waitForSelector('#qc-bar:not([hidden])'); assert.equal(await p.$eval('#builder', e => e.classList.contains('sheet')), false);
    // Buy waits for the names, ticked as done.
    assert.equal(await p.$eval('#qc-buyc', e => e.classList.contains('locked')), true, 'Buy waits until the names are in and ticked');
    await p.click('[data-qc="buy"]'); await p.waitForSelector('#qc-to'); await p.fill('#qc-to', 'Sam'); await p.fill('#qc-from', 'Zain'); await p.click('#qc-pop [data-qc="ok"]');
    assert.equal(await p.$eval('#qc-buyc', e => e.classList.contains('locked')), false, 'and is ready once they are');
    await p.click('[data-qc="buy"]'); await p.waitForSelector('#buy-now');
    assert.equal(await p.$$eval('.more-row, #dr-save, #tl-in', x => x.length), 0, 'the last page has only It is ready and the buy button');
    if (process.env.SHOT) await p.screenshot({ path: '/tmp/em/crd' + w + '.png' });
    await p.click('#w-back'); await p.waitForSelector('#qc-bar:not([hidden])'); 
    await p.close();
  }
  // National Day is set aside for now: it is not offered.
  const n = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); n.on('pageerror', e => problems.push(e.message));
  await n.goto('http://127.0.0.1:' + PORT + '/'); await n.waitForSelector('[data-type="card"]'); await n.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  await n.click('[data-type="card"]'); await n.click('#w-next'); await n.waitForSelector('[data-occ="birthday"]'); assert.equal(await n.$('[data-occ="national"]'), null, 'National Day is not offered');
  assert.deepEqual(problems, []);
  // A to-do list: its stars stand in a list; a tap reveals, the next burns it off, the next brings it back.
  // Pages can be left out, a star can hold a photo, and a picture can stand in for the main message.
  {
    const p = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', e => problems.push(e.message));
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
    await p.click('[data-type="card"]'); await p.click('#w-next'); await p.waitForSelector('[data-occ="todo"]');
    for (const o of ['remember', 'itinerary', 'todo']) assert.ok(await p.$('[data-occ="' + o + '"]'), o + ' is a keepsake');
    await p.click('[data-occ="todo"]'); await p.click('#w-next'); await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 });
    await p.click('.pg-next'); await p.waitForSelector('.lv-r');
    assert.ok(await p.$$eval('.lv-r', x => x.length) >= 5, 'the stars stand in a list');
    await p.click('.lv-r[data-i="1"] .lv-t'); await p.waitForSelector('#qc-pop [data-qc="spic"]');
    assert.ok(await p.$('#qc-pop [data-qst="d"]'), 'each step can have a date and a time');
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#qc-pop [data-qc="spic"]')]); await fc.setFiles(ROOT + 'tests/fixtures/star-photo.jpg');
    await p.waitForSelector('#qc-pop .qc-sp img'); await p.waitForSelector('.lv-r[data-i="1"] .lv-p'); await p.click('#qc-pop [data-qc="ok"]');
    await p.click('[data-qc="words"]'); const [fc2] = await Promise.all([p.waitForEvent('filechooser'), p.click('#qc-pop [data-qc="mpic"]')]); await fc2.setFiles(ROOT + 'tests/fixtures/star-photo.jpg');
    await p.waitForSelector('#message .m-pic'); await p.click('#qc-pop [data-qc="ok"]');
    await p.click('.pg-now'); await p.click('[data-qpx="1"][data-v="0"]'); await p.click('[data-qpx="3"][data-v="0"]');
    assert.match(await p.textContent('.pg-now'), /^Page 1/); assert.deepEqual(await p.$$eval('.qc-pager button', x => x.map(e => e.disabled)), [true, true], 'one page');
    await p.click('#qc-pop [data-qc="ok"]'); await p.click('[data-qc="play"]'); await p.waitForTimeout(1200);
    assert.equal(await p.$eval('#cover', e => e.classList.contains('gone')), true, 'no opening page: it begins on the message');
    const s = []; for (let i = 0; i < 2; i++) { await p.click('.lv-r[data-i="0"] .lv-node'); await p.waitForTimeout(120); s.push(await p.$eval('.lv-r[data-i="0"]', e => e.classList.contains('done'))); }
    assert.deepEqual(s, [true, false], 'done, then back again');
    assert.match(await p.textContent('#tap-hint'), /when it is done/);
    await p.close();
  }
  // The colour arrow nods until the drawer is opened; the style card stands in the middle; One colour opens the
  // palette along the foot (the page arrows step aside) and a tick puts it away; Rose is a style.
  {
    const p = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', e => problems.push(e.message));
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
    await p.click('[data-type="card"]'); 
    assert.deepEqual(await p.$$eval('.w-swatch', e => e.map(x => x.dataset.theme)), [], 'no colour choice on the first page');
    await p.click('#w-next'); await p.waitForSelector('[data-occ="love"]'); await p.click('[data-occ="love"]'); await p.click('#w-next'); await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 });
    await p.click('.pg-next'); await p.waitForTimeout(400);
    const seen = [];
    await p.click('[data-qc="fx"]'); await p.waitForSelector('#qc-pop [data-qfx]'); seen.push(...await p.$$eval('#qc-pop [data-qfx]', e => e.map(x => x.textContent.trim())));
    assert.ok(seen.includes('Flower'), 'Flower is a star style: ' + seen.join(', '));
    await p.click('#qc-pop [data-qfx="o"]'); await p.waitForTimeout(200);
    const box = await p.$eval('#qc-pop', e => { const r = e.getBoundingClientRect(), b = document.getElementById('qc-bar').getBoundingClientRect(); return [e.classList.contains('mid'), Math.abs((r.top + r.bottom) / 2 - innerHeight / 2) < 60, r.right <= b.left + 1]; });
    assert.deepEqual(box, [true, true, true], 'the style card is in the middle, clear of the pane');
    await p.click('#qc-pop [data-qc="fcs"]'); await p.waitForSelector('#qc-kp:not([hidden])');
    assert.equal(await p.$eval('#qc-pager', e => getComputedStyle(e).display), 'none', 'the page arrows step aside');
    await p.click('#qc-kp [data-kp="sage"]'); await p.click('#qc-kp [data-kp="ok"]');
    assert.equal(await p.$eval('#qc-kp', e => e.hidden), true); assert.notEqual(await p.$eval('#qc-pager', e => getComputedStyle(e).display), 'none');
    await p.close();
  }
  // An invitation's itinerary: written on the create screen, opened by guests as a timeline.
  {
    const p = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', e => problems.push(e.message));
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="invite"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
    await p.click('[data-type="invite"]'); await p.click('#w-next'); await p.waitForSelector('[data-kind="wedding"]');
    await p.click('[data-kind="wedding"]'); await p.click('#w-next'); await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 });
    await p.click('[data-qc="itin"]'); await p.fill('[data-qit="0"][data-f="t"]', '14:00'); await p.fill('[data-qit="0"][data-f="w"]', 'Ceremony');
    await p.click('[data-qc="itadd"]'); await p.fill('[data-qit="1"][data-f="t"]', '18:00'); await p.fill('[data-qit="1"][data-f="w"]', 'Dinner');
    await p.click('#qc-pop [data-qc="ok"]'); await p.click('.pg-next'); await p.waitForSelector('#inv-it');
    await p.click('#inv-it'); await p.waitForSelector('#lv-ov .lv-r'); assert.equal(await p.$$eval('#lv-ov .lv-r', x => x.length), 2);
    assert.match(await p.textContent('#lv-ov .lv'), /Ceremony[\s\S]*Dinner/); await p.click('#lv-x');
    const fit = await p.$eval('#qc-bar', e => e.scrollHeight - e.clientHeight); assert.ok(fit <= 1 || await p.$eval('#qc-bar', e => getComputedStyle(e).overflowY === 'auto'), 'the invitation pane fits, or scrolls (' + fit + ')');
    await p.close();
  }
  console.log('create ok');
} finally { await browser.close(); server.close(); }
