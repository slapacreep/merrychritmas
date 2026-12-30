// Words never stand outside their box: every button, card, tile and field with an edge, on every page of the maker and
// the tracker, on the narrowest phone and an ordinary one, in short words and long.
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8787, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(u === '/' ? 200 : 404, { 'Content-Type': 'text/html' }); r.end(u === '/' ? html : ''); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] }), bad = new Map();
const LOOK = () => {
  const out = [], tw = document.createTreeWalker(document.body, 4), rg = document.createRange(); let n;
  while ((n = tw.nextNode())) {
    if (!n.nodeValue.trim()) continue; const p = n.parentElement; if (!p || p.closest('script, style, svg, [hidden], .sr, .sr-only, option, #snow, [aria-hidden="true"]') || !p.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    // The nearest thing around it with an edge of its own that can be seen.
    let b = p; while (b && b !== document.body) { const c = getComputedStyle(b); if ((parseFloat(c.borderLeftWidth) > 0 && !/, 0\)|transparent/.test(c.borderLeftColor) && parseFloat(c.borderRightWidth) > 0) || c.overflowX === 'auto' || c.overflowX === 'scroll') break; b = b.parentElement; }
    if (!b || b === document.body) continue; const c = getComputedStyle(b); if (c.overflowX === 'auto' || c.overflowX === 'scroll') { if (b.id !== 'w-body') continue; }
    rg.selectNodeContents(n); const t = rg.getBoundingClientRect(), r = b.getBoundingClientRect(); if (!t.width || !r.width) continue;
    if (t.left < r.left - 0.5 || t.right > r.right + 0.5 || (b.id !== 'w-body' && c.overflowY !== 'auto' && c.overflowY !== 'scroll' && (t.top < r.top - 3 || t.bottom > r.bottom + 3))) out.push((b.id ? '#' + b.id : '.' + String(b.className).split(' ').slice(0, 3).join('.')) + ' "' + n.nodeValue.trim().slice(0, 30) + '" ' + Math.round(Math.max(r.left - t.left, t.right - r.right)) + '/' + Math.round(Math.max(r.top - t.top, t.bottom - r.bottom)));
  }
  return [...new Set(out)];
};
try {
  const one = async ([w, lang]) => {
    const p = await (await browser.newContext({ viewport: { width: w, height: 760 }, locale: lang === 'en' ? 'en-GB' : lang })).newPage(); await p.addInitScript(l => { try { sessionStorage.setItem('nl-intro-seen', '1'); } catch (e) {} }, lang);
    p.setDefaultTimeout(4000); const look = async at => { if (process.env.LIST) console.log('.', at, w, lang, Math.round(performance.now() / 1000)); await p.waitForTimeout(60); for (const x of await p.evaluate(LOOK)) if (!bad.has(x)) { bad.set(x, at + ' ' + w + ' ' + lang); if (process.env.LIST) console.log(at, w, lang, '|', x); } };
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); await p.waitForTimeout(700); await look('first');
    await p.click('#w-set'); await p.waitForTimeout(600); await look('settings'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await p.evaluate(() => { const s = document.getElementById('w-set'); if (s.getAttribute('aria-expanded') === 'true') s.click(); });
    for (const type of ['card', 'invite']) { await p.click('[data-type="' + type + '"]'); await p.click('#w-next'); await look(type + ' kinds'); await p.click(type === 'card' ? '[data-occ="countdown"]' : '[data-kind="wedding"]');
      for (let i = 0; i < 16; i++) { if (await p.$eval('#w-next', b => b.disabled || !b.offsetWidth).catch(() => true)) break; if (!(await p.click('#w-next', { timeout: 1200 }).then(() => 1, () => 0))) break; if (await p.isVisible('#w-input').catch(() => false)) await p.fill('#w-input', 'Alexandria'); if (await p.isVisible('#iv-date').catch(() => false)) { await p.fill('#iv-date', '2031-06-12'); await p.fill('#iv-time', '19:30'); await p.fill('#iv-venue', 'The Laurels'); } await look(type + ' ' + i); }
      await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); await p.waitForTimeout(400); }
    await p.click('[data-type="tracker"]').catch(() => {}); if (!(await p.$('.trk-row'))) await p.click('#w-next').catch(() => {}); await p.waitForSelector('.trk-row [data-trk]'); await look('tracker');
    for (const k of await p.$$eval('.trk-row [data-trk]', a => a.map(b => b.dataset.trk))) { await p.click('[data-trk="' + k + '"]'); await p.waitForTimeout(150); await look('tracker ' + k); for (let i = 1; i < 6; i++) { const more = await p.evaluate(i => { const t = document.querySelectorAll('.tk-tabs [role="tab"]')[i]; if (t) t.click(); return !!t; }, i); if (!more) break; await look('tracker ' + k + ' tab ' + i); } await p.click('#w-back'); await p.waitForSelector('.trk-row [data-trk]'); }
    await p.context().close();
  };
  const ALL = process.env.LIST === '1' ? [[320, 'en']] : [[320, 'en'], [390, 'en'], [320, 'de'], [320, 'ru'], [360, 'ta'], [360, 'ar']]; await Promise.all([0, 1].map(async i => { for (let j = i; j < ALL.length; j += 2) await one(ALL[j]); }));
  if (!process.env.LIST) assert.deepEqual([...bad].map(x => x[1] + ' ' + x[0]), []);
  console.log('boxes ok');
} finally { await browser.close(); server.close(); }
