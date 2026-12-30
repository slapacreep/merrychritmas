// One star of its own: a drawing, a day to open and a sound, kept with the draft and carried by the link; the one it is sent to
// sees the drawing, and a star that is not open yet says when it will be. A tap on a name, a title or a date opens that alone.
import assert from 'node:assert/strict'; import http from 'node:http'; import { chromium } from 'playwright'; import { readFileSync, existsSync } from 'node:fs'; import { webcrypto as W, createHash } from 'node:crypto';
const ROOT = new URL('..', import.meta.url).pathname, PORT = 8806, html = readFileSync(ROOT + 'source/index.html');
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = ROOT + 'public' + u; if (u !== '/' && existsSync(f)) { r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); return r.end(readFileSync(f)); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(html); }).listen(PORT);
const pair = await W.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), jwk = await W.subtle.exportKey('jwk', pair.publicKey), sign = async b => Buffer.from(await W.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, Buffer.from(createHash('sha256').update(b).digest('hex')))).toString('base64url');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] }), problems = [];
try {
  for (const look of ['c', 'm', 'k', 'r']) for (const occ of ['birthday', 'ourstory']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB' }), p = await ctx.newPage(); p.on('pageerror', e => problems.push(look + ' ' + occ + ' ' + e.message)); await ctx.addInitScript(l => { window.NL_STUDIO = 1; if (!localStorage.getItem('nl-font')) localStorage.setItem('nl-font', l); }, look);
    const press = s => p.evaluate(s => document.querySelector(s).click(), s), say = look + ' ' + occ;
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForSelector('[data-type="card"]', { state: 'attached' }); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); await p.waitForTimeout(600);
    await press('[data-type="card"]'); await p.waitForSelector('[data-occ="' + occ + '"]', { state: 'attached' }); await p.waitForTimeout(500); await press('[data-occ="' + occ + '"]'); await p.waitForSelector('#qc-pager', { state: 'visible', timeout: 25000 }); await p.waitForTimeout(1500);
    await press('.pg-next'); await p.waitForTimeout(2400);
    const star = async i => { if (occ === 'ourstory') { await p.evaluate(i => document.querySelector('#play [data-lvdone="' + i + '"]').click(), i); } else { const at = await p.evaluate(i => { const l = window.__studio.lights().filter(l => !l.cu && l.x > 24 && l.x < 296 && l.y > 145)[i]; return [l.x, l.y]; }, i ? 0 : 1); await p.mouse.click(...at); } await p.waitForSelector('#qc-pop [data-qws]', { state: 'visible', timeout: 8000 }); await p.waitForTimeout(500); };
    // the first star is a lion; everything else in the box is about that star alone
    await star(0); assert.match(await p.textContent('#qc-pop .qc-h'), /^\s*This \w+/, say); assert.equal(await p.$('#qc-pop #qc-greet'), null); assert.equal(!!(await p.$('#qc-pop [data-qst="d"]')), occ === 'ourstory', say + ': its date, on a timeline');
    const v = await p.evaluate(() => +document.querySelector('#qc-pop [data-qws]').dataset.qws); await press('#qc-pop [data-kopen]'); await press('#qc-pop [data-kcat="-2"]'); await press('#qc-pop [data-kcat="0"]'); await p.waitForTimeout(300); await press('#qc-pop [data-ksub="li"]'); await p.waitForTimeout(300); const k = await p.evaluate(() => [...document.querySelectorAll('#qc-pop [data-kset]')].find(b => /Lion/.test(b.getAttribute('aria-label') || b.textContent)).dataset.kset); await press('#qc-pop [data-kset="' + k + '"]'); await p.waitForTimeout(400);
    await press('#qc-pop [data-qsmv="swaves"]'); await p.waitForTimeout(200); await press('#qc-pop [data-qc="ok"]'); await p.waitForTimeout(400);
    // the second one opens on a day
    await star(1); assert.equal(await p.$('#qc-pop [data-qc="more1"]'), null, 'nothing is hidden under More'); await p.fill('#qc-pop [data-qso="d"]', '2041-05-06'); await p.fill('#qc-pop [data-qso="t"]', '18:30'); await p.waitForTimeout(300); await press('#qc-pop [data-qc="ok"]'); await p.waitForTimeout(400);
    const c = await p.evaluate(() => window.__studio.card()), n = c.sf.findIndex(Boolean), m = c.so.findIndex(Boolean); assert.equal(c.sf[n], k, say); assert.equal(c.sf.filter(Boolean).length, 1, 'only that star'); assert.match(c.so[m], /^2041-05-06.18:30$/, say); assert.equal(c.stm[n], 'swaves', say + ': its sound'); assert.equal(await p.evaluate(v => JSON.parse(localStorage.getItem('nice-list-draft-7')).sf[v], v), k, 'and in the draft'); assert.notEqual(n, m);
    // the title opens the title and nothing else
    const g = await p.evaluate(() => { const r = document.querySelector('#message .merry').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await p.mouse.click(...g); await p.waitForSelector('#qc-pop #qc-greet', { state: 'visible' }); assert.equal(await p.$('#qc-pop [data-qws]'), null, say); await press('#qc-pop [data-qc="ok"]');
    // sent: the lion is there, shut until its day
    const raw = Buffer.from(JSON.stringify({ ...c, v: 1 })).toString('base64url'), q = await ctx.newPage(); await q.addInitScript(k => { window.NL_PUB = [k]; window.NL_SHOP = true; }, jwk); q.on('pageerror', e => problems.push('sent ' + say + ' ' + e.message)); await q.goto('http://127.0.0.1:' + PORT + '/k/birthday#' + raw + '.' + await sign(raw)); await q.waitForSelector('#cover', { timeout: 20000 }); await q.waitForTimeout(1800); await q.mouse.click(195, 400); await q.waitForTimeout(5200);
    const text = () => q.textContent('#play');
    if (process.env.SHOT) await q.screenshot({ path: '/tmp/sh/sk_' + look + occ + '.jpg', type: 'jpeg', quality: 86 });
    if (occ === 'birthday') {
      // the stars come one at a time; the one that is not open yet says so, and the next still comes
      let said = false, got = ''; for (let i = 0; i < 60 && !(said && got); i++) {
        const at = await q.evaluate(() => { const l = window.__studio.lights().find(l => l.state === 0 && l.out && !l.told && !l.dn); return l ? [l.x, l.y] : null; }); if (at && at[1] > 100) await q.mouse.click(...at); await q.waitForTimeout(700);
        { const of = (/\d+ \/ (\d+)/.exec(await text()) || [])[1]; if (of) assert.equal(+of, c.comps.length - 1, say + ': the shut one is not counted'); const w = (/Unlocks on [^.]*\./.exec(await text()) || [''])[0]; if (w) { assert.match(w, /^Unlocks on 6 May 2041, 18:30\.$/i); said = true; } } if (said && process.env.SHOT && !globalThis['s' + look]) { globalThis['s' + look] = 1; await q.waitForTimeout(900); await q.screenshot({ path: '/tmp/sh/sl_' + look + '.jpg', type: 'jpeg', quality: 86 }); }
        got = await q.evaluate(i => { const l = window.__studio.lights().find(l => l.item.v === i); return l && l.cu ? 'k' + l.cu.k : ''; }, n);
      }
      assert.ok(said, say + ': the shut star says when it opens'); assert.equal(got, k, 'sent ' + say + ': it opens as what it was made'); if (process.env.SHOT) await q.screenshot({ path: '/tmp/sh/sk_' + look + '.jpg', type: 'jpeg', quality: 86 });
      await q.waitForTimeout(300); let left = 9; for (let i = 0; i < 50 && left; i++) { const at = await q.evaluate(() => { const l = window.__studio.lights().find(l => l.state === 0 && l.out && !l.told && !l.dn); return l ? [l.x, l.y] : null; }); if (at && at[1] > 100) await q.mouse.click(...at); await q.waitForTimeout(700); left = await q.evaluate(() => window.__studio.lights().filter(l => l.state === 0 && !l.told).length); }
      assert.match(await text(), new RegExp(' / ' + (c.comps.length - 1) + '\\b|Always yours')); assert.equal(left, 0, say + ': every other star comes and opens');
    } else assert.match(await text(), /The day/, 'the timeline is there');
    await ctx.close();
  }
  assert.deepEqual(problems, []); console.log('starkind ok');
} finally { await browser.close(); server.close(); }
