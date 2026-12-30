// The stars' messages: written for each occasion, a sweeter set in Cute, in the card's language, and never over the maker's own.
import assert from 'node:assert/strict'; import http from 'node:http'; import { chromium } from 'playwright'; import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8802, html = readFileSync(ROOT + 'source/index.html', 'utf8');
const MSG = JSON.parse(/^  var MSG = (\{.*\});$/m.exec(html)[1]), INV = JSON.parse(/^  var INV_MSG = (\{.*\});$/m.exec(html)[1]);
// Every keepsake with stars of its own has its lines, none said twice within an occasion, none too long, no comma before "and".
for (const o of [MSG, INV]) for (const k in o) for (const L of o[k]) if (L) { assert.equal(new Set(L).size, L.length, k); for (const x of L) { assert.ok(x.length <= 64, k + ': ' + x); assert.doesNotMatch(x, /, and\b|\u2014/, x); assert.match(x, /[.!?]$/, x); } }
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] }), problems = [];
const make = async (look, lg, occ, inv) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, locale: 'en-GB' }), p = await ctx.newPage(); p.on('pageerror', e => problems.push(look + lg + occ + ': ' + e.message)); await ctx.addInitScript(l => localStorage.setItem('nl-font', l), look);
  await p.goto('http://127.0.0.1:' + PORT + '/?lg=' + lg); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); await p.waitForTimeout(900);
  await p.evaluate(i => document.querySelector(i ? '[data-type="invite"], [data-type="invitation"]' : '[data-type="card"]').click(), !!inv); const s = inv ? `[data-kind="${occ}"]` : `[data-occ="${occ}"]`; await p.waitForSelector(s, { state: 'attached' }); await p.waitForTimeout(700); await p.evaluate(s => document.querySelector(s).click(), s);
  await p.waitForSelector('#qc-pager', { state: 'visible', timeout: 25000 }); await p.waitForTimeout(1200); return p;
};
const words = p => p.evaluate(async () => { document.querySelector('[data-qc="words"]').click(); await new Promise(r => setTimeout(r, 700)); const a = [...document.querySelectorAll('#qc-pop input, #qc-pop textarea')].map(n => n.value).filter(Boolean); return a; });
try {
  let p = await make('r', 'en', 'graduation'); assert.match(await p.evaluate(() => document.querySelector('#play').textContent), /Congratulations, you did it!/); let w = await words(p); assert.ok(MSG.graduation[1].every(x => w.includes(x)), JSON.stringify(w)); await p.context().close();
  p = await make('c', 'en', 'graduation'); w = await words(p); assert.ok(MSG.graduation[0].every(x => w.includes(x)), JSON.stringify(w)); await p.context().close();
  for (const [look, lg, re] of [['r', 'de', /Glückwunsch, du hast es geschafft!/], ['r', 'ar', /مبارك، لقد فعلتموها!/]]) { p = await make(look, lg, 'graduation'); assert.match(await p.evaluate(() => document.querySelector('#play').textContent), re); w = await words(p); assert.ok(!w.some(x => MSG.graduation[1].includes(x)), 'none in English'); assert.ok(w.length >= 6); if (lg === 'de') assert.ok(w.includes('Tschüss Hausaufgaben, hallo Nickerchen.'), JSON.stringify(w)); await p.context().close(); }
  p = await make('r', 'en', 'party', true); w = await words(p); assert.ok(INV.party[1].slice(0, 3).every(x => w.includes(x)), JSON.stringify(w)); await p.context().close();
  p = await make('c', 'fr', 'dinner', true); w = await words(p); assert.ok(w.includes('N’apportez que votre appétit.') || w.includes('Venez avec faim et restez tard.'), JSON.stringify(w)); await p.context().close();
  p = await make('c', 'hi', 'sangeet', true); w = await words(p); assert.ok(w.includes('ढोलक की थाप पर मिलते हैं।'), JSON.stringify(w)); await p.context().close();
  // Who celebrates it: the last line under each celebration's description, in the page's language; a retirement is no longer an invitation.
  for (const [lg, t, k, line] of [['en', 'card', 'ramadan', 'Kept by Muslims.'], ['fr', 'card', 'christmas', 'Célébré par les chrétiens et par beaucoup d’autres dans le monde.'], ['de', 'invite', 'thanksgiving', 'In den USA und Kanada gefeiert.']]) {
    const c = await browser.newContext({ viewport: { width: 390, height: 780 }, locale: 'en-GB' }), q = await c.newPage(); await q.goto('http://127.0.0.1:' + PORT + '/?lg=' + lg); await q.waitForSelector('[data-type="card"]'); await q.waitForTimeout(1500);
    await q.evaluate(t => document.querySelector('[data-type="' + t + '"]').click(), t); await q.waitForSelector('[data-tell="' + k + '"]', { state: 'attached' }); await q.waitForTimeout(700); assert.equal(await q.$$eval('[data-kind="retirement"]', a => a.length), 0);
    await q.evaluate(k => document.querySelector('[data-tell="' + k + '"]').click(), k); await q.waitForTimeout(600); assert.equal(await q.$eval('.oc-tell.on > div > p:last-child', n => n.textContent), line); await c.close();
  }
  assert.deepEqual(problems, []); console.log('messages ok');
} finally { await browser.close(); server.close(); }
