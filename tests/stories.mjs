// My stories: your timelines (made, sent to you, added by link), kept on the phone, saved online locked, and saved
// to a file that brings them back on another phone. Runs against Cloudflare's own simulator on port 8793.
//   node tests/stories.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8793, BASE = 'http://127.0.0.1:' + PORT;
rmSync(ROOT + '.wrangler/stories', { recursive: true, force: true });
execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'always-yours', '--local', '--persist-to', '.wrangler/stories'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, CI: '1' } });
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', '.wrangler/stories', '--var', 'ALLOW_FREE:1', '--var', 'LINK_SECRET:stories-only-secret-0123456789abcdefghijkl', '--var', 'STRIPE_SECRET_KEY:'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} };
process.on('exit', stop);
for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const errors = [], sent = [];
async function phone(seed) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  if (seed) await ctx.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const k in s) localStorage.setItem(k, s[k]); } }, seed);
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(String(e)));
  p.on('request', q => { if (q.url().includes('/api/stories/')) sent.push(q.postData() || ''); });
  await p.goto(BASE + '/'); await p.waitForSelector('#w-tracker', { state: 'attached' }); await p.evaluate(() => document.getElementById('w-tracker').click()); await p.click('[data-trk="stories"]'); await p.waitForSelector('#ms-on', { state: 'attached' });
  return p;
}
const items = p => p.$$eval('.ms-item', l => l.map(e => e.querySelector('b').textContent + ' | ' + e.querySelector('small').textContent.split(' \u00b7 ')[0]));
try {
  const now = Date.now();
  const A = await phone({
    'nl-sent': JSON.stringify([{ id: 'abcdefghijklmnopqrstuv', url: BASE + '/s/abc', title: 'Grace and Zain', occ: 'timeline', to: 'Grace', at: now - 5000 }, { id: 'bbbbbbbbbbbbbbbbbbbbbb', url: BASE + '/s/b', title: 'Birthday', occ: 'birthday', to: 'Sam', at: now }]),
    'nl-received': JSON.stringify([{ id: 'cccccccccccccccccccccc', occ: 'ourstory', from: 'Amira', to: 'Zain', at: now - 9000 }]),
  });
  // Only timelines: the one made here and the one sent here; a birthday card is not one.
  assert.deepEqual((await items(A)).sort(), ['Grace and Zain | Made by you', 'Our love story | Sent to you'].sort());
  // Kept online, locked: nothing readable leaves the phone.
  await A.waitForFunction(() => document.getElementById('ms-on').textContent === 'Saved online', null, { timeout: 15000 });
  assert.ok(sent.length && sent.every(b => !/Grace|Amira|Zain/.test(b)), 'the online copy is locked');
  // Added by its link.
  await A.fill('#ms-link', BASE + '/k/timeline?i=x#abc'); await A.fill('#ms-name', 'Our trip'); await A.click('#ms-add');
  await A.waitForSelector('.ms-item >> text=Our trip');
  assert.ok((await items(A)).includes('Our trip | Added by you'));
  await A.fill('#ms-link', 'https://example.com/x'); await A.click('#ms-add');
  assert.match(await A.textContent('#ms-on'), /could not be read/);
  await A.screenshot({ path: '/tmp/em/stories.png' });
  // Removed, it stays removed.
  await A.click('.ms-item:has-text("Our love story") [data-msx]'); await A.waitForTimeout(300);
  assert.ok(!(await items(A)).some(t => t.startsWith('Our love story')));
  await A.waitForFunction(() => document.getElementById('ms-on').textContent === 'Saved online', null, { timeout: 15000 });
  // Saved as a file: a page that lists them, carrying the list.
  const [dl] = await Promise.all([A.waitForEvent('download'), A.click('#ms-save')]);
  assert.equal(dl.suggestedFilename(), 'always-yours-my-stories.html');
  const file = readFileSync(await dl.path(), 'utf8');
  assert.ok(file.includes('Grace and Zain') && file.includes('Our trip') && !file.includes('Our love story') && file.includes('id="ay-stories"'));
  // A new phone: opening the file brings them all back, and the online copy too.
  const B = await phone(null);
  assert.equal((await items(B)).length, 0);
  await B.setInputFiles('#ms-file', await dl.path());
  await B.waitForSelector('.ms-item >> text=Our trip');
  assert.deepEqual((await items(B)).sort(), ['Grace and Zain | Made by you', 'Our trip | Added by you'].sort());
  // Another phone holding only the key (as the file gives it) finds the list online.
  const sk = await A.evaluate(() => localStorage.getItem('nl-stories-sk'));
  const C = await phone({ 'nl-stories-sk': sk });
  await C.waitForSelector('.ms-item >> text=Grace and Zain', { timeout: 15000 });
  assert.equal((await items(C)).length, 2);
  // A new timeline is started from here: a clean card, already a timeline, in the create room.
  await C.click('#w-next'); await C.waitForSelector('#play.qc', { timeout: 15000 });
  assert.equal(await C.evaluate(() => (JSON.parse(localStorage.getItem('nice-list-draft-7') || '{}').occ || '')), 'timeline');
  assert.deepEqual(errors, []);
  console.log('stories ok');
} finally { await browser.close(); stop(); }
process.exit(0);
