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
await page.click('[data-type="card"]'); await page.click('#w-next'); await page.waitForTimeout(200);
await page.click('[data-occ="christmas"]'); await page.click('#w-next'); await page.waitForTimeout(200);
await rests('before any tune');
await toMusic(); await rests('music step, nothing playing');

const tune = (n) => page.locator('.mu-tune').nth(n);
await tune(0).click(); await heard('a tune picked');
await tune(0).click(); await rests('the same tune touched again');
await tune(0).click(); await heard('a tune picked again');
await page.click('.mu-tune[data-tune="x"]'); await rests('Silence');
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
