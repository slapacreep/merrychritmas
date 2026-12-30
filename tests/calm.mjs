// Calm and Meditation: the questions one at a time, what is kept, and what stops them. And every
// tracker carries its advice.
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8782, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const problems = [];
try {
  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB' })).newPage(); p.on('pageerror', e => problems.push(e.message));
  await p.addInitScript(() => { try { localStorage.setItem('nl-eg', 'off'); } catch (e) {} });
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
  await p.click('[data-type="tracker"]'); await p.waitForTimeout(300); if (!(await p.$('.trk-row'))) await p.click('#w-next'); await p.waitForSelector('.trk-row [data-trk]');
  const open = async k => { await p.click('#w-back'); await p.click('[data-trk="' + k + '"]'); await p.waitForSelector('.tk-ico'); };
  const say = async t => { await p.fill('#wz-t', t); await p.click('[data-wz="next"]'); };
  await p.click('[data-trk="calm"]'); await p.waitForSelector('.tk-ico'); const toWords = async () => { await p.click('[data-wz="go"]'); await p.click('.wz-sc [data-v="9"]'); await p.click('[data-wz="next"]'); await p.click('[data-wz="next"]'); await p.click('[data-v="Tired"]'); };
  // Words that mean danger stop the questions, show where to turn, and are not kept.
  for (const w of ['I want to kill myself', 'they would be better off, I want to die', 'I am going to hurt him']) { await toWords(); await say(w); await p.waitForSelector('.wz-help'); assert.match(await p.textContent('.wz-help'), /999[\s\S]*116 123/); await p.click('[data-wz="x"]'); }
  assert.ok(!(await p.evaluate(() => JSON.stringify(localStorage))).includes('kill myself'));
  // Calm, all the way through; an everyday phrase does not stop it.
  await toWords(); await say('This traffic is killing me'); assert.equal(await p.$$eval('.wz-help', a => a.length), 0); await say('A break'); await p.click('[data-v="Partly"]'); await p.click('[data-v="Go for a walk"]'); await p.click('.wz-sc [data-v="4"]'); await p.click('[data-wz="next"]');
  assert.match(await p.textContent('.tk-w'), /Eased1 \/ 1[\s\S]*Most oftenTired/);
  // Meditation: under a minute is not kept; a sitting that reaches its end is.
  await open('medit'); await p.click('[data-md="min"][data-v="3"]'); await p.click('[data-md="go"]'); assert.match(await p.textContent('#md-t'), /^(3:00|2:59)$/); await p.click('[data-md="end"]'); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('nl-t-medit') || '[]').length), 0);
  await p.click('[data-md="go"]'); await p.evaluate(() => { const n = Date.now; Date.now = () => n() + 200000; }); await p.waitForFunction(() => !document.getElementById('md-t'), null, { timeout: 5000 }); assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('nl-t-medit')).map(x => x.n)), [3]); assert.match(await p.textContent('.tk-w'), /Days in a row1/);
  // Every tracker has its advice; the health ones say to speak to a professional.
  await p.click('#w-back'); const all = await p.$$eval('.trk-row [data-trk]', l => l.map(b => b.dataset.trk)); assert.ok(all.length > 30);
  for (const k of all) { await p.click('[data-trk="' + k + '"]'); const t = await p.waitForSelector('[data-adv="' + k + '"]', { timeout: 4000 }).then(e => e.textContent(), () => ''); assert.ok(t.length > 40, 'advice in ' + k); if (['gym', 'medicine', 'period', 'sleep', 'calm', 'medit', 'meals', 'diet'].includes(k)) assert.match(t, /speak to a doctor/, k); await p.click('#w-back'); await p.waitForSelector('.trk-row'); }
  assert.deepEqual(problems, []); console.log('calm ok');
} finally { await browser.close(); server.close(); }
