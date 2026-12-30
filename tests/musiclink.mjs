// Music: the site's own tunes, or a track of one's own. No link to another music service is asked for or played, and an old draft
// that carries one simply plays its own tune.
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8779, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await ctx.addInitScript(() => { window.NL_STUDIO = 1; });
  const p = await ctx.newPage(); p.on('pageerror', e => problems.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  // A draft made when a link could be pasted.
  await p.evaluate(() => { const k = 'nice-list-draft-7', d = JSON.parse(localStorage.getItem(k) || '{}'); d.lk = { sp: 'yt/dQw4w9WgXcQ' }; localStorage.setItem(k, JSON.stringify(d)); }); await p.reload(); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  const out = []; p.on('request', q => { if (/spotify|youtube|apple\.com|soundcloud/.test(q.url())) out.push(q.url()); });
  await p.click('[data-type="card"]'); await p.waitForSelector('[data-occ="birthday"]'); await p.click('[data-occ="birthday"]');
  await p.waitForSelector('[data-qc="music"]', { timeout: 20000 }); await p.waitForTimeout(600);
  await p.click('[data-qc="music"]'); await p.waitForSelector('#qc-pop [data-qtune]');
  assert.equal(await p.$('#qc-sp'), null, 'no box for a link'); assert.equal(await p.$('iframe'), null); assert.ok(await p.$('[data-qc="ownmusic"]'), 'a track of one\u2019s own can still be added');
  assert.ok(!/spotify|youtube|music link/i.test(await p.textContent('#qc-pop')));
  assert.equal(await p.evaluate(() => JSON.stringify(window.__studio.card().lk || {}).includes('dQw4')), false, 'an old link is not carried on');
  assert.match(readFileSync(ROOT + 'public/_headers', 'utf8'), /frame-src 'none';/, 'the page may open no frame of another site');
  assert.deepEqual(out, []);
  assert.deepEqual(problems, [], 'no page errors');
  console.log('musiclink ok');
} finally { await browser.close(); server.close(); }
