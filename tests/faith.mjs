// Searching by faith: the faith, its people or the word for fasting, typed in any language, brings up everything of that faith.
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8791, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] });
const src = html.toString('utf8'), obj = n => { const a = src.indexOf('var ' + n + ' = {'), z = src.indexOf('};', a); return new Function('return ' + src.slice(a + ('var ' + n + ' = ').length, z + 1))(); };
const FAITHS = obj('FAITHS'), W = obj('FAITH_W'), ORDER = ['islam', 'judaism', 'christianity', 'hinduism', 'sikhism', 'buddhism', 'fasting', 'taoism'];
const problems = [], names = {};
try {
  for (const lang of [...Object.keys(W), 'yue', 'zht'].filter(l => !process.env.L || process.env.L.split(',').includes(l))) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); await ctx.addInitScript(l => { window.NL_STUDIO = 1; try { localStorage.setItem('nl-lang', l); localStorage.setItem('nl-fest-mute', '1'); } catch (e) {} }, lang);
    const p = await ctx.newPage(); p.on('pageerror', e => problems.push(lang + ' ' + e.message));
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); await p.evaluate(l => { const e = document.getElementById('w-lang'); if (e.value !== l) { e.value = l; e.dispatchEvent(new Event('change', { bubbles: true })); } }, lang); await p.waitForFunction(l => (document.documentElement.lang || '').slice(0, 2) === l, lang === 'yue' || lang === 'zht' ? 'zh' : lang.slice(0, 2)); await p.waitForTimeout(1500);
    assert.equal(await p.evaluate(() => document.documentElement.lang.slice(0, 2)), lang === 'yue' || lang === 'zht' ? 'zh' : lang.slice(0, 2), lang + ' is in use');
    for (const [type, attr, side] of [['card', 'occ', 1], ['invite', 'kind', 2]]) {
      await p.evaluate(t => document.querySelector('[data-type="' + t + '"]').click(), type); await p.waitForSelector('#ocq-in'); await p.waitForTimeout(500); await p.click('#ocq-in');
      const here = new Set(await p.$$eval('[data-' + attr + ']', (x, a) => x.map(e => e.dataset[a]), attr)), words = (W[lang] || W.zh).split('|');
      const ask = async (q, i) => { await p.fill('#ocq-in', q); const got = new Set(await p.$$eval('#ocq-out [data-' + attr + ']', (x, a) => x.map(e => e.dataset[a]), attr)), f = ORDER[i], want = FAITHS[f][side].split(' ').concat(f === 'fasting' ? [] : ['prayer']).filter(k => k && here.has(k)); for (const k of want) assert.ok(got.has(k), lang + ': "' + q + '" should bring up ' + k + ', found ' + [...got]); return got; };
      for (let i = 0; i < 7; i++) { if (i === 6 && side === 2) continue; for (const w of [words[i].split(' ').slice(0, lang === 'vi' ? 2 : 1).join(' ')]) { const got = await ask(w, i); if (i === 0) assert.ok(!got.has('hanukkah') && !got.has('christmas'), lang + ': only that faith'); if (i === 1) assert.ok(!got.has('ramadan') && !got.has('christmas') && !got.has('iftar')); } }
      await ask(['Islam', 'jew', 'christian', 'HINDU', 'sikh', 'buddhist'][side], side);
      await ask('Islam', 0); names[lang] = await p.$eval('#ocq-out .gf-h', e => e.textContent); await ask('Jew', 1);
      await p.click('#ocq-x'); await p.click('#w-back'); await p.waitForSelector('[data-type="card"]'); await p.waitForTimeout(700);
    }
    await ctx.close();
  }
  assert.deepEqual(problems, []); console.log('ok faith', JSON.stringify(names));
} catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await browser.close(); server.close(); }
