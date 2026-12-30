// The search bar on the keepsake and invitation pages (each finds only its own cards, in plain groups), and the stars
// of the first page: seven for Kwanzaa, nine for Hanukkah, and every star falling by a wandering path of its own.
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8784, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await ctx.addInitScript(() => { window.NL_STUDIO = 1; });
  const p = await ctx.newPage(); p.on('pageerror', e => problems.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  const shown = () => p.$$eval('#ocq-out [data-occ], #ocq-out [data-kind]', x => x.map(e => e.dataset.occ || e.dataset.kind)), heads = () => p.$$eval('#ocq-out .gf-h', x => x.map(e => e.textContent));
  for (const [type, attr, groups] of [['card', 'data-occ', ['Affection & Special', 'Celebrations & Events', 'Everyday', 'Family & Friends', 'Love', 'Professional', 'Religious']], ['invite', 'data-kind', ['Affection & Special', 'Casual', 'Celebrations & Events', 'Love', 'Professional', 'Religious']]]) {
    await p.click('[data-type="' + type + '"]'); await p.waitForSelector('#ocq-in'); await p.waitForTimeout(500);
    const all = await p.$$eval('[' + attr + ']', (x, a) => x.map(e => e.getAttribute(a)), attr), az = l => l.slice().sort((a, b) => a.replace(/^[‘’]/, '').localeCompare(b.replace(/^[‘’]/, ''), 'en'));
    assert.equal(await p.textContent('#w-body h1'), type === 'card' ? 'Pick a Keepsake' : 'Pick your Invitation'); assert.equal(await p.$('[data-drafts]'), null, 'drafts are in the Tracker');
    const names = () => p.$$eval('#w-body .w-occ:not([hidden]) [' + attr + ']', x => x.map(b => b.lastElementChild.textContent)), flat = await names(); assert.equal(flat.length, all.length, 'every one is shown'); assert.equal(flat.shift(), 'Custom', 'Custom first'); if (type === 'invite') assert.equal(flat.shift(), 'Open invite', 'Open invite straight after Custom'); assert.deepEqual(flat, az(flat), 'A to Z');
    // The filter: All and the categories; one chosen shows only its own.
    const pick = async g => { await p.click('#ocq-b'); assert.equal(await p.isVisible('#ocq-m'), true); const items = await p.$$eval('#ocq-m span', x => x.map(e => e.textContent)); assert.deepEqual(items, ['All', ...groups]); await p.click('#ocq-m [data-ocqc="' + g + '"]'); assert.equal(await p.isVisible('#ocq-m'), false, 'and it closes'); };
    await pick('around'); assert.deepEqual(await heads(), ['Celebrations & Events']); assert.ok((await shown()).includes('kwanzaa')); assert.ok(!(await shown()).includes('love')); let some = (await names()).filter(n => n !== 'Open invite'); assert.deepEqual(some, az(some));
    await pick('rel'); const f = await p.$$eval('#ocq-out .ocq-f', x => x.map(e => e.textContent)); assert.deepEqual(f, type === 'card' ? ['All faiths', 'Buddhism', 'Christianity', 'Hinduism', 'Islam', 'Judaism', 'Sikhism'] : ['All faiths', 'Christianity', 'Hinduism', 'Islam', 'Judaism'], 'a title for each faith');
    const seen = []; for (const g of ['around', ...(type === 'card' ? ['every', 'fam'] : ['cas']), 'kind', 'love', 'prof', 'rel']) { await pick(g); const s = await shown(); seen.push(...s); if (g === 'kind') assert.ok(s.includes(type === 'card' ? 'gift' : 'funeral')); if (g === 'prof' && type === 'card') assert.ok(s.includes('bizcard')); if (g === 'spec' && type !== 'card') assert.ok(s.includes('babyshower')); if (g === 'cas') assert.ok(s.includes('comeover')); }
    assert.deepEqual(seen.sort(), all.filter(k => k !== 'other').sort(), 'every card is in one category'); if (type === 'card') { assert.ok(!all.includes('comeover')); assert.equal(all.filter(k => k.startsWith('to') && k !== 'todo').length, 18); }
    await p.click('#ocq-b'); await p.keyboard.press('Escape'); assert.equal(await p.isVisible('#ocq-m'), false);
    await p.fill('#ocq-in', type === 'card' ? 'MOTHERS' : 'game'); assert.deepEqual(await shown(), [type === 'card' ? 'mothers' : 'games'], 'found by name in every category, whatever the capitals and the apostrophe');
    await p.fill('#ocq-in', type === 'card' ? 'movie' : 'recipe'); assert.deepEqual(await shown(), ['other'], 'what is on the other page is not found here'); assert.match(await p.textContent('.ocq-0'), /Nothing found/);
    await p.click('#ocq-x'); assert.equal(await p.isVisible('#ocq-out'), false); assert.deepEqual(await p.$$eval('[' + attr + ']', (x, a) => x.map(e => e.getAttribute(a)), attr), all, 'closed, the page is as it was');
    await p.fill('#ocq-in', 'wedding'); await p.click('#w-back'); await p.waitForSelector('[data-type="card"]'); await p.waitForTimeout(900);
  }
  // Only as many as the celebration has, coming down one after another, the top one first, each to its own spot in the arch, and staying there.
  const src = html.toString('utf8'), a = src.indexOf('  function fallStep('), z = src.indexOf('  // The black star is the same star', a); assert.ok(a > 0 && z > a);
  const at = src.match(/function archAt\(i, n\) \{.*\}/)[0], run = k => new Function(`var W = 396, H = 780, FDT = 3, SKY = { margin: 22, wrap: 30, fallGap: 90, pace: [0.085, 0.195] }, ARCH_N = { hanukkah: 9, kwanzaa: 7 }, skyShown = 1, skyT0 = 0, reduced = false, part = x => x % 1, lerp = (r, t) => r[0] + (r[1] - r[0]) * t, NATNOW = 'cel:${k}:black', skyStars = Array.from({ length: 20 }, (_, i) => ({ y: i * 30, x: 10, e: 1, p: i }));
    ${at}
    ${src.slice(a, z)}
    var N = ARCH_N['${k}'], P = Array.from({ length: N }, (_, i) => [40 + i * 300 / (N - 1), 160 + Math.abs(i - (N - 1) / 2) * 20]), first = []; landArchSpots = () => P;
    for (var now = 5000; now < 60000; now += 50) { waveStep(now, '${k}'); skyStars.forEach((m, i) => { if (m.wv === 1 && first[i] === undefined) first[i] = now; }); }
    return { c: FEW, P: P, first: first, seen: skyStars.filter(m => m.e > 0).map(m => [m.x, m.y]) };`)();
  for (const [k, n] of [['kwanzaa', 7], ['hanukkah', 9]]) { const o = run(k);
    assert.equal(o.seen.length, n, k + ': as many as it has'); assert.deepEqual(o.seen.map(v => v.map(Math.round).join()).sort(), o.P.map(v => v.map(Math.round).join()).sort(), 'one in every spot'); assert.deepEqual(o.seen[0], o.P[(n - 1) / 2], 'the first at the top');
    assert.ok(o.first.every((v, i) => !i || v > o.first[i - 1]), 'one by one ' + o.first); }
  const F = run('kwanzaa').c.kwanzaa, cnt = v => F.filter(x => x === v).length; assert.deepEqual([cnt(-1), cnt(2), cnt(3), F.length], [1, 3, 3, 7], 'one black, three red, three green');
  // The same fall is used everywhere: the first page, the maker's pages and the keepsake itself.
  assert.ok((src.match(/fallStep\(/g) || []).length >= 5); assert.ok(!/l\.y \+= l\.v \* FDT/.test(src));
  assert.deepEqual(problems, [], 'no page errors');
  console.log('pagesearch ok');
} finally { await browser.close(); server.close(); }
