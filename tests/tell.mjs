// The small arrow under every keepsake and invitation: the card itself grows downwards and a note of a few
// sentences (two at most) sits inside it, under the name. One at a time; the card beside it keeps its own size.
//   node tests/tell.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8805, BASE = 'http://127.0.0.1:' + PORT;
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', '.wrangler/telltest'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} }; process.on('exit', stop);
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
  const problems = [], b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined }), p = await (await b.newContext({ viewport: { width: 390, height: 780 }, locale: 'en-GB' })).newPage(); p.on('pageerror', e => problems.push(e.message));
  await p.goto(BASE + '/'); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); await p.waitForTimeout(1200);
  for (const [t, a] of [['card', 'occ'], ['invite', 'kind']]) {
    await p.click(`[data-type="${t}"]`); await p.waitForTimeout(400); if (!(await p.$(`[data-${a}]`))) await p.click('#w-next'); await p.waitForSelector(`[data-${a}]`); await p.waitForTimeout(600);
    assert.equal(await p.$$eval(`.w-occ [data-${a}]`, (x) => x.filter(e => !e.parentNode.querySelector('.oc-more')).length), 0, 'an arrow under every one');
    const said = await p.$$eval('.oc-more', bs => bs.map(x => { x.click(); const s = x.parentNode.querySelector('.oc-tell p').textContent; x.click(); return [x.dataset.tell, s]; }));
    for (const [k, s] of said) { const n = (s.match(/[.?!…](\s|$)/g) || []).length; assert.ok(n >= 1 && n <= 2 && s.length > 20, k + ': one or two sentences: ' + s); }
    if (t === 'invite') assert.ok(said.find(x => x[0] === 'comeover')[1].startsWith('For when you would like someone to drop by to enjoy their company.'));
    assert.equal(new Set(said.map(x => x[1])).size, said.length, 'each its own'); await p.waitForTimeout(1300);
    const one = '[data-tell="' + (t === 'card' ? 'wedding' : 'party') + '"]'; await p.click(one); await p.waitForTimeout(1300); assert.equal(await p.getAttribute(one, 'aria-expanded'), 'true'); assert.ok(await p.$eval('.oc-tell', d => d.offsetHeight) > 60, 'it slides open'); const held = await p.$eval(one, x => { const c = x.parentNode, r = c.getBoundingClientRect(), w = c.querySelector('.oc-tell p').getBoundingClientRect(), near = [...c.parentNode.children].filter(o => o !== c && Math.abs(o.offsetTop - c.offsetTop) < 4); return { inside: c.querySelector('.oc-tell') !== null && w.left >= r.left && w.right <= r.right && w.top > r.top && w.bottom <= r.bottom, below: w.top > x.getBoundingClientRect().bottom - 1, near: near.every(o => o.offsetHeight < c.offsetHeight - 40) }; }); assert.deepEqual(held, { inside: true, below: true, near: true }, 'the card itself grows, the words inside it under the name, and its neighbour does not'); assert.equal(await p.$$eval('[aria-pressed="true"][data-' + a + ']', x => x.length), 0, 'and nothing has been chosen');
    await p.click('[data-tell="birthday"]'); await p.waitForTimeout(1300); assert.equal(await p.$$eval('.oc-tell', x => x.length), 1, 'one at a time'); await p.click('[data-tell="birthday"]'); await p.waitForTimeout(1300); assert.equal(await p.$$eval('.oc-tell, .oc-card.open, [data-held]', x => x.length), 0, 'and it closes, with nothing left behind');
    await p.click('#ocq-b'); await p.waitForTimeout(400); const mile = await p.evaluate(() => { document.querySelector('[data-ocqc="spec"]').click(); return [...document.querySelectorAll('#ocq-out [data-occ], #ocq-out [data-kind]')].map(x => x.dataset.occ || x.dataset.kind); });
    for (const k of t === 'card' ? ['birthday', 'baby', 'graduation'] : ['babyshower', 'birthday', 'graduation']) assert.ok(mile.includes(k), k + ' is a special moment'); assert.ok(!mile.includes('pto'));
    await p.click('[data-tell="graduation"]'); await p.waitForTimeout(600); assert.equal(await p.$$eval('.oc-tell.on', x => x.length), 1); await p.reload(); await p.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 15000 }); await p.waitForTimeout(1200); if (!(await p.isVisible('[data-type="card"]'))) { await p.click('#w-back'); await p.waitForTimeout(1300); }
  }
  assert.deepEqual(problems, []); console.log('tell ok');
} finally { stop(); }
process.exit(0);
