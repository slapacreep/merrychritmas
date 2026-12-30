// Back, pressed again and again, always walks back to the start: it never goes round in a circle between two pages.
// Tried along every way in: a keepsake, an invitation, a business card, and each again after something has been made
// (when going to the first page resets the work, and Back on it brings the work back).
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8779, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] });
const problems = [];
// Where the maker is: its page's heading and kind of page (or the create screen).
const where = (p) => p.evaluate(() => { const qc = document.getElementById('qc-bar'); if (qc && !qc.hidden && document.getElementById('play').classList.contains('qc')) return 'create screen'; return ((document.querySelector('#w-body h1') || {}).textContent || '?').trim(); });
async function fresh() {
  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', e => problems.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  return p;
}
// Press Back until nothing changes; the pages seen must never repeat (A, B, A ...), and it must settle.
async function backWalk(p, tag) {
  const seen = [await where(p)];
  for (let k = 0; k < 10; k++) {
    if (seen[seen.length - 1] === 'create screen') break;
    if (!(await p.isVisible('#w-back'))) break;
    await p.click('#w-back'); await p.waitForTimeout(450);
    const at = await where(p); if (at === seen[seen.length - 1]) break; seen.push(at);
  }
  // (Back on the first page, just after a reset, brings the work back on its own page: from there Back may pass the first
  // page once more, but never twice. Any two pages taken in turn again, or any page three times, is a circle.)
  const pairs = seen.slice(1).map((s, i) => seen[i] + ' > ' + s), loop = pairs.some((x, i) => pairs.indexOf(x) !== i) || seen.some(x => seen.filter(y => y === x).length > 2);
  assert.ok(!loop, tag + ': Back goes round in a circle (' + seen.join(' > ') + ')');
  return seen;
}
async function makeOne(p) {
  await p.click('[data-type="card"]'); await p.waitForSelector('[data-occ]'); await p.click('[data-occ="birthday"]');
  await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 }); await p.waitForTimeout(1200);
  // Home, then the name at the top left: back to the very first page (which has no Back).
  await p.click('.p-top >> text=Back'); await p.waitForTimeout(900); await p.click('#brand-home'); await p.waitForSelector('[data-type="card"]', { timeout: 6000 }); await p.waitForTimeout(500);
  assert.equal(await p.isVisible('#w-back'), false, 'the first page has no Back');
  await p.waitForSelector('[data-type="card"]', { timeout: 6000 });
}
try {
  for (const made of [false, true]) {
    const tag = made ? ' (after making one)' : '';
    // A keepsake: the first page, then its occasions.
    { const p = await fresh(); if (made) await makeOne(p); await p.click('[data-type="card"]'); await p.waitForSelector('[data-occ]'); console.log('keepsake' + tag + ': ' + (await backWalk(p, 'keepsake' + tag)).join(' > ')); await p.context().close(); }
    // An invitation: the first page, then its kinds.
    { const p = await fresh(); if (made) await makeOne(p); await p.click('[data-type="invite"]'); await p.waitForSelector('[data-kind]'); console.log('invitation' + tag + ': ' + (await backWalk(p, 'invitation' + tag)).join(' > ')); await p.context().close(); }
    // A business card: its industry, its brand, then the first page of making.
    { const p = await fresh(); if (made) await makeOne(p); await p.click('#w-biz'); await p.waitForSelector('[data-bzind]'); await p.click('[data-bzind]'); await p.waitForTimeout(400); await p.click('#w-next'); await p.waitForTimeout(500);
      console.log('business' + tag + ': ' + (await backWalk(p, 'business' + tag)).join(' > '));
      await p.context().close(); }
    // A business keepsake: on past its brand pages into the occasions, then back all the way.
    { const p = await fresh(); if (made) await makeOne(p); await p.click('#w-biz'); await p.waitForSelector('[data-bzind]'); await p.click('[data-bzind]'); await p.waitForTimeout(400); await p.click('#w-next'); await p.waitForTimeout(500);
      await p.click('[data-type="card"]'); await p.waitForSelector('[data-occ]', { timeout: 5000 });
      console.log('business, further' + tag + ': ' + (await backWalk(p, 'business, further' + tag)).join(' > ')); await p.context().close(); }
  }
  assert.deepEqual(problems, [], 'no page errors: ' + problems.join(' | '));
  console.log('flowback ok');
} finally { await browser.close(); server.close(); }
