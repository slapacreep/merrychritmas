// About me (a religion sets the faith emblems), taking keepsakes and invitations out of view and putting them back, the
// library's own names and its Remove, the file sheet on a phone, and the everyday cards.
//   node tests/about.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import { chromium } from 'playwright'; import { spawn } from 'node:child_process'; import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url'; import assert from 'node:assert/strict';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8843, BASE = 'http://127.0.0.1:' + PORT;
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--var', 'ALLOW_FREE:1', '--var', 'STRIPE_SECRET_KEY:'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} }; process.on('exit', stop);
for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] }), errs = [];
let ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e)));
const ev = sel => p.evaluate(q => document.querySelector(q).click(), sel), dash = async () => { await ev('#w-tracker'); await p.waitForSelector('[data-trk="prayers"]'); };
await p.goto(BASE + '/'); await p.waitForSelector('[data-type="card"]');
// Keepsakes: Remove takes one out of view (never the last, never by choosing it); Add puts it back. Holding one starts removing.
await p.click('[data-type="card"]'); await p.click('#w-next'); await p.waitForSelector('[data-occ="birthday"]'); const n0 = await p.$$eval('.w-occ [data-occ]', a => a.length);
assert.deepEqual(await p.$$eval('.oc-acts .btn', a => a.map(x => x.textContent)), ['Add', 'Remove']); await ev('[data-occm="rm"]'); assert.equal(await p.$$eval('.w-occ .tk-minus', a => a.length), n0);
await ev('[data-occrm="diwali"]'); await ev('[data-occrm="hanukkah"]'); await ev('[data-occ="birthday"]'); assert.ok(await p.$('[data-occm="rm"][aria-pressed="true"]'), 'a tap while removing chooses nothing');
assert.equal(await p.$$eval('.w-occ [data-occ]', a => a.length), n0 - 2); await ev('[data-occm="rm"]'); assert.equal(await p.$('.tk-minus'), null);
await ev('[data-occm="add"]'); assert.deepEqual(await p.$$eval('[data-occadd]', a => a.map(x => x.textContent)), ['Diwali', 'Hanukkah']); await ev('[data-occadd="diwali"]'); assert.ok(await p.$('[data-occ="diwali"]')); await ev('[data-occadd="hanukkah"]'); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('nl-occ-hide')).k.length), 0);
await p.evaluate(() => { document.querySelector('[data-occ="birthday"]').scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(300); const bx = await (await p.$('[data-occ="birthday"]')).boundingBox(); await p.mouse.move(bx.x + 30, bx.y + 30); await p.mouse.down(); await p.waitForTimeout(800); await p.mouse.up();
assert.equal(await p.$$eval('.w-occ .tk-minus', a => a.length), n0, 'holding one brings up Remove'); assert.equal(await p.textContent('#w-body h1'), 'Pick a Keepsake', 'and letting go does not choose it'); await ev('[data-occm="rm"]');
// Invitations the same, kept apart from keepsakes.
await p.click('#w-back'); await p.click('[data-type="invite"]'); await p.click('#w-next'); await p.waitForSelector('[data-kind="wedding"]'); await ev('[data-occm="rm"]'); await ev('[data-occrm="interview"]'); await ev('[data-occm="rm"]');
assert.equal(await p.$('[data-kind="interview"]'), null); assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('nl-occ-hide'))), { k: [], i: ['interview'] }); await p.reload(); await p.waitForSelector('[data-type="invite"]');
// About me: kept on this device; the religion puts its emblem on everything to do with faith, and removes nothing.
await dash(); const before = await p.evaluate(() => ['prayers', 'guides'].map(k => document.querySelector('[data-trk="' + k + '"] svg').innerHTML)), count = await p.$$eval('[data-trk]', a => a.length); assert.notEqual(before[0], before[1]);
await p.click('#w-set'); await p.waitForSelector('#me-f'); assert.deepEqual(await p.$$eval('#set-pop h2', a => a.map(h => h.textContent))[0], undefined); assert.equal(await p.$eval('#set-pop h2', h => h.textContent), 'About me');
assert.deepEqual(await p.$$eval('#me-f option', a => a.map(o => o.textContent)), ['\u2013', 'Buddhism', 'Christianity', 'Hinduism', 'Islam', 'Judaism', 'Sikhism']); await p.fill('#me-n', 'Zain'); await p.selectOption('#me-f', 'islam'); await p.selectOption('#me-g', 'm');
assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('nl-me'))), { n: 'Zain', f: 'islam', g: 'm' }); await p.mouse.click(10, 760); await p.waitForTimeout(400); await dash();
const after = await p.evaluate(() => ['prayers', 'guides'].map(k => document.querySelector('[data-trk="' + k + '"] svg').innerHTML)); assert.equal(after[0], after[1], 'Prayers and Prayer guides both wear the Ka\u2019bah'); assert.notEqual(after[1], before[1]); assert.equal(await p.$$eval('[data-trk]', a => a.length), count, 'nothing is taken away');
await p.evaluate(() => localStorage.setItem('nl-pr-faith', 'christianity')); await dash(); assert.equal(await p.evaluate(() => document.querySelector('[data-trk="prayers"] svg').innerHTML), after[0], 'reading another faith\u2019s prayers does not change my own emblem');
await ev('#w-back'); await p.waitForSelector('[data-type="card"]'); await p.click('[data-type="card"]'); await p.click('#w-next'); await p.waitForSelector('[data-occ="prayer"]'); assert.equal(await p.evaluate(() => document.querySelector('[data-occ="prayer"] svg').innerHTML), after[0], 'the Prayer keepsake too');
// Every new everyday card opens, with its advice; the dashboard's headings are bright.
await dash(); for (const k of ['shopping', 'subs', 'watch', 'water', 'mood', 'diary', 'packing', 'car', 'homeinv', 'wish', 'plants', 'baby', 'places', 'weight']) { await ev('[data-trk="' + k + '"]'); await p.waitForSelector(k === 'weight' ? '.tk-wadd' : '#lf [data-l]'); assert.ok(await p.$('.adv, .tk-adv, [class*="adv"]'), 'advice in ' + k); await dash(); }
assert.deepEqual(await p.$eval('.tk-gh', h => { const c = getComputedStyle(h); return [c.opacity, parseFloat(c.fontSize) >= 14]; }), ['1', true]);
// Gym: what was done is a card in the Gym Library, and can be removed from its card.
await p.evaluate(() => { localStorage.setItem('nl-eg', 'off'); localStorage.setItem('nl-t-gym', JSON.stringify([{ id: 'g1', at: 1, d: '2026-12-20', t: 'Squat', s: 3, n: 8, w: 77.5 }, { id: 'g2', at: 2, d: '2026-12-21', t: 'Bench press', s: 3, n: 8, w: 57.5 }])); });
await ev('[data-trk="gym"]'); await p.waitForSelector('#lf-lib .lf-card'); assert.equal(await p.textContent('#lf-lib h2'), 'Gym Library'); assert.equal(await p.$$eval('.tk-page ul.tk-list [data-tkx]', a => a.filter(x => x.offsetParent).length), 0, 'no rows beside the cards');
await p.click('#lf-lib .lf-card'); assert.match(await p.textContent('.lf-open'), /Bench press/); await p.click('[data-lib="rm"]'); await p.click('[data-lib="rmyes"]'); await p.waitForSelector('#lf-lib .lf-card'); assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('nl-t-gym')).map(x => x.id)), ['g1']);
await ctx.close();
// On a phone a made file comes up on a sheet with buttons to press (a press is what phones need before they will save a file).
ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e))); await p.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); });
await p.goto(BASE + '/'); await p.waitForSelector('#w-tracker', { state: 'attached' }); await ev('#w-tracker'); await p.waitForSelector('[data-trk="scanner"]'); await ev('[data-trk="scanner"]'); await p.waitForSelector('#sc-pick', { state: 'attached' });
await p.setInputFiles('#sc-pick', [{ name: '1.png', mimeType: 'image/png', buffer: readFileSync(ROOT + 'public/icon-192.png') }]); await p.waitForSelector('[data-l="get"]'); await ev('[data-l="get"]'); await p.waitForSelector('#lf-get a[download]');
assert.match(await p.getAttribute('#lf-get a[download]', 'download'), /^Scan .*\.pdf$/); assert.match(await p.getAttribute('#lf-get a[download]', 'href'), /^blob:/); assert.match(await p.textContent('#lf-get'), /Your file is ready[\s\S]*open inside another app/);
assert.equal(await p.evaluate(() => { const s = document.getElementById('lf-get'), r = s.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + 20); return s.contains(t); }), true, 'the sheet is on top of everything'); await ev('[data-get="x"]'); assert.equal(await p.$eval('#lf-get', n => n.hidden), true);
assert.deepEqual(errs, []); await b.close(); stop(); console.log('about ok'); process.exit(0);
