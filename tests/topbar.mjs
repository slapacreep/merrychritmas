// The top of every page holds its pieces side by side or on rows of their own, never on top of one another and never
// past the edge of the screen: in every language, at every width from a small phone to a desktop.
//   node tests/topbar.mjs
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const ROOT = new URL('../', import.meta.url).pathname, PORT = 8811;
const html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u;
  if (u !== '/' && !u.endsWith('/') && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.woff2') ? 'font/woff2' : u.endsWith('.json') ? 'application/json' : 'application/octet-stream' }); return r.end(readFileSync(f)); }
  r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const WIDTHS = [[320, 640], [360, 740], [390, 844], [430, 932], [768, 1024], [1024, 768], [1440, 900]];
// What must not touch: the menu, the name, and each piece of the bar under it (and on the card, the buttons along its top).
const measure = () => {
  const vis = el => { if (!el) return null; const s = getComputedStyle(el), r = el.getBoundingClientRect(); return s.display === 'none' || s.visibility === 'hidden' || el.hidden || r.width < 1 || r.height < 1 ? null : r; };
  const parts = [];
  const add = (el, name) => { const r = vis(el); if (r) parts.push({ name, l: r.left, r: r.right, t: r.top, b: r.bottom, clip: el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible' }); };
  add(document.getElementById('w-menu'), 'menu'); add(document.getElementById('w-set'), 'settings');
  const br = document.querySelector('#builder .brand-row .brand'); if (br) { const rg = document.createRange(); rg.selectNodeContents(br); const rr = rg.getBoundingClientRect(); if (vis(br)) parts.push({ name: 'name', l: rr.left, r: rr.right, t: rr.top, b: rr.bottom }); }
  document.querySelectorAll('#builder .w-top > *').forEach((el, i) => add(el, (el.id || el.className || 'part') + '#' + i));
  const bad = [];
  for (let i = 0; i < parts.length; i++) {
    const a = parts[i];
    if (a.l < -1 || a.r > innerWidth + 1) bad.push(a.name + ' runs past the edge (' + Math.round(a.l) + '..' + Math.round(a.r) + ')');
    if (a.clip) bad.push(a.name + ' is cut short');
    for (let j = i + 1; j < parts.length; j++) { const b = parts[j], ox = Math.min(a.r, b.r) - Math.max(a.l, b.l), oy = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (ox > 1.5 && oy > 1.5) bad.push(a.name + ' overlaps ' + b.name); }
  }
  return bad;
};
const fails = [];
try {
  const ctx0 = await browser.newContext(); const p0 = await ctx0.newPage();
  await p0.goto('http://127.0.0.1:' + PORT + '/'); await p0.waitForSelector('#w-lang option', { state: 'attached' });
  const langs = await p0.evaluate(() => [...document.querySelectorAll('#w-lang option')].map(o => o.value).filter(Boolean));
  await ctx0.close();
  assert.ok(langs.length >= 20, 'the languages are listed (' + langs.length + ')');
  for (const [W, H] of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => { try { sessionStorage.setItem('nl-intro-seen', '1'); } catch (e) {} });
    const p = await ctx.newPage();
    for (const l of langs) {
      await p.goto('http://127.0.0.1:' + PORT + '/?lg=' + l); await p.waitForSelector('[data-type="card"]');
      await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
      await p.evaluate(() => document.fonts && document.fonts.ready); await p.waitForTimeout(150);
      for (const b of await p.evaluate(measure)) fails.push(W + 'px ' + l + ' (first page): ' + b);
      await p.click('[data-type="card"]'); await p.click('#w-next'); await p.waitForSelector('[data-occ]'); await p.waitForTimeout(200);
      for (const b of await p.evaluate(measure)) fails.push(W + 'px ' + l + ' (occasions): ' + b);
      if (fails.length && process.env.SHOT && !p._shot) { p._shot = 1; await p.screenshot({ path: '/tmp/em/topbar-' + W + '-' + l + '.png' }); }
    }
    await ctx.close();
  }
  if (fails.length) { console.log(fails.slice(0, 40).join('\n')); console.log('(' + fails.length + ' in all)'); }
  assert.equal(fails.length, 0, 'nothing at the top touches anything else or runs off the screen');
  console.log('topbar ok: ' + langs.length + ' languages at ' + WIDTHS.length + ' widths');
} finally { await browser.close(); server.close(); }
