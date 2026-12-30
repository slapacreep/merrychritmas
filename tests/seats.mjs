// An invitation with a set number of places: everyone who opens it sees how many are left, the number falls as people
// say yes, and the last place can only go once. Against Cloudflare's own simulator on port 8798.
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8798, BASE = 'http://127.0.0.1:' + PORT;
rmSync(ROOT + '.wrangler/seats', { recursive: true, force: true });
execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'always-yours', '--local', '--persist-to', '.wrangler/seats'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, CI: '1' } });
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', '.wrangler/seats', '--var', 'ALLOW_FREE:1', '--var', 'LINK_SECRET:seat-only-secret-0123456789abcdefghijklmn', '--var', 'STRIPE_SECRET_KEY:'], { cwd: ROOT, stdio: 'ignore', detached: true, env: { ...process.env, CI: '1' } });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} };
process.on('exit', stop);
for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] }), errors = [];
const page = async () => { const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB' })).newPage(); p.on('pageerror', e => errors.push(String(e))); return p; };
try {
  const host = await page(); if (process.env.SHOT) await host.addInitScript(() => { try { localStorage.setItem('nl-font', 'k'); } catch (e) {} });
  await host.goto(BASE + '/'); await host.click('[data-type="invite"]'); await host.click('#w-next'); await host.click('[data-kind="dinner"]'); await host.click('#w-next'); const seen = []; let set = false;
  for (let i = 0; i < 26; i++) {
    if (await host.isVisible('#pay-plan') || await host.isVisible('#buy-now') || await host.isVisible('#pay-row')) break; seen.push(await host.textContent('#w-body h1'));
    if (await host.isVisible('#iv-st')) { await host.fill('#iv-st', '2'); set = true; }
    for (const [q, v] of [['#w-input', 'Zain'], ['#iv-d', '2031-06-12'], ['#iv-date', '2031-06-12'], ['#iv-t', '19:30'], ['#iv-time', '19:30'], ['#iv-v', 'The Laurels']]) if (await host.isVisible(q) && !(await host.inputValue(q))) await host.fill(q, v);
    await host.click('#w-next'); await host.waitForTimeout(200);
  }
  assert.ok(set, 'the places are asked for: ' + seen.join(' > '));
  if (!(await host.isVisible('#pay-row'))) { if (await host.isVisible('#buy-now')) await host.click('#buy-now'); if (await host.isVisible('#lt-in')) { await host.fill('#lt-in', 'Dinner'); await host.click('#buy-next'); } }
  await host.click('#pay-plan'); await host.waitForSelector('#w-linkcard', { timeout: 20000 }); const link = await host.getAttribute('#w-linkcard', 'data-long');
  const open = async () => { const g = await page(); await g.goto(link); await g.waitForSelector('#seal.ready', { timeout: 20000 }); await g.click('#seal'); return g; };
  const left = (g, re) => g.waitForFunction(r => { const e = document.getElementById('inv-seats'); return e && new RegExp(r).test(e.textContent); }, re, { timeout: 25000 });
  const yes = async (g, name) => { await g.click('#inv-rsvp'); await g.waitForSelector('#rsvp-name'); await g.fill('#rsvp-name', name); await g.click('#rsvp-y'); };
  const a = await open(), b = await open(), c = await open(); for (const g of [a, b, c]) await left(g, '2 places left');
  if (process.env.SHOT) for (let i = 0; i < 24; i++) { await a.screenshot({ path: process.env.SHOT + 'cool' + String(i).padStart(2, '0') + '.png' }); }
  await yes(a, 'Sara'); await left(a, 'One place left'); await left(b, 'One place left');   // (b was only looking, and still sees it fall)
  await yes(b, 'Omar'); await left(b, 'Every place is taken'); await left(c, 'Every place is taken'); assert.equal(await c.isDisabled('#inv-rsvp'), true, 'nobody else can take one'); assert.equal(await a.isDisabled('#inv-rsvp'), false, 'someone who has a place may still change their mind');
  // The page is not what holds the line: the server refuses too.
  const r = await c.evaluate(async () => { const e = document.getElementById('inv-rsvp'); e.disabled = false; e.click(); await new Promise(r => setTimeout(r, 400)); document.getElementById('rsvp-name').value = 'Late'; document.getElementById('rsvp-y').click(); await new Promise(r => setTimeout(r, 2500)); return document.getElementById('rsvp-note').textContent; }); assert.match(r, /Every place is taken/);
  await a.click('#inv-rsvp'); await a.waitForSelector('#rsvp-n'); await a.click('#rsvp-n'); await left(c, 'One place left'); assert.equal(await c.isDisabled('#inv-rsvp'), false, 'a place given up is offered again');
  assert.deepEqual(errors, []); console.log('seats ok');
} finally { await browser.close(); stop(); }
process.exit(0);
