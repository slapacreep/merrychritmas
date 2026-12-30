// Guardrails for formatting and position: on phones of many sizes, turned both ways, and on a laptop, every screen is checked for
//   - sideways scrolling, and anything that sticks out past the edge of the screen
//   - any piece of writing or any button sitting on top of another
//   - writing that is cut off inside its own button
//   - a star sitting on the writing of an invitation or a keepsake
// Nothing can be released that breaks these.   node tests/layout.mjs   (set CHROME_PATH if Chrome is not found)
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const html = readFileSync(new URL('../source/index.html', import.meta.url));
const server = http.createServer((q, r) => { const page = q.url === '/' || q.url.startsWith('/?'); r.writeHead(page ? 200 : 404, { 'Content-Type': page ? 'text/html' : 'application/json' }); r.end(page ? html : '{}'); }).listen(8820, '127.0.0.1');
const BASE = 'http://127.0.0.1:8820';
const SIZES = (process.env.SIZES ? process.env.SIZES.split(',').map(x => x.split('x').map(Number)) : [[320, 568], [360, 640], [375, 667], [390, 844], [430, 932], [768, 1024], [667, 375], [844, 390], [1280, 800]]);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const problems = [], errors = [];

// Runs inside the page.
function inPage() {
  const W = innerWidth, out = [];
  const SEL = 'button, a, input, select, textarea, h1, h2, h3, p, label, li, td, th, .eyebrow, .w-link';
  const all = [...document.querySelectorAll(SEL)].filter(e => {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    if (e.closest('[hidden], #snow, #cover, .sr-only, option')) return false;
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
    // Something from another layer drawn over it (a page that opens on top) hides it. Writing over writing in the same layer is exactly what this test looks for.
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (cx >= 0 && cy >= 0 && cx < innerWidth && cy < innerHeight) { const t = document.elementFromPoint(cx, cy); const top = n => { while (n && n.parentElement !== document.body) n = n.parentElement; return n; }; if (t && top(t) !== top(e)) return false; }
    const own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) || e.querySelector('svg');
    return own || e.tagName === 'BUTTON';
  });
  // What can really be seen: the part of an element inside every scrolling or clipping box around it.
  const seen = e => {
    let r = e.getBoundingClientRect(), L = r.left, T = r.top, R = r.right, B = r.bottom;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p); if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const q = p.getBoundingClientRect(); L = Math.max(L, q.left); T = Math.max(T, q.top); R = Math.min(R, q.right); B = Math.min(B, q.bottom);
    }
    return R - L > 2 && B - T > 2 ? { left: L, top: T, right: R, bottom: B } : null;
  };
  const name = e => (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + '<' + e.tagName.toLowerCase() + '> "' + (e.textContent || e.value || '').trim().slice(0, 24) + '"';
  const leaves = all.filter(e => !all.some(o => o !== e && e.contains(o)));
  if (document.documentElement.scrollWidth > W + 1) out.push('scrolls sideways by ' + (document.documentElement.scrollWidth - W) + 'px');
  const scrolls = e => { for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') return true; } return false; };
  for (const e of leaves) {
    const r = e.getBoundingClientRect();
    if ((r.left < -1 || r.right > W + 1) && !scrolls(e)) out.push(name(e) + ' sticks out of the screen (' + Math.round(r.left) + ' to ' + Math.round(r.right) + ' of ' + W + ')');
    if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== 'visible' && getComputedStyle(e).textOverflow !== 'ellipsis') out.push(name(e) + ' cuts its own writing off');
  }
  for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) {
    const a = leaves[i], b = leaves[j], x = seen(a), y = seen(b); if (!x || !y) continue; if (a.matches('.oc-more') !== b.matches('.oc-more') && (a.matches('.w-occ-btn') || b.matches('.w-occ-btn'))) continue;   // (More stands in the corner of its own card, on purpose)
    const w = Math.min(x.right, y.right) - Math.max(x.left, y.left), h = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
    if (w > 3 && h > 3 && w * h > 30) out.push(name(a) + ' sits on ' + name(b));
  }
  return out;
}
async function check(p, label) {
  const found = await p.evaluate(inPage);
  const stars = await p.evaluate(() => {
    const m = document.getElementById('message'); if (!m || !window.__nlLights || document.getElementById('play').hidden) return [];
    const els = [...m.querySelectorAll('h1, h2, p, button, .inv-btn, .inv-kind, .inv-pic, img, svg')].filter(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('svg') || e.tagName === 'svg' && false);
    const rects = els.map(e => e.getBoundingClientRect()).filter(r => r.width > 2 && r.height > 2); rects.push(m.getBoundingClientRect());
    const bad = []; window.__nlLights().forEach((l, i) => { for (const r of rects) if (l.x > r.left - 14 && l.x < r.right + 14 && l.y > r.top - 14 && l.y < r.bottom + 14) { bad.push('star ' + (i + 1) + ' at ' + l.x + ',' + l.y + ' sits on the writing'); break; } });
    return bad;
  });
  for (const f of [...found, ...stars]) problems.push(label + ': ' + f);
}
async function page(w, h, init) { const c = await browser.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage(); p.on('pageerror', e => errors.push(String(e))); await p.goto(BASE + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForTimeout(250); return p; }

try {
  for (const [w, h] of SIZES) {
    const L = w + 'x' + h;
    // The first screen, with the other shades open and folded.
    let p = await page(w, h); await check(p, L + ' first screen');
    // The pages that open from the first screen.
    for (const [sel, nm] of [['#ab-pricing', 'pricing'], ['#w-menu', 'menu'], ['#w-biz', 'business']]) {
      const q = await page(w, h); if (nm === 'pricing') { await q.click('#w-menu'); await q.waitForTimeout(700); } if (await q.$(sel)) { await q.click(sel); await q.waitForTimeout(500); await check(q, L + ' ' + nm + ' page'); if (nm === 'business') { await q.click('[data-bzind]').catch(() => {}); await q.waitForTimeout(300); await check(q, L + ' business step 2'); } } await q.context().close();
    }
    // A keepsake, step by step.
    await p.reload(); await p.waitForSelector('[data-type="card"]'); await p.click('[data-type="card"]'); 
    for (let i = 0; i < 12; i++) {
      await p.waitForTimeout(220); await check(p, L + ' keepsake step ' + i);
      if (await p.$('#buy-card')) break;
      const inp = await p.$('#w-input'); if (inp && !(await inp.inputValue())) await inp.fill('Grace');
      const occ = await p.$('[data-occ="christmas"]'); if (occ) await occ.click();
      const ta = await p.$('#c-0'); if (ta && !(await ta.inputValue())) await ta.fill('You are loved.');
      const nx = await p.$('#w-next'); if (!nx || (await nx.isDisabled())) break; await nx.click();
    }
    await p.context().close();
    // An invitation of each kind, the example of it, as it plays.
    p = await page(w, h); await p.click('[data-type="invite"]'); await p.click('#w-next'); await p.waitForSelector('[data-kind]');
    const kinds = await p.$$eval('[data-kind]', els => els.map(e => e.dataset.kind));
    await p.context().close();
    for (const kind of (w === 390 ? kinds : kinds.filter(k => ['wedding', 'funeral', 'other'].includes(k)))) {
      p = await page(w, h); await p.click('[data-type="invite"]'); await p.click('#w-next'); await p.click('[data-kind="' + kind + '"]'); await check(p, L + ' invitation ' + kind + ' step');
      if (await p.$('#w-alt')) { await p.click('#w-alt'); await p.waitForFunction(() => !document.getElementById('play').hidden, null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(1500); await check(p, L + ' invitation ' + kind + ' as it plays');
        // The writing grows after it was placed (a late font, a long name): the stars must move clear of it.
        await p.evaluate(() => { const m = document.getElementById('message'); for (let i = 0; i < 4; i++) { const x = document.createElement('p'); x.className = 'inv-venue'; x.textContent = 'A much longer line of words that arrives late and wraps over several lines of the invitation'; m.insertBefore(x, m.querySelector('.inv-acts') || m.lastChild); } });
        await p.waitForTimeout(500); await check(p, L + ' invitation ' + kind + ' when the writing grows late');
        const n = await p.evaluate(() => (window.__nlLights ? window.__nlLights().length : -1)); if (kind === 'wedding') assert.ok(n >= 1, 'the wedding example has stars to check (' + n + ')'); }
      await p.context().close();
    }
  }
  assert.deepEqual(errors, [], 'the page threw:\n' + errors.join('\n'));
  const uniq = [...new Set(problems)];
  assert.equal(uniq.length, 0, uniq.length + ' layout problems:\n' + uniq.slice(0, 60).join('\n'));
  console.log('Layout checks passed on ' + SIZES.length + ' screen sizes.');
} finally { await browser.close(); server.close(); }
