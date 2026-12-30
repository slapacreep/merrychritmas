// The extra languages load on demand: one small file when chosen, right-to-left where it should be, English if the file is missing.
//   node tests/lang.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8797, BASE = 'http://127.0.0.1:' + PORT;
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--var', 'ALLOW_FREE:1'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} }; process.on('exit', stop);
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
  const LANGS = ['ar', 'es', 'zh', 'de', 'fa', 'he', 'it', 'ja', 'ko', 'nl', 'pl', 'sw', 'ta', 'th', 'vi', 'ms', 'fil', 'ro', 'uk', 'el', 'yue', 'zht'], RTL = ['ar', 'fa', 'he'], problems = [];
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage(); p.on('pageerror', e => problems.push(e.message));
  await p.goto(BASE + '/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  assert.equal(await p.$$eval('#w-lang option', o => o.length), 32, 'English in two spellings, eleven built-in and nineteen extra languages are offered');
  for (const l of LANGS) {
    const pack = JSON.parse(readFileSync(ROOT + 'public/lang/' + l + '.json', 'utf8')), want = pack.r['Back'];
    const hit = p.waitForResponse(r => r.url().endsWith('/lang/' + l + '.json') && r.ok());
    await p.selectOption('#w-lang', l); await hit; await p.waitForTimeout(150);
    assert.equal(await p.evaluate(() => document.documentElement.lang), l === 'zh' ? 'zh-Hans' : l === 'yue' ? 'zh-Hant-HK' : l === 'zht' ? 'zh-Hant-TW' : l);
    assert.equal(await p.evaluate(() => document.documentElement.dir), RTL.includes(l) ? 'rtl' : 'ltr', l + ' direction');
    assert.equal((await p.textContent('#w-back')).trim(), want, l + ' translates the buttons');
  }
  // A language already chosen opens on reload, and stays chosen.
  await p.selectOption('#w-lang', 'he'); await p.waitForTimeout(200); await p.reload(); await p.waitForSelector('#w-back', { state: 'attached' });
  assert.equal(await p.evaluate(() => document.documentElement.dir), 'rtl', 'a saved extra language opens as it was left');
  // A missing file leaves the page in English and says nothing alarming.
  const q = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); q.on('pageerror', e => problems.push('missing: ' + e.message));
  await q.route('**/lang/pl.json', r => r.abort());
  await q.goto(BASE + '/'); await q.selectOption('#w-lang', 'pl'); await q.waitForTimeout(600);
  assert.equal(await q.evaluate(() => document.documentElement.lang), 'en', 'English stays if the file cannot load');
  await b.close(); assert.deepEqual(problems, []); console.log('languages ok');
} finally { stop(); }
