// The top of the page: no Back on the home page and no progress bar; on a computer the buttons stand by Settings. In the create
// room Back returns to the list (and asks first when something is not saved); refresh and Save wake once something is changed; refresh warns, and puts everything back only on Continue.
import assert from 'node:assert/strict'; import http from 'node:http'; import { chromium } from 'playwright'; import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8800, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] }), problems = [];
try {
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'en-GB' }), p = await ctx.newPage(); p.on('pageerror', e => problems.push(e.message));
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 });
    assert.equal(await p.isVisible('#w-back'), false, 'no Back at home'); assert.equal(await p.$('#w-bar'), null);
    const x = s => p.$eval(s, e => { const r = e.getBoundingClientRect(); return [r.left, r.right]; });
    if (w > 900) { const g = await x('#w-guide'), l = await x('.w-lang-w'), s = await x('#w-set'); assert.ok(g[0] > w / 2 && s[0] - l[1] < 24 && s[0] > l[1], 'beside Settings'); }
    await p.click('[data-type="card"]'); await p.waitForSelector('[data-occ="birthday"]'); assert.equal(await p.isVisible('#w-back'), true);
    await p.click('[data-occ="birthday"]'); await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 }); await p.waitForTimeout(1500);
    const off = q => p.$eval(q, e => e.disabled); assert.equal(await off('#qc-refr'), true, 'nothing changed'); assert.equal(await off('#qc-saveb'), true, 'nothing to save');
    const r0 = await x('#qc-refr'), b0 = await x('#qc-buyc'); assert.ok(r0[0] < 40 && b0[1] > w - 40, 'refresh at the left, Buy at the right'); assert.equal(await p.$('#qc-bar [data-qc="save"]'), null, 'Save is not on the pane'); assert.equal(await p.$('#qc-recb'), null);
    const draft = () => p.evaluate(() => JSON.parse(localStorage.getItem('nice-list-draft-7')).theme), was = await draft();
    await p.click('[data-qc="colours"]'); await p.click('[data-qtheme][aria-pressed="false"]'); await p.waitForTimeout(300); const now = await draft(); assert.notEqual(now, was);
    assert.equal(await off('#qc-refr'), false); assert.equal(await off('#qc-saveb'), false); assert.ok(await p.$('#qc-saveb.qc-wait'), 'Save glows'); await p.click('#qc-refr'); assert.equal(await p.textContent('#sure-msg'), 'Reset to original style? Save your changes if you do not want to lose them.'); assert.deepEqual(await p.$$eval('#sure-box button', a => a.map(b => b.textContent)), ['Continue', 'Back']);
    await p.click('[data-sure="n"]'); assert.equal(await draft(), now, 'Back keeps the changes'); await p.click('#qc-refr'); await p.click('[data-sure="y"]'); await p.waitForTimeout(1500); assert.equal(await draft(), was, 'Continue puts it back'); assert.equal(await off('#qc-refr'), true); assert.equal(await off('#qc-saveb'), true);
    assert.equal(await p.textContent('#edit-btn'), 'Back'); await p.click('#edit-btn'); await p.waitForTimeout(800); assert.match(await p.textContent('#w-body h1'), /Keepsake/);
    await p.click('#brand-home'); await p.waitForTimeout(900); assert.equal(await p.isVisible('#w-back'), false, 'nor on coming home');
    // Something changed and not saved: Back asks first. Stay stays, Save keeps it in Drafts, Leave goes without it.
    const count = () => p.evaluate(() => { for (const k of Object.keys(localStorage)) if (/draft/.test(k)) { try { const v = JSON.parse(localStorage[k]); if (Array.isArray(v) && v[0] && v[0].d) return v.length; } catch (e) {} } return 0; }), had = await count();
    await p.click('[data-type="card"]'); await p.click('[data-occ="thanks"]'); await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 }); await p.waitForTimeout(1500); await p.click('[data-qc="colours"]'); await p.click('[data-qtheme][aria-pressed="false"]'); await p.waitForTimeout(400);
    await p.click('#edit-btn'); await p.waitForSelector('[data-lv]'); assert.equal(await p.textContent('#sure-msg'), 'Are you sure you want to leave? Make sure to save your progress.'); assert.deepEqual(await p.$$eval('#sure-box button', a => a.map(b => b.textContent)), ['Save', 'Stay', 'Leave']);
    await p.click('[data-lv="stay"]'); await p.waitForTimeout(400); assert.equal(await p.isVisible('#qc-bar'), true, 'Stay stays'); await p.click('#edit-btn'); await p.click('[data-lv="save"]'); await p.waitForTimeout(900); assert.match(await p.textContent('#w-body h1'), /Keepsake/); assert.equal(await count(), had + 1, 'Save keeps it in Drafts');
    await p.click('[data-occ="graduation"]'); await p.waitForSelector('#qc-bar:not([hidden])', { timeout: 9000 }); await p.waitForTimeout(1500); await p.click('[data-qc="colours"]'); await p.click('[data-qtheme][aria-pressed="false"]'); await p.waitForTimeout(400); await p.click('#edit-btn'); await p.click('[data-lv="leave"]'); await p.waitForTimeout(900); assert.match(await p.textContent('#w-body h1'), /Keepsake/); await p.click('#brand-home'); await p.waitForTimeout(900); assert.equal(await count(), had + 1, 'Leave keeps nothing');
    await ctx.close();
  }
  assert.deepEqual(problems, []); console.log('reset ok');
} finally { await browser.close(); server.close(); }
