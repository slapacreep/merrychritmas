// The plan, end to end: subscribe once, send on it again without paying, change a keepsake after sending,
// and the recipient's copy becomes the newest by itself. A plan that ends freezes what was sent.
//   node tests/sub.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8796, BASE = 'http://127.0.0.1:' + PORT, DIR = '.wrangler/subtest';
rmSync(ROOT + DIR, { recursive: true, force: true });
const d1 = cmd => execFileSync('npx', ['wrangler', 'd1', ...cmd, '--local', '--persist-to', DIR], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, CI: '1' } });
d1(['migrations', 'apply', 'always-yours']);
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', DIR,
  '--var', 'ALLOW_FREE:1', '--var', 'LINK_SECRET:sub-only-secret-0123456789abcdefghijklmnop', '--var', 'STRIPE_SECRET_KEY:', '--var', 'SENDS_PER_YEAR:3', '--var', 'QUARTER_SENDS:3'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} };
process.on('exit', stop);
const post = async (path, body) => { const r = await fetch(BASE + '/api' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, json: await r.json() }; };

try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const problems = [];
  const watch = (p, who) => p.on('pageerror', e => problems.push(who + ': ' + e.message));
  const words = p => p.evaluate(() => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(location.hash.slice(1).split('.')[0].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))));
  // The sign-off is asked near the end, just before the final photo.
  const toDone = async p => { for (let i = 0; i < 8 && !(await p.$('#w-pay-note')); i++) { await p.click('#w-next'); await p.waitForTimeout(120); const inp = await p.$('#w-input'); if (inp && !(await inp.inputValue())) await inp.fill('James'); } };

  // A keepsake with more than the free one holds asks to subscribe, and says what that buys.
  const mctx = await browser.newContext({ viewport: { width: 390, height: 760 } });
  const maker = await mctx.newPage(); watch(maker, 'maker');
  await maker.goto(BASE + '/'); await maker.evaluate(() => localStorage.clear()); await maker.reload();
  // The first page arrives with nothing chosen, and Next waits for a choice.
  assert.deepEqual(await maker.$$eval('.w-type', x => x.map(i => i.getAttribute('aria-pressed'))), ['false', 'false', 'false']); assert.equal(await maker.$eval('#w-next', e => e.disabled), true);
  // Nor is an occasion chosen for them: Next waits there too.
  await maker.click('[data-type="card"]'); await maker.click('#w-next');
  assert.equal(await maker.$$eval('[data-occ][aria-pressed="true"]', x => x.length), 0); assert.equal(await maker.$eval('#w-next', e => e.disabled), true);
  await maker.click('#w-back');
  const make = async (to, line) => {
    await maker.click('[data-type="card"]'); await maker.click('#w-next'); await maker.click('[data-occ="christmas"]'); await maker.click('#w-next'); await maker.fill('#w-input', to); await maker.click('#w-next'); await maker.click('#w-next');
    await maker.waitForSelector('#c-plus'); await maker.click('#c-plus'); await maker.fill('#c-0', line); await maker.click('#w-next');
    await toDone(maker);
  };
  await make('Grace', 'The first words.');
  // "Buy now" is a card like Keepsake and Invitation; touched, it turns over to the three ways to pay, one under another.
  // Opened, it asks how it is to be kept: Hyperlink and File, both unticked, both with their name box; Next waits for one.
  assert.equal(await maker.isVisible('#pay-once'), false, 'the prices wait behind Buy now'); await maker.click('#buy-now');
  assert.deepEqual(await maker.$$eval('[data-out]', l => l.map(b => b.getAttribute('aria-checked'))), ['false', 'false', 'false'], 'all three start unticked'); assert.ok(await maker.isVisible('#lt-in') && await maker.isVisible('#fn-in'), 'both name boxes show');
  await maker.click('#buy-next'); assert.match(await maker.textContent('#out-note'), /Choose a hyperlink, a file or both/); assert.equal(await maker.isVisible('#pay-once'), false);
  await maker.click('[data-out="f"]'); await maker.click('#buy-next'); assert.match(await maker.textContent('#out-note'), /Give your file a name/);
  await maker.fill('#fn-in', 'Grace'); await maker.click('#buy-next'); await maker.waitForTimeout(800); assert.ok(await maker.isVisible('#pay-once'), 'a named file is enough');
  await maker.click('#buy-back'); await maker.waitForTimeout(800); assert.ok(await maker.isVisible('#fn-in'), 'Back turns it round to the names'); assert.equal(await maker.inputValue('#fn-in'), 'Grace');
  if (!(await maker.isVisible('#pay-row'))) { if (await maker.isVisible('#buy-now')) await maker.click('#buy-now'); await maker.fill('#lt-in', 'For you'); await maker.click('#buy-next'); } await maker.waitForTimeout(700);
  assert.match(await maker.textContent('#pay-plan'), /£29\.99 a quarter/); assert.match(await maker.textContent('#pay-once'), /£2\.99 one-off/);
  assert.match(await maker.textContent('#pay-week'), /£2\.69 a week/); assert.equal(await maker.textContent('#pay-info'), 'Pricing');
  { const g = await maker.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(); return { once: r('pay-once'), week: r('pay-week'), plan: r('pay-plan'), info: r('pay-info') }; });
    assert.ok(g.week.top >= g.once.bottom - 1 && g.plan.top >= g.week.bottom - 1 && g.info.top >= g.plan.bottom - 1, 'one-off, weekly, quarterly, then Pricing'); }
  const titleBefore = await maker.evaluate(() => document.querySelector('h1').textContent);
  await maker.click('#pay-info'); await maker.waitForSelector('.pr'); await maker.click('#w-back'); await maker.waitForSelector('#buy-card');
  assert.equal(await maker.evaluate(() => document.querySelector('h1').textContent), titleBefore, 'back from Pricing is the same step, nothing lost');
  assert.equal(await maker.$('#free-go'), null, 'there is no free option');
  // A test for the maker: a free link of its own, which touches neither the plan nor the real card.
  await maker.evaluate(() => { window.__shared = null; navigator.share = u => { window.__shared = u; return Promise.resolve(); }; });
  await maker.click('#test-go'); await maker.waitForFunction(() => window.__shared, null, { timeout: 15000 });
  const tst = await maker.evaluate(() => window.__shared.url);
  assert.match(tst, /\/k\/christmas\?t=.*#/, 'the test is a real link to open'); assert.match(await maker.textContent('#w-pay-note'), /Test sent/);
  assert.match(await maker.textContent('#pay-plan'), /a quarter/, 'still on the done step, nothing was sent');
  // Two plans: quarterly (chosen first) and weekly; the pay button follows the choice.
  await maker.click('#pay-plan');
  await maker.waitForSelector('#w-linkcard', { timeout: 20000 });
  const shortLink = await maker.getAttribute('#w-linkcard', 'href'), sid = shortLink.split('#')[0].split('/').pop();
  assert.ok(await maker.$('#w-edit'), 'a keepsake sent on the plan can be changed');
  const plan = await maker.evaluate(() => JSON.parse(localStorage.getItem('nl-plan')));
  assert.match(plan.id, /^[A-Za-z0-9_-]{22}$/); assert.ok(plan.key, 'the plan is kept on this phone');
  { const j = (await post('/plan', { pid: plan.id, key: plan.key })).json; assert.deepEqual([j.active, j.left, j.limit, j.term], [true, 2, 3, 'q']); }
  assert.equal((await post('/plan', { pid: plan.id, key: 'wrong' })).status, 403);
  console.log('1. Subscribed, and the first keepsake sent');

  // The recipient opens it.
  const them = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); watch(them, 'recipient');
  await them.goto(shortLink); await them.waitForURL(u => u.pathname.startsWith('/k/'), { timeout: 20000 }); await them.waitForSelector('#cover', { timeout: 20000 });
  const first = await words(them);
  assert.equal(first.comps[0], 'The first words.'); assert.equal(first.u, 1, 'the keepsake says it can change');
  const kept = them.url();

  // The maker changes the words: nothing is paid, no send is used, and the link stays the same.
  await maker.click('#w-edit'); await maker.waitForSelector('#c-0');
  await maker.fill('#c-0', 'Newer words.'); await maker.click('#w-next');
  for (let i = 0; i < 8 && !/Update/.test(await maker.textContent('#w-next')); i++) await maker.click('#w-next');
  await maker.click('#w-next');
  await maker.waitForFunction(() => /Updated/.test(document.body.textContent), null, { timeout: 20000 });
  assert.equal(await maker.getAttribute('#w-linkcard', 'href'), shortLink, 'the link they were sent is still the link');
  assert.equal((await post('/short/ver', { id: sid })).json.ver, 2);
  assert.equal((await post('/plan', { pid: plan.id, key: plan.key })).json.left, 2, 'changing one is not a send');
  await them.goto('about:blank'); await them.goto(kept);
  await them.waitForFunction(() => { try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(location.hash.slice(1).split('.')[0].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))).u === 2; } catch (e) { return false; } }, null, { timeout: 20000 });
  await them.waitForSelector('#cover', { timeout: 20000 });
  assert.equal((await words(them)).comps[0], 'Newer words.', 'the kept copy caught up by itself');
  assert.equal(await them.innerText('#cv-upd'), 'The sender has updated the stars.', 'told once what changed');
  await them.goto('about:blank'); await them.goto(kept); await them.waitForSelector('#cover', { timeout: 20000 });
  await them.click('#seal'); await them.waitForTimeout(500);
  await them.goto('about:blank'); await them.goto(kept); await them.waitForSelector('#cover', { timeout: 20000 });
  assert.equal(await them.innerText('#cv-upd'), '', 'never told twice');
  console.log('2. Changed after sending; the recipient\'s copy caught up');

  // The maker takes it back: the same link now holds only a short note, and nothing is used.
  await maker.click('#w-takeback'); assert.match(await maker.textContent('#w-takeback'), /Tap again/, 'taking back asks twice'); await maker.click('#w-takeback');
  await maker.waitForFunction(() => /Taken back\. They will see/.test(document.body.innerText), null, { timeout: 20000 });
  assert.equal((await post('/short/ver', { id: sid })).json.ver, 3);
  assert.equal((await post('/plan', { pid: plan.id, key: plan.key })).json.left, 2, 'taking one back is not a send');
  await them.goto('about:blank'); await them.goto(kept);
  await them.waitForFunction(() => { try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(location.hash.slice(1).split('.')[0].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))).u === 3; } catch (e) { return false; } }, null, { timeout: 20000 });
  await them.waitForSelector('#cover', { timeout: 20000 });
  const gone = await words(them);
  assert.equal(gone.comps[0], 'The sender has taken this card back.', 'the recipient sees only the note'); assert.ok(!JSON.stringify(gone).includes('Newer words'), 'the old words are gone');
  console.log('2b. Taken back; the recipient sees only a note');

  // A second keepsake: no payment page, one more send used, and the page says how many are left.
  const calls = []; maker.on('request', r => { if (/\/api\/(checkout|link)$/.test(r.url())) calls.push(r.url().split('/api/')[1]); });
  await maker.click('#w-alt'); await maker.waitForSelector('[data-type="card"]');
  await make('Sophie', 'For Sophie.');
  assert.match(await maker.textContent('#w-next'), /Get your link/); assert.equal(await maker.$('#free-go'), null);
  await maker.waitForFunction(() => /2 of 3 sends left this quarter\./.test((document.getElementById('plan-tip') || {}).textContent || ''), null, { timeout: 10000 });
  await maker.click('#w-next'); await maker.waitForSelector('#w-linkcard', { timeout: 20000 });
  assert.deepEqual(calls, ['link'], 'no payment page for a send on the plan');
  assert.equal((await post('/plan', { pid: plan.id, key: plan.key })).json.left, 1);
  console.log('3. A second send on the same plan, with nothing to pay');

  // The plan carries to another phone by a link its owner opens there.
  const other = await (await browser.newContext({ viewport: { width: 390, height: 760 } })).newPage(); watch(other, 'other phone');
  await other.goto(BASE + '/#plan=' + plan.id + '.' + plan.key); await other.waitForSelector('[data-type="card"]');
  assert.deepEqual(await other.evaluate(() => JSON.parse(localStorage.getItem('nl-plan'))), plan); assert.equal(new URL(other.url()).hash, '');
  await other.click('#w-menu'); await other.click('#ab-pricing'); await other.waitForSelector('#pl-manage', { state: 'attached' }); await other.click('.pr-d summary >> nth=0'); await other.waitForSelector('#pl-manage'); assert.ok(await other.$('#pl-move'));
  console.log('4. The plan moves to another phone');
  // Cancelling is free: to the end of the quarter (and kept on again), with nothing charged.
  await other.click('#pl-cancel'); await other.waitForSelector('[data-cx="end"]');
  assert.match(await other.textContent('.pl-cx'), /Cancelling is free/); assert.match(await other.textContent('[data-cx="now"]'), /Stop today/);
  { const r = (await post('/plan', { pid: plan.id, key: plan.key })).json.renews, want = await other.evaluate(t => 'Stop on ' + new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long' }), r);
    assert.equal((await other.textContent('[data-cx="end"]')).trim(), want, 'the stop date is the end of the quarter'); }
  await other.click('[data-cx="end"]'); await other.waitForFunction(() => /Your plan stops on/.test(document.querySelector('.pl-cx').textContent));
  assert.ok((await post('/plan', { pid: plan.id, key: plan.key })).json.ends > Date.now(), 'set to stop at the end of the quarter');
  await other.click('[data-cx="keep"]'); await other.waitForFunction(() => /Your plan carries on/.test(document.querySelector('.pl-cx').textContent));
  assert.equal((await post('/plan', { pid: plan.id, key: plan.key })).json.ends, 0);
  console.log('4b. Cancelling: free, to the end of the quarter, and can be kept on');

  // The quarter's sends run out; a new quarter starts the count again.
  const id = n => Buffer.alloc(16, n).toString('base64url'), fp = 'a'.repeat(64);
  assert.equal((await post('/link', { fp, id: id(1), pid: plan.id, pkey: plan.key })).status, 200);
  assert.equal((await post('/link', { fp, id: id(1), pid: plan.id, pkey: plan.key })).status, 200, 'the same keepsake asked for twice is one send');
  const full = await post('/link', { fp, id: id(2), pid: plan.id, pkey: plan.key });
  assert.equal(full.status, 402); assert.match(full.json.error, /used all your sends/);
  d1(['execute', 'always-yours', '--command', 'UPDATE plans SET start = start - 93 * 86400000']);
  const st = (await post('/plan', { pid: plan.id, key: plan.key })).json;
  assert.deepEqual([st.active, st.left, st.limit, st.term], [true, 3, 3, 'q']);
  console.log('5. Sends are counted by the quarter');

  // When the plan ends, what was sent stays as it is: it opens, but cannot be changed, and nothing new is sent.
  const sh = await maker.evaluate(() => JSON.parse(localStorage.getItem('nice-list-shared')));
  assert.equal((await post('/update', { id: sh.id, key: 'wrong', fp })).status, 403);
  assert.equal((await post('/update', { id: sh.id, key: sh.key, fp })).status, 200);
  d1(['execute', 'always-yours', '--command', "UPDATE plans SET status = 'canceled'; UPDATE subs SET status = 'canceled'"]);
  assert.equal((await post('/update', { id: sh.id, key: sh.key, fp })).status, 402, 'a keepsake on an ended plan cannot be changed');
  assert.equal((await post('/link', { fp, id: id(3), pid: plan.id, pkey: plan.key })).status, 402, 'and nothing new can be sent');
  assert.equal((await post('/plan', { pid: plan.id, key: plan.key })).json.active, false);
  const late = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); watch(late, 'late');
  await late.goto(shortLink); await late.waitForURL(u => u.pathname.startsWith('/k/'), { timeout: 20000 }); await late.waitForSelector('#cover');
  assert.equal((await words(late)).comps[0], 'The sender has taken this card back.', 'frozen as it was (here, the note it was changed to), and still opens');
  console.log('6. An ended plan freezes what was sent');

  // The plan on its own: bought from the pricing page before any card, then My people opens for real.
  const tiersJson = await (await fetch(BASE + '/api/plans')).json();
  assert.deepEqual(tiersJson.tiers.map(t => [t.term, t.sends, t.pence]), [['q', 3, 2999], ['w', 5, 269]]); assert.equal(tiersJson.once.pence, 299, 'a single card is £2.99');
  const buyer = await (await browser.newContext({ viewport: { width: 390, height: 760 } })).newPage(); watch(buyer, 'buyer');
  await buyer.goto(BASE + '/#'); await buyer.evaluate(() => localStorage.clear()); await buyer.reload();
  await buyer.evaluate(() => document.getElementById('w-tracker').click()); await buyer.evaluate(() => { const a = JSON.parse(localStorage.getItem('nl-dash') || 'null') || ['birthdays', 'convos', 'gifts', 'goals', 'invites', 'stories']; if (!a.includes('people')) a.push('people'); localStorage.setItem('nl-dash', JSON.stringify(a)); }); await buyer.click('[data-dash="add"]'); await buyer.click('[data-trk="people"]'); await buyer.waitForSelector('.pp-row'); assert.ok(await buyer.locator('.pl-tips', { hasText: 'This is an example' }).count(), 'an example, not a tracker');
  await buyer.click('#w-next'); await buyer.waitForSelector('#pr-sub', { state: 'attached' });
  // Both drop-downs start closed.
  assert.equal(await buyer.locator('.pr-d[open]').count(), 0, 'pricing opens with both sections closed'); await buyer.click('.pr-d summary >> nth=0');
  // Each price is its own button; For you is open, For business is a drop-down beside it; Restore my plan sits below.
  assert.deepEqual(await buyer.$$eval('.pr-d[open] .pr-buy', x => x.map(b => b.dataset.buy)), ['once', 'w', 'q']);
  assert.match(await buyer.textContent('.pr-t'), /one card[\s\S]*a week[\s\S]*a quarter/); assert.ok(await buyer.$('#pl-restore'));
  assert.equal(await buyer.locator('.pr-d').count(), 2); assert.match(await buyer.textContent('#pr-custom'), /Contact us/);
  await buyer.click('#pr-week'); await buyer.waitForSelector('.pp-tabs', { timeout: 20000 });
  const bplan = await buyer.evaluate(() => JSON.parse(localStorage.getItem('nl-plan')));
  assert.equal((await post('/plan', { pid: bplan.id, key: bplan.key })).json.active, true, 'the plan is live with nothing sent');
  { const j = (await post('/plan', { pid: bplan.id, key: bplan.key })).json; assert.deepEqual([j.left, j.term], [5, 'w'], 'the weekly plan, no send used'); }
  console.log('7. The weekly plan alone, from the pricing page');

  // One card on its own: no plan opens and no send is used.
  const ofp = 'ab'.repeat(32), once = await post('/link', { fp: ofp, id: 'O'.repeat(22), pid: 'Q'.repeat(22), once: true });
  assert.equal(once.status, 200); assert.equal(once.json.once, true); assert.equal(once.json.plan, undefined, 'a one-off card opens no plan');
  console.log('8. A single card, paid by itself');

  // An invitation on a plan can be changed too: new date, same link, and guests are asked to reply again.
  const hp = await (await browser.newContext({ viewport: { width: 390, height: 760 } })).newPage(); watch(hp, 'host');
  await hp.goto(BASE + '/#plan=' + bplan.id + '.' + bplan.key); await hp.waitForSelector('[data-type="card"]');
  await hp.click('[data-type="invite"]'); await hp.click('#w-next'); await hp.click('[data-kind="wedding"]'); await hp.click('#w-next');
  const walk = async fill => { for (let i = 0; i < 24 && !(await hp.$('#w-linkcard')); i++) {
    const inp = await hp.$('#w-input'); if (inp && !(await inp.inputValue())) await inp.fill('The Khan family');
    if (await hp.$('#iv-date')) { await hp.fill('#iv-date', fill.d); if (!(await hp.inputValue('#iv-venue'))) await hp.fill('#iv-venue', 'Kew Gardens, London'); if (!(await hp.inputValue('#iv-time'))) await hp.fill('#iv-time', '14:00'); }
    if (await hp.$('#lt-in')) await hp.fill('#lt-in', 'Our wedding');
    await hp.click('#w-next'); await hp.waitForTimeout(150); } };
  await walk({ d: '2027-06-12' });
  await hp.waitForSelector('#w-linkcard', { timeout: 20000 });
  const iShort = await hp.getAttribute('#w-linkcard', 'href'); assert.ok(await hp.$('#w-edit'), 'an invitation sent on the plan can be changed');
  const gp = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); watch(gp, 'guest');
  await gp.goto(iShort); await gp.waitForSelector('#cover', { timeout: 20000 });
  assert.equal(await gp.innerText('#cv-upd'), '', 'nothing to say the first time');
  await hp.click('#w-edit'); await hp.waitForSelector('#w-next');
  for (let i = 0; i < 12 && !(await hp.$('#iv-date')); i++) { await hp.click('#w-back'); await hp.waitForTimeout(150); }
  await hp.fill('#iv-date', '2027-07-03');
  for (let i = 0; i < 24 && !(await hp.$('#w-linkcard')); i++) { await hp.click('#w-next'); await hp.waitForTimeout(150); }
  assert.equal(await hp.getAttribute('#w-linkcard', 'href'), iShort, 'the same link');
  await gp.goto('about:blank'); await gp.goto(iShort); await gp.waitForFunction(() => /reply again/.test((document.getElementById('cv-upd') || {}).innerText || ''), null, { timeout: 20000 });
  assert.match(await gp.innerText('#cv-upd'), /date has been updated\. Please reply again\./);
  console.log('9. An invitation changed after sending; guests told once and asked to reply again');

  // Stopping today: free, and only by whoever holds the plan.
  const stop = await post('/plan/cancel', { pid: bplan.id, key: bplan.key, how: 'now' });
  assert.equal(stop.status, 200); assert.equal(stop.json.active, false, 'stopped today, free');
  console.log('10. The weekly plan stopped today, free');
  assert.equal((await post('/plan/cancel', { pid: bplan.id, key: 'x'.repeat(32), how: 'now' })).status, 403, 'only the plan holder can cancel');

  assert.deepEqual(problems, []);
  await browser.close();
  console.log('\nThe plan works end to end.');
} finally { stop(); }
