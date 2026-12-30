// The site has a look of its own: no celebration's colour, stars or music until its field is pressed, and none at all on a day with
// no celebration. The box never covers the name. Scenes and the new sets go with the link to whoever it is sent to.
import assert from 'node:assert/strict'; import http from 'node:http'; import { chromium } from 'playwright'; import { readFileSync, existsSync } from 'node:fs'; import { webcrypto as W, createHash } from 'node:crypto';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8807, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const pair = await W.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), jwk = await W.subtle.exportKey('jwk', pair.publicKey), sign = async b => Buffer.from(await W.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, Buffer.from(createHash('sha256').update(b).digest('hex')))).toString('base64url');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled', '--autoplay-policy=no-user-gesture-required'] }), problems = [];
const home = async (look, day, vw, vh, lg = 'en') => {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, locale: 'en-GB', timezoneId: 'Europe/London' }), p = await ctx.newPage(); p.on('pageerror', e => problems.push([look, day, vw, lg, e.message].join(' ')));
  await ctx.addInitScript(([l, day, lg]) => { window.NL_STUDIO = 1; localStorage.setItem('nl-font', l); if (lg !== 'en') localStorage.setItem('nl-lang', lg); const D = Date, off = new D(day + 'T12:00:00Z').getTime() - D.now(); window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } }; }, [look, day, lg]);
  await p.goto('http://127.0.0.1:' + PORT + '/' + (lg === 'en' ? '' : '?lg=' + lg)); await p.waitForSelector('[data-type="card"]', { state: 'attached' }); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 20000 }); await p.waitForTimeout(700); return { ctx, p };
};
const seen = p => p.evaluate(() => { const b = document.querySelector('#w-fest'); return { box: !!(b && !b.hidden && b.offsetParent), on: b && b.getAttribute('aria-pressed') === 'true', bg: getComputedStyle(document.querySelector('#stage') || document.body).backgroundColor + document.documentElement.style.getPropertyValue('--bg') }; });
const free = p => p.evaluate(() => { const h = document.querySelector('.w-body h1'), r = document.createRange(); r.selectNodeContents(h); const a = r.getBoundingClientRect(), c = document.querySelector('#fest .fest-card').getBoundingClientRect(); return { over: !(c.left >= a.right - 1 || c.right <= a.left + 1 || c.top >= a.bottom - 1 || c.bottom <= a.top + 1), inside: c.left >= -1 && c.right <= innerWidth + 1 && c.bottom <= innerHeight + 1 && c.top >= 0, x: !!document.querySelector('#fest-x').offsetParent, wide: document.documentElement.scrollWidth <= innerWidth + 1 }; });
try {
  if (!process.env.LINK) {
  // a day with nothing to celebrate: no field, in any language
  for (const lg of ['en', 'ar']) { const { ctx, p } = await home('c', '2027-01-19', 390, 844, lg); assert.equal((await seen(p)).box, false, 'no field on an ordinary day ' + lg); await ctx.close(); }
  for (const look of ['c', 'm', 'k', 'r']) {
    const plain = await home(look, '2027-01-19', 390, 844), a = await seen(plain.p); await plain.ctx.close();
    const { ctx, p } = await home(look, '2026-12-28', 390, 844), b = await seen(p); assert.ok(b.box && !b.on, look + ': the field is there, not pressed'); assert.equal(b.bg, a.bg, look + ': the page has its own colour until then');
    await p.click('#w-fest'); await p.waitForSelector('#fest .fest-card', { state: 'visible' }); await p.waitForTimeout(1500); const d = await seen(p); assert.ok(d.on, look); if (look === 'k') assert.equal(d.bg, a.bg, 'Cool stays black, whatever the day'); else assert.notEqual(d.bg, a.bg, look + ': pressed, it takes the colour'); assert.equal(await p.getAttribute('#fest-snd', 'aria-pressed'), 'true', look + ': and the music plays');
    const f = await free(p); assert.ok(!f.over && f.inside && f.x && f.wide, look + ' ' + JSON.stringify(f));
    await p.click('#fest-x'); await p.waitForTimeout(1200); const e = await seen(p); assert.ok(!e.on, look); assert.equal(e.bg, a.bg, look + ': the box closed, the page is back in its own colours'); await ctx.close();
  }
  for (const [vw, vh, lg] of [[320, 568, 'en'], [360, 640, 'ta'], [390, 844, 'ar'], [390, 844, 'de'], [390, 844, 'ja'], [768, 1024, 'el'], [1280, 800, 'en'], [1440, 900, 'he'], [844, 390, 'en']]) { const { ctx, p } = await home('c', '2026-12-28', vw, vh, lg); await p.click('#w-fest'); await p.waitForSelector('#fest .fest-card', { state: 'visible' }); await p.waitForTimeout(1500); const f = await free(p); assert.ok(!f.over && f.x && f.wide && f.inside, [vw, vh, lg].join(' ') + ' ' + JSON.stringify(f)); await ctx.close(); }
  }
  // a scene and a set travel with the link
  const { ctx, p } = await home('c', '2026-12-28', 390, 844), press = s => p.evaluate(s => document.querySelector(s).click(), s);
  await press('[data-type="card"]'); await p.waitForSelector('[data-occ="birthday"]', { state: 'attached' }); await p.waitForTimeout(500); await press('[data-occ="birthday"]'); await p.waitForSelector('#qc-pager', { state: 'visible', timeout: 25000 }); await p.waitForTimeout(1200);
  await press('[data-qc="colours"]'); await p.waitForSelector('[data-qscn="sw"]', { state: 'attached' }); assert.equal(await p.$('[data-qscn="lon"]'), null, 'no scene at the foot of the page'); await press('[data-qscn="sw"]'); await p.waitForTimeout(300); assert.equal((await p.evaluate(() => window.__studio.card())).sn, 'sw');
  await press('[data-qpage="2"]'); await p.waitForTimeout(900);
  for (const fx of ['ft', 'xf', 'k600', 'xt', 'jj']) {
    const c = await p.evaluate(fx => ({ ...window.__studio.card(), fx }), fx), raw = Buffer.from(JSON.stringify({ ...c, v: 1 })).toString('base64url'), q = await ctx.newPage(); await q.addInitScript(k => { window.NL_PUB = [k]; window.NL_SHOP = true; }, jwk); q.on('pageerror', e => problems.push('sent ' + fx + ' ' + e.message));
    await q.goto('http://127.0.0.1:' + PORT + '/k/birthday#' + raw + '.' + await sign(raw)); await q.waitForSelector('#cover', { timeout: 20000 }); await q.waitForTimeout(1500); await q.mouse.click(195, 400); await q.waitForTimeout(4500);
    for (let i = 0; i < 30 && !(await q.evaluate(() => window.__studio.lights().some(l => l.cu))); i++) { const at = await q.evaluate(() => { const l = window.__studio.lights().find(l => l.state === 0 && l.out); return l ? [l.x, l.y] : null; }); if (at && at[1] > 100) await q.mouse.click(...at); await q.waitForTimeout(700); }
    assert.ok(await q.evaluate(() => window.__studio.lights().some(l => l.cu)), fx + ' opens as a drawing'); await q.waitForTimeout(1200); const k = await q.evaluate(() => window.__studio.lights().filter(l => l.cu).map(l => l.cu.k)); if (fx === 'k600') assert.ok(k.every(x => +x === 600), 'one drawing only: ' + k); if (process.env.SHOT) await q.screenshot({ path: '/tmp/sh/br_' + fx + '.jpg', type: 'jpeg', quality: 86 }); await q.close();
  }
  await ctx.close(); assert.deepEqual(problems, []); console.log('brand ok');
} finally { await browser.close(); server.close(); }
