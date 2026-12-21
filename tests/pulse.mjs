// The stars pulse with a tune only while it is heard, in the maker's music step, and rest the moment it stops, for any reason.
//   node tests/pulse.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
// The studio hook (window.__studio) exists only in a copy of the page that asks for it, never on the site.
const src = readFileSync(ROOT + 'source/index.html', 'utf8'), at = src.indexOf('<script id="nl-main"');
writeFileSync('/tmp/pulse-page.html', src.slice(0, at) + '<script>window.NL_STUDIO = 1;</script>' + src.slice(at));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--autoplay-policy=no-user-gesture-required', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 375, height: 760 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const swell = () => page.evaluate(() => window.__studio.pulse());
const heard = async (label) => { await page.waitForTimeout(1500); assert.ok((await swell()) >= 0, label + ': the stars should pulse while the tune is heard'); };
const rests = async (label) => { await page.waitForTimeout(300); assert.equal(await swell(), -1, label + ': the stars should rest once it stops'); };
const next = async () => { await page.click('#w-next'); const inp = await page.$('#w-input'); if (inp && !(await inp.inputValue())) await inp.fill('Sam'); await page.waitForTimeout(250); };
const toMusic = async () => { for (let i = 0; i < 14 && !(await page.$('.mu-tune')); i++) await next(); assert.ok(await page.$('.mu-tune'), 'reached the music step'); };

// The seasonal tune (when a celebration is near) is switched off here so only the maker's own tunes are heard.
await page.addInitScript(() => { try { localStorage.setItem('nl-fest-mute', '1'); } catch (e) {} });
await page.goto('file:///tmp/pulse-page.html'); await page.waitForTimeout(1000);
// On the first page, with no sound playing, nothing pulses: the stars pulse only to a song that can be heard.
{ const seen = []; for (let i = 0; i < 12; i++) { seen.push(await swell()); await page.waitForTimeout(90); }
  assert.ok(seen.every(x => x === -1), 'first page: with no sound the stars rest (' + seen.map(x => x.toFixed(2)) + ')'); }
await page.click('[data-type="card"]'); await page.click('#w-next'); await page.waitForTimeout(200);
await page.click('[data-occ="christmas"]'); await page.click('#w-next'); await page.waitForTimeout(200);
await rests('before any tune');
await toMusic(); await rests('music step, nothing playing');

const tune = (n) => page.locator('.mu-tune').nth(n);
await tune(0).click(); await heard('a tune picked');
// While it plays, every star swells together with the song (one shared pulse, BEATNOW), in time with its notes, and it
// holds steady between them.
{ const bn = () => page.evaluate(() => window.__studio.mus().bn); let top = 0, low = 1, n = 0;
  for (let i = 0; i < 120; i++) { const v = await bn(); top = Math.max(top, v); low = Math.min(low, v); n++; await page.waitForTimeout(30); }
  console.log('  (tune: the stars\' pulse went between ' + low.toFixed(2) + ' and ' + top.toFixed(2) + ')');
  assert.ok(top > 0.3, 'the song makes the stars swell (' + top.toFixed(2) + ')');
  // Between notes the swell is held, steady: it never drops back to nothing while the song plays, and from one frame
  // to the next it only ever moves when a new note comes (no flicker from vibrato, echoes or a note dying away).
  assert.ok(low > 0.15, 'between the notes the stars hold their pulse (' + low.toFixed(2) + ')'); }
{ const seq = []; for (let i = 0; i < 90; i++) { seq.push(await page.evaluate(() => window.__studio.mus().bn)); await page.waitForTimeout(16); }
  let dips = 0; for (let i = 2; i < seq.length; i++) if (seq[i - 2] - seq[i - 1] > 0.02 && seq[i] - seq[i - 1] > 0.02) dips++;
  console.log('  (held: ' + dips + ' flickers in 90 frames)'); assert.ok(dips <= 3, 'the held pulse does not flicker (' + dips + ')'); }
await tune(0).click(); await rests('the same tune touched again');
await tune(0).click(); await heard('a tune picked again');
await page.click('.mu-tune[data-tune="x"]'); await rests('Silence');
await page.waitForTimeout(1600); { let top = 0; for (let i = 0; i < 20; i++) { top = Math.max(top, await page.evaluate(() => window.__studio.mus().bn)); await page.waitForTimeout(40); } assert.equal(top, 0, 'Silence: every star is still (' + top + ')'); }
await tune(0).click(); await heard('a tune picked before Next');
await next(); await rests('after Next');                       // the music stops, so the stars stop with it
await page.click('#w-back'); await page.waitForTimeout(400); await rests('Back to the music step');
await tune(0).click(); await heard('a tune picked before Back');
await page.click('#w-back'); await rests('after Back');

// An invitation behaves the same.
// The seasonal tune (when a celebration is near) is switched off here so only the maker's own tunes are heard.
await page.addInitScript(() => { try { localStorage.setItem('nl-fest-mute', '1'); } catch (e) {} });
await page.goto('file:///tmp/pulse-page.html'); await page.waitForTimeout(1000);
await page.click('[data-type="invite"]'); await page.click('#w-next'); await page.waitForTimeout(200);
await page.click('.w-occ-btn'); await page.click('#w-next'); await page.waitForTimeout(200);
await toMusic(); await rests('invitation, nothing playing');
await tune(0).click(); await heard('invitation, a tune picked');
await next(); await rests('invitation, after Next');

assert.deepEqual(errors, [], 'no page errors');
await browser.close();
console.log('Stars and tunes: all checks passed.');
