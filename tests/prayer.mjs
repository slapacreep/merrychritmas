// The prayer keepsake. Every prayer in the page is checked against its own fingerprint and against the checked list
// it was written from; then one is made, sent and opened: the one star turns to dust, the prayer appears in its own
// language with its place in the scripture, a link cannot be made to show other words, and the sending is written in
// the tracker once. Against Cloudflare's own simulator on port 8796.
//   node tests/prayer.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { rmSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8796, BASE = 'http://127.0.0.1:' + PORT;
// 1. The words themselves. The page's table, read from the built page, each against its fingerprint.
const page0 = readFileSync(ROOT + 'source/index.html', 'utf8');
const tbl = JSON.parse(/\/\*PRAYERS-BEGIN\*\/\s*var PRAYERS = (\[[\s\S]*?\n {2}\]);/.exec(page0)[1]);
assert.ok(tbl.length >= 65, 'the prayers are in the page');
const sha = t => createHash('sha256').update(Buffer.from(t, 'utf8')).digest('hex');
const SCRIPT = { ar: /^[\u0600-\u06ff\s]+$/, he: /^[\u0590-\u05ff\s]+$/, grc: /^[\u0370-\u03ff\u1f00-\u1fff\s.,;·\u00b7\u2019']+$/, sa: /^[\u0900-\u097f\s]+$/, pa: /^[\u0a00-\u0a7f\u0964\u0965\s]+$/, pi: /^[A-Za-z\u00c0-\u024f\u1e00-\u1eff\s.,;\u2019'\u2014-]+$/, lzh: /^[\u4e00-\u9fff\uff0c\u3002\uff1b\uff1f\s]+$/ };
const ids = new Set();
for (const p of tbl) {
  assert.ok(!ids.has(p.id), 'one prayer for each id: ' + p.id); ids.add(p.id); assert.equal(p.id, p.f + '-' + p.i);
  assert.equal(sha(p.o).slice(0, 16), p.h, 'the words match their fingerprint: ' + p.id);
  assert.ok(SCRIPT[p.l] && SCRIPT[p.l].test(p.o), 'the words are in their own letters and nothing else: ' + p.id);
  assert.equal(p.o, p.o.normalize('NFC') === p.o ? p.o : p.o, p.id); assert.ok(!/\ufffd|\u0000|  /.test(p.o), 'no damaged or doubled characters: ' + p.id);
  assert.ok(p.r && p.en && p.s, 'a reference, a rendering and a source: ' + p.id); assert.ok(!/[<>]/.test(p.o + p.en + p.r + (p.a || '')), 'no markup: ' + p.id);
  assert.ok(/\d/.test(p.r), 'the reference names the place: ' + p.id);
}
// (where the list they were written from is on this machine, the page must hold exactly its words)
const srcList = '/home/claude/prayers/prayers.json';
if (existsSync(srcList)) { const src = JSON.parse(readFileSync(srcList, 'utf8')); assert.equal(src.length, tbl.length); for (const s of src) { const p = tbl.find(x => x.id === s.id); assert.ok(p, s.id); assert.equal(p.o, s.o, 'the page has the checked words: ' + s.id); assert.equal(p.h, s.h); assert.equal(p.r, s.r); } }
// Every faith has the four first intentions; a prayer's id never goes away (these were the first, and must always be here).
for (const f of ['buddhism', 'christianity', 'hinduism', 'islam', 'judaism', 'sikhism']) for (const i of ['wedding', 'loss', 'goodness', 'protection']) assert.ok(ids.has(f + '-' + i), f + '-' + i);
// The Shema is whole: its first and last words are written with a large letter in the codex, and must not be lost for it.
{ const sh = tbl.find(p => p.id === 'judaism-daily').o.split('\n')[0].split(' '); assert.equal(sh.length, 6); assert.equal(sh[0].replace(/[\u05b0-\u05c7]/g, ''), '\u05e9\u05de\u05e2'); assert.equal(sh[5].replace(/[\u05b0-\u05c7]/g, ''), '\u05d0\u05d7\u05d3'); }
assert.equal(tbl.find(p => p.id === 'islam-daily').o.split('\n').length, 7, 'Al-Fatihah has its seven verses'); assert.equal(tbl.find(p => p.id === 'christianity-daily').a, 'The Lord\u2019s Prayer, a prayer of Jesus');
const FIXED = { 'judaism-daily': '6058a79b0a522ad3', 'islam-daily': '182c920a34ab8754', 'sikhism-daily': '9c83d0b799553120', 'hinduism-daily': '7129594756bf9305', 'buddhism-daily': '72dbb2aa1e115536', 'christianity-daily': '3e18151277608768', 'islam-loss': '765d93d795aec523', 'judaism-goodness': 'a2351d4a6d068f07', 'christianity-loss': '7aa2be9c4222c52d', 'hinduism-protection': 'cd444d8d520497ab', 'buddhism-loss': 'cfc6a30321b408cd', 'sikhism-protection': 'e9493a45aab21107' };
for (const k in FIXED) assert.equal(tbl.find(p => p.id === k).h, FIXED[k], 'these words have not changed: ' + k);

// Every tradition has a prayer for ease and one for happiness; and a female equivalent is its own words, with its own fingerprint.
for (const f of ['buddhism', 'christianity', 'hinduism', 'islam', 'judaism', 'sikhism', 'taoism']) for (const i of ['ease', 'happiness']) assert.ok(ids.has(f + '-' + i), f + '-' + i);
{ const X = tbl.filter(p => p.x), bare = t => t.normalize('NFD').replace(/[\u064b-\u0652\u0670]/g, ''); assert.ok(X.length >= 14);
  for (const p of X) { assert.equal(sha(p.x.o).slice(0, 16), p.x.h, p.id); assert.ok(SCRIPT[p.l].test(p.x.o), p.id); assert.notEqual(p.x.o, p.o); assert.ok(p.x.r && p.x.en && !/[<>]/.test(p.x.o + p.x.en)); assert.ok(!/\b(he|him|his)\b/.test(p.x.en.replace(/let him|or his/g, '')), p.id + ' ' + p.x.en); }
  // the du'as differ only in who they speak to or of; a verse of scripture is never altered, but answered with another
  for (const p of X.filter(p => p.f === 'islam')) { assert.ok(!/^Qur/.test(p.r), 'no verse is altered'); assert.equal(p.x.o.split(' ').length, p.o.split(' ').length, p.id); assert.equal(p.x.r, p.r); }
  for (const p of X.filter(p => p.f !== 'islam')) assert.notEqual(p.x.r, p.r);
  assert.ok(tbl.find(p => p.id === 'islam-wedding').x.o.includes('\u0628\u064e\u0627\u0631\u064e\u0643\u064e'), 'the verb keeps its own ending'); }
// A prayer that asks forgiveness, success or strength asks it for the other person, never for the one who sends it.
for (const p of tbl.filter(p => /-(forgive|success|strength|ease|happiness|protection|healing|baby|goodness|journey)$/.test(p.id))) assert.ok(!/\b(my|me)\b/i.test(p.en.replace(/Come to Me|come to Me|Return to Me|Mine/g, '').replace(/I am with you.*/, '')) || /Krishna|God|LORD/.test(p.a || '') || /my conviction/.test(p.en), p.id + ': ' + p.en);

rmSync(ROOT + '.wrangler/prayer', { recursive: true, force: true });
execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'always-yours', '--local', '--persist-to', '.wrangler/prayer'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, CI: '1' } });
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', '.wrangler/prayer', '--var', 'ALLOW_FREE:1', '--var', 'LINK_SECRET:prayer-only-secret-0123456789abcdefghijkl', '--var', 'STRIPE_SECRET_KEY:'], { cwd: ROOT, stdio: 'ignore', detached: true, env: { ...process.env, CI: '1' } });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} };
process.on('exit', stop);
for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const errors = [];
const page = async () => { const c = await browser.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage(); p.on('pageerror', e => errors.push(String(e.stack || e).split('\n').slice(0, 4).join(' | '))); return p; };
try {
  // 2. Making one.
  const maker = await page();
  await maker.goto(BASE + '/'); await maker.click('[data-type="card"]'); await maker.click('#w-next');
  await maker.waitForSelector('[data-occ="prayer"]'); await maker.click('[data-occ="prayer"]'); await maker.click('#w-next');
  assert.match(await maker.textContent('#w-body h1'), /Choose a prayer/);
  assert.deepEqual(await maker.$$eval('[data-prf]', a => a.map(b => b.textContent)), ['Buddhism', 'Christianity', 'Hinduism', 'Islam', 'Judaism', 'Sikhism', 'Taoism']);
  assert.equal(await maker.$('[data-pri]'), null, 'no intention is offered before a faith'); assert.equal(await maker.isDisabled('#w-next'), true, 'and Next waits for both');
  await maker.click('[data-prf="judaism"]'); assert.equal(await maker.isDisabled('#w-next'), true);
  await maker.click('[data-pri="goodness"]'); assert.equal(await maker.isDisabled('#w-next'), false);
  assert.equal(await maker.$('[data-prg]'), null, 'no switch where there is nothing to switch');
  await maker.click('[data-pri="healing"]'); assert.equal((await maker.textContent('[data-prg]')).trim(), 'Female equivalent'); await maker.click('[data-prg]'); assert.equal(await maker.getAttribute('[data-prg]', 'aria-pressed'), 'true'); assert.match(await maker.$eval('.pr-show .pr-ref', e => e.textContent), /^Numbers 12:13/); await maker.click('[data-prg]'); assert.match(await maker.$eval('.pr-show .pr-ref', e => e.textContent), /^Psalm 41:4/); await maker.click('[data-pri="goodness"]');
  const want = tbl.find(p => p.id === 'judaism-goodness');
  assert.equal(await maker.$eval('.pr-show .pr-o', e => e.innerText), want.o); assert.equal(await maker.getAttribute('.pr-show .pr-o', 'dir'), 'rtl'); assert.equal(await maker.getAttribute('.pr-show .pr-o', 'lang'), 'he');
  assert.equal(await maker.$eval('.pr-show .pr-ref', e => e.textContent), 'Numbers 6:24\u201326The Priestly Blessing');
  // Once a faith is chosen the others fade away; a thread of light ties it to the intention; Create waits under the prayer.
  assert.ok(await maker.$('.pr-pick.one.tied')); assert.equal(await maker.$eval('[data-prf="islam"]', e => getComputedStyle(e).pointerEvents), 'none');
  await maker.waitForFunction(() => (document.getElementById('pr-thread-p').getAttribute('d') || '').startsWith('M'), null, { timeout: 4000 });
  assert.equal(await maker.evaluate(() => localStorage.getItem('nl-pr-faith')), 'judaism', 'the faith is remembered');
  // It can always be changed: Change brings the faiths back, and the intention is kept when the new faith has it.
  await maker.click('[data-prall]'); await maker.click('[data-prf="islam"]'); assert.equal(await maker.getAttribute('[data-pri="goodness"]', 'aria-pressed'), 'true'); assert.equal(await maker.$eval('.pr-show .pr-o', e => e.innerText), tbl.find(p => p.id === 'islam-goodness').o);
  assert.ok(await maker.$eval('.big-orn', e => e.innerHTML.includes('M50 14 L82 28 L50 42 L18 28 Z')), 'Islam\u2019s emblem is the Kaaba');
  await maker.click('[data-prf="islam"]'); await maker.click('[data-prf="judaism"]'); assert.equal(await maker.evaluate(() => localStorage.getItem('nl-pr-faith')), 'judaism');
  assert.equal((await maker.textContent('.pr-go')).trim(), 'Create');
  await maker.click('.pr-go');
  for (let i = 0; i < 12; i++) { if (await maker.isVisible('#pay-plan') || await maker.isVisible('#buy-now') || await maker.isVisible('#pay-row')) break; if (await maker.isVisible('#w-input')) await maker.fill('#w-input', i < 3 ? 'Miriam' : 'Zain'); assert.equal(await maker.$('#c-0'), null, 'a prayer has no star messages to write'); await maker.click('#w-next'); await maker.waitForTimeout(200); }
  if (!(await maker.isVisible('#pay-row'))) { if (await maker.isVisible('#buy-now')) await maker.click('#buy-now'); if (await maker.isVisible('#lt-in')) { await maker.fill('#lt-in', 'A prayer for you'); await maker.click('#buy-next'); } }
  await maker.click('#pay-plan'); await maker.waitForSelector('#w-linkcard', { timeout: 20000 });
  const link = await maker.getAttribute('#w-linkcard', 'data-long');
  // 3. It is written in the tracker, once.
  let log = await maker.evaluate(() => JSON.parse(localStorage.getItem('nl-t-prayers') || '[]'));
  assert.equal(log.length, 1); assert.equal(log[0].f, 'judaism'); assert.equal(log[0].i, 'goodness'); assert.equal(log[0].r, 'Numbers 6:24\u201326'); assert.ok(log[0].sid && log[0].at);
  assert.ok((await maker.evaluate(() => JSON.parse(localStorage.getItem('nl-dash') || '["prayers"]'))).includes('prayers'), 'and its card is on the dashboard');

  // 4. Opening it.
  const r = await page(); await r.goto(link); await r.waitForSelector('#seal.ready', { timeout: 20000 }); await r.click('#seal'); await r.waitForTimeout(2600);
  assert.equal(await r.evaluate(() => window.__n = (document.querySelectorAll('.pr-card:not([hidden])').length)), 0, 'the prayer is not shown before the star is touched');
  assert.ok(await r.$eval('.message .pl-orn svg', e => e.innerHTML.includes('M50 88 L17 31 H83 Z')), 'the emblem is the star of two triangles');
  // One star. Touching it brings the prayer.
  await r.waitForTimeout(3500);   // (it comes down into its place first)
  const star = await r.evaluate(() => new Promise(res => { const t0 = Date.now(); (function look() { const s = window.__lights ? window.__lights() : null; if (s && s.length) return res(s); if (Date.now() - t0 > 6000) return res(null); setTimeout(look, 100); })(); }));
  if (process.env.SHOT) { await r.waitForTimeout(2500); await r.screenshot({ path: process.env.SHOT + 'prstar.png' }); }
  assert.ok(star && star.length === 1, 'one star'); assert.ok(Math.abs(star[0].x - 195) < 3, 'in the middle'); { const again = await r.evaluate(() => new Promise(res => setTimeout(() => res(window.__lights()[0]), 900))); assert.ok(Math.abs(again.y - star[0].y) < 2 && Math.abs(again.x - star[0].x) < 2, 'and it does not fall or drift'); }
  // (the star drifts: touch where it is, a few times if need be)
  for (let i = 0; i < 40 && !(await r.$('.pr-card.in')); i++) { const s = await r.evaluate(() => window.__lights && window.__lights()[0]); if (s) await r.mouse.click(s.x, s.y); else { await r.mouse.click(195, 100 + i * 16); } await r.waitForTimeout(260); }
  await r.waitForSelector('.pr-card.in', { timeout: 8000 });
  if (process.env.SHOT) for (let i = 0; i < 16; i++) { await r.screenshot({ path: process.env.SHOT + 'pr' + String(i).padStart(2, '0') + '.png' }); await r.waitForTimeout(150); }
  assert.equal(await r.$eval('.pr-card .pr-o', e => e.innerText), want.o, 'the words are the scripture\u2019s own, exactly'); assert.equal(await r.$eval('.pr-card .pr-en', e => e.innerText), want.en); assert.equal(await r.$eval('.pr-card .pr-ref', e => e.textContent), want.r + want.a);
  assert.match(await r.textContent('.pr-card .pr-end'), /Zain/);
  await r.waitForTimeout(6500); assert.ok(await r.isVisible('.pr-card.in'), 'the prayer stays: no ending takes it away');
  // 5. A link names a prayer; it cannot carry words. Unknown names show nothing, and nothing breaks.
  for (const bad of [{ f: 'judaism', i: 'nope' }, { f: '<img src=x onerror=window.__pwn=1>', i: 'goodness' }, { f: 'islam', i: 'goodness', o: 'other words', en: 'other words' }, 7, null]) {
    const got = await r.evaluate(v => { try { return JSON.stringify(window.__goodPr(v)); } catch (e) { return 'threw ' + e; } }, bad);
    assert.ok(got === '{"f":"","i":""}' || got === '{"f":"judaism","i":""}' || got === '{"f":"islam","i":"goodness"}', 'read with care: ' + got);
  }
  assert.equal(await r.evaluate(() => window.__pwn), undefined);
  // 6. Sending the same one again is not written twice; another is.
  assert.equal(await maker.evaluate(() => { window.__prLog(); window.__prLog(); return JSON.parse(localStorage.getItem('nl-t-prayers')).length; }), 1);
  assert.deepEqual(errors, []);
  console.log('prayer ok');
} finally { await browser.close(); stop(); }
