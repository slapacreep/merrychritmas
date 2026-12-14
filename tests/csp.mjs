// The Content-Security-Policy, checked in a real browser against Cloudflare's simulator:
//   1. The home page and a card page run with no CSP complaint at all (every script of ours is allowed).
//   2. A script slipped into either page, as an attacker would try, does not run.
//   3. Every response carries the security headers.
//   node tests/csp.mjs      (needs Chrome: set CHROME_PATH if it is not found)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8815, BASE = 'http://127.0.0.1:' + PORT;
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--var', 'ALLOW_FREE:1', '--var', 'STRIPE_SECRET_KEY:',
  '--var', 'LINK_SECRET:csp-only-secret-0123456789abcdefghijklmnop'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} }; process.on('exit', stop);
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
  for (const path of ['/', '/k/birthday', '/api/plans']) {
    const h = (await fetch(BASE + path)).headers;
    for (const k of ['content-security-policy', 'strict-transport-security', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'cross-origin-opener-policy', 'cross-origin-resource-policy'])
      assert.ok(h.get(k), k + ' on ' + path);
    assert.ok(!/script-src[^;]*'unsafe-eval'/.test(h.get('content-security-policy')), 'no eval on ' + path);
  }
  assert.equal((await fetch(BASE + '/api/plans')).headers.get('cache-control'), 'no-store', 'API answers are never cached');
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  for (const path of ['/', '/k/birthday']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 800 } });
    await ctx.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + (e.blockedURI || '') + ' ' + (e.sample || ''))); });
    const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.goto(BASE + path); await p.waitForTimeout(2500);
    if (path === '/') { await p.click('[data-type="card"]'); await p.click('#w-next'); await p.waitForTimeout(600); }
    assert.deepEqual(await p.evaluate(() => window.__csp), [], 'no CSP complaints on ' + path);
    assert.deepEqual(errs, [], 'no errors on ' + path);
    // An attacker's script, added to the page: it must not run.
    const ran = await p.evaluate(() => new Promise(done => {
      window.__evil = false; const s = document.createElement('script'); s.textContent = 'window.__evil = true;'; document.body.appendChild(s);
      const d = document.createElement('div'); d.innerHTML = '<img src="x" onerror="window.__evil = true">'; document.body.appendChild(d);
      setTimeout(() => done(window.__evil), 600);
    }));
    assert.equal(ran, false, 'an injected script does not run on ' + path);
    await ctx.close();
  }
  await b.close(); console.log('csp ok');
} finally { stop(); }
