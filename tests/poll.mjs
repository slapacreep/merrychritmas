// A poll: made like an invitation, with no day or place; everyone who opens it answers the questions, and only the
// sender reads the answers. Against Cloudflare's own simulator on port 8797.
//   node tests/poll.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8797, BASE = 'http://127.0.0.1:' + PORT;
rmSync(ROOT + '.wrangler/poll', { recursive: true, force: true });
execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'always-yours', '--local', '--persist-to', '.wrangler/poll'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, CI: '1' } });
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', '.wrangler/poll', '--var', 'ALLOW_FREE:1', '--var', 'LINK_SECRET:poll-only-secret-0123456789abcdefghijklmn', '--var', 'STRIPE_SECRET_KEY:'], { cwd: ROOT, stdio: 'ignore', detached: true, env: { ...process.env, CI: '1' } });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} };
process.on('exit', stop);
for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const errors = [], sent = [];
const page = async () => { const p = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', e => errors.push(String(e))); p.on('request', q => { if (/\/api\/rsvp$/.test(q.url())) sent.push(q.postData() || ''); }); return p; };
const h1 = p => p.textContent('#w-body h1');
try {
  // The sender makes it: Invitation, then Poll.
  const host = await page();
  // Surveys are for business: nothing on the ordinary invitation page offers one. B2B, the industry, the brand, then Survey.
  await host.goto(BASE + '/'); await host.click('[data-type="invite"]'); await host.click('#w-next'); await host.waitForSelector('[data-kind="wedding"]'); assert.equal(await host.$$eval('[data-kind="poll"], [data-type="survey"]', a => a.length), 0);
  await host.click('#w-back'); await host.click('#w-biz'); await host.waitForSelector('[data-bzind]'); assert.equal(await host.$$eval('[data-bzind]', a => a.length), 14);
  await host.click('[data-bzind="hospitality"]'); await host.click('#w-next'); await host.waitForSelector('#bz-name'); await host.fill('#bz-name', 'The Laurels'); await host.click('#w-next');
  await host.waitForSelector('[data-type="tracker"]'); assert.deepEqual(await host.$$eval('.w-type[data-type]', a => a.map(b => b.textContent)), ['Keepsake', 'Invitation', 'Business keeping'], 'Business keeping stands where Survey was'); assert.equal(await host.$('[data-type="survey"]'), null);
  // The industry's own come first, on cards, invitations and forms alike.
  await host.click('[data-type="card"]'); await host.click('#w-next'); await host.waitForSelector('[data-occ]'); assert.equal(await h1(host), 'Keepsake'); assert.equal(await host.$$eval('#w-body h2', a => a.length), 0, 'one list, with nothing set apart by the industry'); { const n = await host.$$eval('[data-occ]', a => a.map(b => b.textContent.trim())), m = n.filter(x => x !== 'Custom'); assert.deepEqual(m, m.slice().sort((x, y) => x.localeCompare(y)), 'A to Z'); assert.ok(n.length > 20); }
  // A survey is an invitation to answer: it is found among the invitations, and one tap goes back to them.
  await host.click('#w-back'); await host.waitForSelector('[data-type="invite"]'); await host.click('[data-type="invite"]'); await host.click('#w-next'); await host.waitForSelector('[data-svgo="1"]'); assert.equal((await host.textContent('[data-svgo="1"]')).trim(), 'Survey');
  await host.click('[data-svgo="1"]'); await host.waitForSelector('[data-svf]'); assert.equal(await h1(host), 'Survey'); await host.click('[data-svgo="0"]'); await host.waitForSelector('[data-kind]'); assert.equal(await h1(host), 'Invitation'); await host.click('[data-svgo="1"]'); await host.waitForSelector('[data-svf]');
  assert.deepEqual((await host.$$eval('[data-svf]', a => a.map(b => b.dataset.svf))).slice(0, 3), ['stay', 'dining', 'prefer']);
  await host.click('[data-svf="stay"]'); assert.equal(await host.evaluate(() => JSON.parse(localStorage.getItem('nice-list-draft-7')).inv.qs[0].q), 'How was your room?');
  await host.click('[data-svf="blank"]'); await host.click('#w-next');
  await host.fill('#w-input', 'Friday dinner'); await host.click('#w-next');
  const seen = [];
  // Through the pages to the questions. Nothing has to be filled in on the way: a poll needs no day and no place.
  for (let i = 0; i < 8; i++) { const t = await h1(host); seen.push(t); if (/Reply/.test(t)) break; await host.click('#w-next'); await host.waitForTimeout(150); }
  assert.match(await h1(host), /Reply/, 'the questions page is reached: ' + seen.join(' > '));
  // A poll begins with one question and two empty responses, each up to 24 characters.
  assert.equal(await host.$$eval('[data-qq]', l => l.length), 1); assert.deepEqual(await host.$$eval('[data-qo="0"]', l => l.map(i => i.value)), ['', '']);
  assert.equal(await host.getAttribute('[data-qo="0"][data-k="0"]', 'maxlength'), '24');
  await host.fill('[data-qq="0"]', 'Where shall we eat?'); await host.fill('[data-qo="0"][data-k="0"]', 'The Italian on the corner'); await host.fill('[data-qo="0"][data-k="1"]', 'Thai');
  assert.equal(await host.inputValue('[data-qo="0"][data-k="0"]'), 'The Italian on the corner'.slice(0, 24));
  await host.click('[data-qoadd="0"]'); await host.fill('[data-qo="0"][data-k="2"]', 'Stay in and cook');
  await host.click('#iv-qadd'); assert.deepEqual(await host.$$eval('[data-qo="1"]', l => l.map(i => i.value)), ['', ''], 'a new question in a poll starts empty too');
  await host.fill('[data-qq="1"]', 'What time?'); await host.fill('[data-qo="1"][data-k="0"]', '7 pm'); await host.fill('[data-qo="1"][data-k="1"]', '8 pm');
  for (let i = 0; i < 8; i++) { if (await host.isVisible('#pay-plan') || await host.isVisible('#buy-now') || await host.isVisible('#pay-row')) break; if (await host.isVisible('#w-input')) await host.fill('#w-input', 'Zain'); await host.click('#w-next'); await host.waitForTimeout(200); }
  if (!(await host.isVisible('#pay-row'))) { if (await host.isVisible('#buy-now')) await host.click('#buy-now'); if (await host.isVisible('#lt-in')) { await host.fill('#lt-in', 'A quick question'); await host.click('#buy-next'); } }
  await host.click('#pay-plan'); await host.waitForSelector('#w-linkcard', { timeout: 20000 });
  const link = await host.getAttribute('#w-linkcard', 'data-long');

  // Two people answer.
  const answer = async (name, a0, a1) => {
    const g = await page(); await g.goto(link); await g.waitForSelector('#seal.ready', { timeout: 20000 }); await g.click('#seal'); await g.waitForTimeout(2500);
    assert.equal((await g.textContent('#inv-rsvp')).trim(), 'Answer'); assert.equal(await g.$('#inv-cal'), null, 'no calendar button without a day'); assert.equal(await g.$('#inv-map'), null, 'and no map without a place');
    await g.click('#inv-rsvp'); await g.waitForSelector('#rsvp-qsend');
    assert.equal(await g.$('#rsvp-y'), null, 'a poll does not ask whether you are coming'); assert.equal(await g.textContent('#rsvp-ql0'), 'Where shall we eat?');
    assert.deepEqual(await g.$$eval('#rsvp-q0 [data-v]', l => l.map(b => b.textContent)), ['The Italian on the corne', 'Thai', 'Stay in and cook']);
    // Nothing goes without a name and every question answered.
    await g.click('#rsvp-q0 [data-v="' + a0 + '"]'); await g.click('#rsvp-qsend'); assert.match(await g.textContent('#rsvp-note'), /answer each question/);
    await g.click('#rsvp-q1 [data-v="' + a1 + '"]'); await g.click('#rsvp-qsend'); assert.match(await g.textContent('#rsvp-note'), /add your name/);
    await g.fill('#rsvp-name', name); await g.click('#rsvp-qsend');
    await g.waitForFunction(() => /You answered/.test(document.getElementById('inv-rsvp').textContent), null, { timeout: 15000 });
    return g;
  };
  const g1 = await answer('Sara', 'Thai', '7 pm'); await answer('Omar', 'Thai', '8 pm');
  // Changing an answer replaces it: still one answer each.
  await g1.click('#inv-rsvp'); await g1.waitForSelector('#rsvp-qsend'); assert.equal(await g1.inputValue('#rsvp-name'), 'Sara'); assert.equal(await g1.getAttribute('#rsvp-q0', 'data-v'), 'Thai');
  await g1.click('#rsvp-q0 [data-v="Stay in and cook"]'); await g1.click('#rsvp-qsend'); for (let i = 0; i < 60 && sent.length < 3; i++) await g1.waitForTimeout(250); await g1.waitForTimeout(600);
  // What was sent is locked: no name and no answer can be read on the way.
  assert.ok(sent.length >= 3); assert.ok(sent.every(b => !/Sara|Omar|Thai|cook|7 pm/.test(b)), 'answers travel locked');

  // The sender reads the answers, counted.
  const hostLink = await host.evaluate(() => { const b = document.getElementById('gl-host') || document.querySelector('[data-hostlink]'); return b ? b.getAttribute('data-link') || '' : ''; });
  await host.click('#gl-replies'); await host.waitForSelector('.rs-list .rs-sum, .rs-list p', { timeout: 15000 }); await host.waitForFunction(() => /Answered/.test(document.querySelector('.rs-list').textContent), null, { timeout: 15000 });
  const txt = await host.textContent('.rs-list');
  assert.match(txt, /2\s*Answered/); assert.doesNotMatch(txt, /Not coming|Coming/); assert.match(txt, /Where shall we eat\?/);
  assert.match(txt, /Thai\s*1/); assert.match(txt, /Stay in and cook\s*1/); assert.match(txt, /7 pm\s*1/); assert.match(txt, /8 pm\s*1/); assert.match(txt, /Sara/); assert.match(txt, /Omar/);
  assert.deepEqual(errors, []);
  console.log('poll ok');
} finally { await browser.close(); stop(); }
