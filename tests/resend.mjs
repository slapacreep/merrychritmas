// "Restore & resend": a link at the bottom of the keepsake and invitation steps and in About, a full how-it-works page, and a row in the plan table.
//   node tests/resend.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8799, BASE = 'http://127.0.0.1:' + PORT;
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--var', 'ALLOW_FREE:1'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} }; process.on('exit', stop);
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
  const problems = [], b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const p = await (await b.newContext({ viewport: { width: 390, height: 800 } })).newPage(); p.on('pageerror', e => problems.push(e.message));
  await p.goto(BASE + '/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  for (const type of ['card', 'invite']) {
    await p.click('[data-type="' + type + '"]'); await p.click('#w-next'); await p.waitForSelector('#w-resend');
    await p.click('#w-resend'); await p.waitForSelector('#about h2');
    assert.equal((await p.textContent('#about h2')).trim(), 'Restore & resend');
    assert.equal(await p.$$eval('#about ol li', x => x.length), 4, 'four steps');
    assert.match(await p.textContent('#about ol'), /Save a backup to edit it on any phone/, 'the step names the real button');
    assert.ok(await p.$('#about input#w-restore'), 'the file chooser is on the page');
    await p.click('#about-close'); await p.click('#w-back');
  }
  await p.click('#w-pricing'); await p.waitForSelector('.pr');
  assert.match(await p.textContent('.pr'), /Edit and resend/, 'a row in the plan table');
  assert.equal(await p.$('.pr label[for="w-restore"]'), null, 'no longer under pricing');
  await p.click('#about-close').catch(() => {});
  await p.click('#w-about'); await p.waitForSelector('#about');
  assert.match(await p.textContent('#about'), /Restore & resend/, 'also in About');
  await p.click('#about-close');
  await p.goto(BASE + '/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.selectOption('#w-lang', 'ja'); await p.waitForTimeout(500);
  await p.click('[data-type="card"]'); await p.click('#w-next'); await p.click('#w-resend'); await p.waitForSelector('#about ol');
  assert.match(await p.textContent('#about h2'), /復元して再送信/, 'translated');
  await b.close(); assert.deepEqual(problems, []); console.log('resend ok');
} finally { stop(); }
