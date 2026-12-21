// The site's price list, asked from several countries: each gets plans in its own currency; the page shows them.
//   node tests/regionapi.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8813, BASE = 'http://127.0.0.1:' + PORT;
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--var', 'ALLOW_FREE:1', '--var', 'STRIPE_SECRET_KEY:'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} }; process.on('exit', stop);
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
  const ask = async (cc) => (await fetch(BASE + '/api/plans', { headers: cc ? { 'x-country': cc } : {} })).json();
  // The local simulator may add a country of its own, so only check what we send when it does not.
  const probe = { country: '' };
  {
    const gb = await ask('GB'); assert.equal(gb.currency, 'gbp'); assert.deepEqual(gb.tiers.map(t => [t.term, t.pence]), [['q', 2199], ['w', 199]]);
    const none = await ask(''); assert.ok(none.currency);
    const jp = await ask('JP'); assert.equal(jp.currency, 'jpy'); assert.ok(jp.tiers[0].pence > 1500 && jp.tiers[0].pence < 9000, 'yen are whole');
    const ng = await ask('NG'); assert.equal(ng.currency, 'ngn');
    const us = await ask('US'); assert.equal(us.currency, 'usd'); assert.equal(us.tiers[0].pence, 2749); assert.equal(us.tiers[1].pence, 249);
    const zz = await ask('ZZ'); assert.equal(zz.currency, 'usd');
    for (const j of [jp, ng, us, zz]) assert.ok(j.tiers.length === 2 && j.once.pence > 0 && j.once.pence < j.tiers[0].pence && j.tiers[1].pence < j.tiers[0].pence, 'quarterly, weekly and one card, each priced');
  }
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const errs = [];
  for (const [cc, lang, re] of [['JP', 'ja-JP', /[¥￥]\s?\d/], ['US', 'en-US', /\$\d/], ['IN', 'en-IN', /₹\s?\d/]]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: lang, extraHTTPHeaders: { 'x-country': cc } });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e)));
    await p.goto(BASE + '/'); await p.waitForSelector('#w-menu'); await p.waitForTimeout(800); await p.click('#w-menu'); await p.click('#ab-pricing'); await p.waitForSelector('.pr');
    if (!probe.country) assert.match(await p.textContent('#w-body'), re, cc + ' sees its own currency');
    await ctx.close();
  }
  await b.close(); assert.deepEqual(errs, []); console.log('region api ok');
} finally { stop(); }
