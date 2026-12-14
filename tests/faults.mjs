// What a phone can do to a page: storage switched off, no network, garbage files, a payment that went through but
// whose link failed, a double tap. The page must stay usable and never throw.
//   node tests/faults.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const html = readFileSync(new URL('../source/index.html', import.meta.url));
// The recorded piano and drum are served beside the page, as on the site.
const SIDE = f => readFileSync(new URL('../public/' + f, import.meta.url));
const server = http.createServer((q, r) => { const side = /^\/(piano|duff)\.js$/.exec(q.url); if (side) { r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end(SIDE(side[1] + '.js')); } const api = q.url.startsWith('/api'); r.writeHead(api ? 404 : 200, { 'Content-Type': api ? 'application/json' : 'text/html' }); r.end(api ? '{}' : html); }).listen(8819, '127.0.0.1');
const BASE = 'http://127.0.0.1:8819';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const errors = [];
const mk = async (init) => { const c = await browser.newContext({ viewport: { width: 390, height: 844 } }); if (init) await c.addInitScript(init); const p = await c.newPage(); p.on('pageerror', e => errors.push(String(e))); return p; };
let n = 0; const ok = m => console.log(++n + '. ' + m);
const toDone = async p => { for (let i = 0; i < 9 && !(await p.$('#pay-row')); i++) { await p.click('#w-next').catch(() => {}); await p.waitForTimeout(120); const inp = await p.$('#w-input'); if (inp && !(await inp.inputValue())) await inp.fill('James'); } };
const make = async p => { await p.goto(BASE + '/'); await p.waitForSelector('[data-type="card"]'); await p.click('[data-type="card"]'); await p.click('#w-next'); await p.click('[data-occ="christmas"]'); await p.click('#w-next'); await p.click('#w-next'); await p.fill('#w-input', 'Grace'); await p.click('#w-next'); await p.click('#w-next'); await p.fill('#c-0', 'You are loved.'); await toDone(p); };

try {
  // 1. Storage switched off (private browsing, a locked-down phone): the page still opens and can be used.
  { const p = await mk(() => { const deny = () => { throw new DOMException('denied', 'SecurityError'); }; for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get: deny }); });
    await make(p); assert.ok(await p.$('#pay-row'), 'the last step is reached with storage off'); ok('storage switched off: a card can still be made, the price buttons appear'); await p.context().close(); }

  // 2. No network at the moment of paying: a clear message, and the buttons still work afterwards.
  { const p = await mk(); await make(p);
    await p.route('**/api/checkout', r => r.abort('internetdisconnected'));
    await p.click('#pay-plan'); await p.waitForFunction(() => (document.getElementById('w-pay-note') || {}).textContent, null, { timeout: 8000 });
    assert.ok((await p.textContent('#w-pay-note')).length > 3, 'a message is shown');
    assert.equal(await p.$eval('#pay-plan', e => e.disabled), false, 'the button works again'); assert.equal(await p.$eval('#pay-once', e => e.disabled), false);
    ok('no network when paying: a message, nothing stuck'); await p.context().close(); }

  // 3. A double tap on pay makes one payment page, not two.
  { const p = await mk(); await make(p); let hits = 0;
    await p.route('**/api/checkout', async r => { hits++; await new Promise(x => setTimeout(x, 700)); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: BASE + '/?cancelled=1' }) }); });
    await p.click('#pay-plan'); await p.click('#pay-plan', { force: true, timeout: 1500 }).catch(() => {}); await p.waitForTimeout(1500);
    assert.equal(hits, 1, 'one payment page asked for, not ' + hits); ok('a double tap on pay asks for one payment page'); await p.context().close(); }

  // 4. A payment that went through, whose link could not be made: remembered, finished with one tap, never paid twice.
  { const p = await mk(); await p.goto(BASE + '/'); await p.waitForSelector('[data-type="card"]'); let fail = true; const calls = [];
    await p.route('**/api/link', r => { calls.push(JSON.parse(r.request().postData()).session_id); if (fail) return r.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"Something went wrong. Please try again."}' }); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sig: 'abc', key: 'k'.repeat(32), rk: '', plan: null, once: true }) }); });
    await p.route('**/api/short', r => r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
    await p.goto(BASE + '/?paid=cs_test_abc123'); await p.waitForSelector('#pay-retry', { timeout: 10000 });
    assert.equal(await p.$('#pay-row'), null, 'the price buttons are not offered again'); assert.match(await p.evaluate(() => localStorage.getItem('nl-paid-pending')), /cs_test_abc123/);
    await p.reload(); await p.waitForSelector('#pay-retry', { timeout: 10000 });
    fail = false; await p.click('#pay-retry'); await p.waitForFunction(() => !localStorage.getItem('nl-paid-pending'), null, { timeout: 10000 });
    assert.deepEqual(calls, ['cs_test_abc123', 'cs_test_abc123'], 'the same payment is used to finish the link'); ok('a paid card whose link failed is finished with one tap, and survives a reload'); await p.context().close(); }

  // 5. Rubbish files: a photo that is not a photo and music that is not music give a message, not a crash or a hang.
  { const p = await mk(); await p.goto(BASE + '/'); await p.waitForSelector('[data-type="card"]');
    await p.click('[data-type="card"]'); await p.click('#w-next'); await p.click('[data-occ="christmas"]'); await p.click('#w-next'); await p.click('#w-next'); await p.fill('#w-input', 'Grace'); await p.click('#w-next');
    await p.click('[data-op="how"]'); await p.setInputFiles('#pl-photo', { name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('this is not a picture at all') }); await p.waitForTimeout(1500);
    assert.equal(await p.$eval('#w-next', e => e.disabled), false, 'Next is not stuck after a bad photo');
    await p.click('#w-next'); await p.fill('#c-0', 'Words.'); await p.click('#w-next');
    await p.setInputFiles('#mu-file', { name: 'x.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from(crypto.getRandomValues(new Uint8Array(40000))) }); await p.waitForTimeout(3000);
    assert.equal(await p.$eval('#w-next', e => e.disabled), false, 'Next is not stuck after bad music');
    ok('a photo that is not a photo and music that is not music: no crash, nothing stuck'); await p.context().close(); }

  // 6. Every language opens the first screen without an error, including right-to-left ones.
  { const p = await mk(); await p.goto(BASE + '/'); await p.waitForSelector('#w-lang');
    const langs = await p.$$eval('#w-lang option', o => o.map(x => x.value));
    for (const l of langs) { await p.selectOption('#w-lang', l); await p.waitForTimeout(150); const w = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); assert.ok(w <= 2, l + ' scrolls sideways by ' + w + 'px'); }
    ok(langs.length + ' languages: no error and no sideways scroll on the first screen'); await p.context().close(); }


  // 7. The opening, every visit: everything fades in softly together in about a second, then the first five shades are shown
  //    one by one (each marked as chosen, 1.5 seconds apart), nothing else; it ends on the chosen shade and the space for the other shades is kept.
  { const p = await mk(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false });
      // The page notes the moment each shade is marked as chosen, so the gaps are timed exactly, however busy the test machine is.
      window.__marks = []; new MutationObserver(ms => { ms.forEach(m => { const e = m.target; if (e.getAttribute('aria-pressed') === 'true' && e.matches('.w-swatch')) window.__marks.push({ th: e.dataset.theme, at: performance.now() }); }); })
        .observe(document, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] }); });
    await p.goto(BASE + '/'); const t0 = Date.now(); const bg = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const y = sel => p.evaluate(s => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top) : null; }, sel);
    const look = () => p.evaluate(() => { const b = document.getElementById('builder'), c = document.querySelector('[data-type="card"]'), pr = document.querySelector('.w-swatch[aria-pressed="true"]');
      return { op: b ? +getComputedStyle(b).opacity : 1, cv: c ? getComputedStyle(c).visibility : '', th: pr ? pr.dataset.theme : '', bg: getComputedStyle(document.body).backgroundColor, on: document.documentElement.classList.contains('intro') }; });
    await p.waitForTimeout(350); const early = await look(); assert.ok(early.on && early.op < 0.9, 'everything is still fading in at the start (' + early.op + ')'); assert.equal(early.cv, 'visible', 'nothing is hidden, it all comes in together');
    const h1 = await y('h1'); await p.waitForTimeout(1000); const soft = await look(); assert.ok(soft.op >= 0.99, 'fully in after about a second (' + soft.op + ')');
    const marks = []; let last = '', lowest = 1; const t1 = Date.now();
    while (Date.now() - t1 < 10000) { const r = await look(); if (!r.on) break; if (r.op >= 0.99) lowest = Math.min(lowest, r.op); assert.equal(r.cv, 'visible');
      if (r.th && r.th !== last) { marks.push({ th: r.th, at: Date.now() }); last = r.th; } await p.waitForTimeout(100); }
    assert.ok(marks.length >= 5 && new Set(marks.slice(0, 5).map(m => m.th)).size === 5, 'five different colours are shown as chosen (' + marks.map(m => m.th).join(',') + ')');
    const exact = (await p.evaluate(() => window.__marks)).filter((m, i, all) => !i || m.th !== all[i - 1].th);
    for (let i = 1; i < 5; i++) { const gap = Math.round(exact[i].at - exact[i - 1].at); assert.ok(gap >= 1350 && gap <= 1750, 'a colour every 1.5 seconds (' + gap + 'ms)'); }
    await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 8000 });
    assert.ok(Date.now() - t0 < 12000, 'it is over in about ten seconds');
    assert.equal(await bg(), 'rgb(11, 11, 13)', 'it ends on the chosen shade'); assert.equal(await y('h1'), h1, 'nothing moved');
    await p.reload({ waitUntil: 'domcontentloaded' }); assert.equal(await p.evaluate(() => document.documentElement.classList.contains('intro')), true, 'it plays again on every visit');
    await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 14000 });
    const arrowShut = await y('#w-shades'), rowEnd = await p.evaluate(() => { const r = document.querySelector('.w-dots').getBoundingClientRect(); return Math.round(r.bottom); });
    assert.ok(arrowShut >= rowEnd - 2 && arrowShut <= rowEnd + 12, 'folded, the arrow sits right under the first colours (' + arrowShut + ' / ' + rowEnd + ')');
    const before = [await y('#w-next'), await y('#w-pricing')]; await p.click('#w-shades'); await p.waitForTimeout(700);
    const restEnd = await p.evaluate(() => Math.round(document.querySelector('.w-rest').getBoundingClientRect().bottom)), arrowOpen = await y('#w-shades');
    assert.ok(arrowOpen >= restEnd - 2 && arrowOpen <= restEnd + 12, 'opened, the arrow moves down with the colours (' + arrowOpen + ' / ' + restEnd + ')');
    assert.deepEqual([await y('#w-next'), await y('#w-pricing')], before, 'opening the other shades moves nothing');
    assert.equal(await p.locator('.w-rest .w-swatch').first().isVisible(), true); await p.click('#w-shades'); await p.waitForTimeout(700); assert.equal(await y('#w-shades'), arrowShut, 'and back up when pressed again'); await p.click('#w-shades'); await p.waitForTimeout(700); await p.click('.w-rest .w-swatch'); await p.waitForTimeout(900);
    assert.notEqual(await bg(), 'rgb(11, 11, 13)', 'a shade from the rest can be chosen');
    ok('the opening: a soft fade-in of everything, the first five shades one by one, every visit; nothing moves when the other shades open'); await p.context().close(); }

  // 7c. Pricing and My people are in view on the first screen of every phone, without scrolling, and in About too.
  for (const [w, hgt] of [[320, 568], [360, 640], [375, 667], [390, 844]]) {
    const c = await browser.newContext({ viewport: { width: w, height: hgt } }), p = await c.newPage(); p.on('pageerror', e => errors.push(String(e)));
    await p.goto(BASE + '/'); await p.waitForSelector('#w-pricing');
    const r = await p.evaluate(() => ['w-pricing', 'w-people', 'w-next'].map(id => { const e = document.getElementById(id); if (!e) return null; const b = e.getBoundingClientRect(); return { id, top: Math.round(b.top), bottom: Math.round(b.bottom), h: innerHeight }; }));
    for (const x of r) if (x) assert.ok(x.top >= 0 && x.bottom <= x.h, w + 'x' + hgt + ': ' + x.id + ' is in view (' + x.top + '-' + x.bottom + ' of ' + x.h + ')');
    await c.close();
  }
  { const p = await mk(); await p.goto(BASE + '/'); await p.evaluate(() => document.getElementById('w-about') && document.getElementById('w-about').click()); await p.waitForSelector('#ab-pricing', { timeout: 6000 });
    await p.click('#ab-pricing'); await p.waitForFunction(() => document.querySelector('.pr'), null, { timeout: 6000 });
    assert.equal(await p.evaluate(() => document.getElementById('about').hidden), true, 'About closes when Pricing is chosen');
    ok('Pricing and My people are in view without scrolling, and are in About too'); await p.context().close(); }

  // 8. A touch ends the opening at once, and it does not press what lies beneath.
  { const p = await mk(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); });
    await p.goto(BASE + '/'); await p.waitForTimeout(3300); await p.mouse.click(195, 300); await p.waitForTimeout(1200);
    assert.equal(await p.evaluate(() => document.documentElement.classList.contains('intro')), false, 'the opening ended');
    assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(11, 11, 13)', 'back on the chosen shade');
    assert.equal(await p.$eval('.w-rest', e => e.classList.contains('open')), false, 'the other shades stay folded');
    ok('a touch ends the opening at once on the chosen shade'); await p.context().close(); }


  // 9. The line under the name asks for a choice first, then describes the one chosen, and nothing moves.
  { const p = await mk(); await p.goto(BASE + '/'); await p.waitForSelector('#w-tag'); const tag = () => p.$eval('#w-tag', e => e.textContent), top = () => p.$eval('.w-occ', e => Math.round(e.getBoundingClientRect().top));
    const y0 = await top(); assert.equal(await tag(), 'Pick a keepsake or invitation');
    await p.evaluate(() => document.querySelectorAll('[data-type]')[1].click()); await p.waitForTimeout(250); assert.equal(await tag(), 'An invitation they will never forget.'); assert.equal(await top(), y0);
    await p.evaluate(() => document.querySelectorAll('[data-type]')[0].click()); await p.waitForTimeout(250); assert.equal(await tag(), 'A keepsake they can open for years.'); assert.equal(await top(), y0);
    ok('the line under the name asks for a choice, then describes it, with nothing moving'); await p.context().close(); }

  assert.deepEqual(errors, [], 'the page threw:\n' + errors.join('\n'));
  console.log('\nFault checks passed.');
} finally { await browser.close(); server.close(); }
