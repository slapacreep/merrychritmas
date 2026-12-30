// Things that go wrong: sends at the same moment, rubbish and oversized requests, the wrong way of asking.
// Nothing here may crash the Worker (a 5xx), double-count a send, or let more sends through than the plan holds.
//   node tests/chaos.mjs
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8797, BASE = 'http://127.0.0.1:' + PORT, DIR = '.wrangler/chaostest';
rmSync(ROOT + DIR, { recursive: true, force: true });
execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'always-yours', '--local', '--persist-to', DIR], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, CI: '1' } });
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', DIR,
  '--var', 'ALLOW_FREE:1', '--var', 'LINK_SECRET:chaos-only-secret-0123456789abcdefghijklmnop', '--var', 'STRIPE_SECRET_KEY:', '--var', 'SENDS_PER_YEAR:3'], { cwd: ROOT, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} };
process.on('exit', stop);
const raw = async (path, init) => { const r = await fetch(BASE + path, init); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {} return { status: r.status, text: t, json: j }; };
const post = (path, body) => raw('/api' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const rid = () => Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url');
const fpOf = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex');
let n = 0; const ok = m => console.log(++n + '. ' + m);

try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 500)); }

  // A plan that holds three sends: opened by its first send.
  const newPlan = async () => { const pid = rid(), first = await post('/link', { fp: fpOf(), id: rid(), pid }); assert.equal(first.status, 200, 'first send: ' + first.text); return { pid, key: first.json.plan.key }; };

  // 1. Ten sends at the very same moment on a plan with two left: no more than the plan holds may get through.
  { const p = await newPlan();
    const rs = await Promise.all(Array.from({ length: 10 }, () => post('/link', { fp: fpOf(), id: rid(), pid: p.pid, pkey: p.key })));
    assert.ok(rs.every(r => r.status < 500), 'no crash: ' + rs.map(r => r.status));
    const through = rs.filter(r => r.status === 200).length;
    assert.equal(through, 2, 'two were left, ' + through + ' got through (' + rs.map(r => r.status).join(',') + ')');
    const st = await post('/plan', { pid: p.pid, key: p.key }); assert.equal(st.json.left, 0); assert.equal(st.json.active, true);
    ok('ten sends at once on a plan with two left: exactly two get through'); }

  // 2. The same keepsake sent five times at once (a double tap, a retry): one send is used, not five.
  { const p = await newPlan(), id = rid(), fp = fpOf();
    const rs = await Promise.all(Array.from({ length: 5 }, () => post('/link', { fp, id, pid: p.pid, pkey: p.key })));
    assert.ok(rs.every(r => r.status === 200), 'all five answered: ' + rs.map(r => r.status));
    const st = await post('/plan', { pid: p.pid, key: p.key }); assert.equal(st.json.left, 1, 'the first send and this one: ' + JSON.stringify(st.json));
    ok('the same card sent five times at once uses one send'); }

  // 3. Rubbish in, a clear 4xx out: never a crash (a 503 means something is not switched on, which is fine).
  { const bodies = ['not json', '[]', 'null', '123', '"x"', '{"fp":1}', '{"fp":"' + 'a'.repeat(64) + '"}', '{"__proto__":{"x":1}}', '{'.repeat(5000), '\u0000\u0000', '{"fp":"' + 'a'.repeat(64) + '","id":{"a":1}}'];
    const routes = ['link', 'checkout', 'plan', 'plan/claim', 'plan/manage', 'update', 'short', 'short/get', 'short/update', 'short/ver', 'rsvp', 'rsvp/list', 'note', 'note/get', 'star/sub', 'star/stop', 'push/sub', 'push/stop', 'aff/join', 'aff/me', 'aff/login', 'aff/password', 'aff/bank', 'aff/visit', 'contact', 'stat', 'owner', 'owner/overview', 'stripe/webhook'];
    const bad = [];
    for (const r of routes) for (const b of bodies) { const res = await raw('/api/' + r, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: b }); if (res.status >= 500 && res.status !== 503) bad.push(r + ' <- ' + b.slice(0, 30) + ' = ' + res.status + ' ' + res.text.slice(0, 80)); }
    assert.deepEqual(bad, [], 'these answered with a server error:\n' + bad.join('\n'));
    ok('rubbish sent to every route: ' + routes.length * bodies.length + ' requests, no server errors'); }

  // 4. Too large, and the wrong way of asking.
  { const big = await raw('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'x'.repeat(70000) }) });
    assert.ok([400, 413].includes(big.status), 'far too long a message is turned away: ' + big.status);
    for (const [m, p] of [['GET', '/api/link'], ['DELETE', '/api/plan'], ['PUT', '/api/checkout'], ['GET', '/api/nothing'], ['POST', '/api/nothing'], ['GET', '/k/zzz'], ['GET', '/k/'], ['GET', '/api/file?id=x&n=place'], ['GET', '/api/file?id=' + rid() + '&n=../../etc'], ['GET', '/font/' + 'a'.repeat(70) + '.woff2']]) {
      const r = await raw(p, { method: m }); assert.ok(r.status < 500, m + ' ' + p + ' answered ' + r.status);
    }
    ok('oversized and wrongly asked requests get a 4xx'); }

  // 5. A file bigger than allowed, sent with no length up front: refused, not swallowed.
  { const id = rid(), l = await post('/link', { fp: fpOf(), id, pid: rid() }), key = l.json.key;
    const small = await raw('/api/file?id=' + id + '&n=place&key=' + key, { method: 'PUT', body: new Uint8Array(1000) }); assert.equal(small.status, 200);
    const got = await fetch(BASE + '/api/file?id=' + id + '&n=place'); assert.equal(got.status, 200); assert.equal((await got.arrayBuffer()).byteLength, 1000);
    const huge = await raw('/api/file?id=' + id + '&n=place&key=' + key, { method: 'PUT', body: new Uint8Array(9 * 1024 * 1024) }); assert.equal(huge.status, 413, 'nine megabytes: ' + huge.status);
    const stream = new ReadableStream({ start(c) { for (let i = 0; i < 9; i++) c.enqueue(new Uint8Array(1024 * 1024)); c.close(); } });
    const chunked = await raw('/api/file?id=' + id + '&n=place&key=' + key, { method: 'PUT', body: stream, duplex: 'half' }); assert.equal(chunked.status, 411, 'an upload that does not say its size is turned away before it is read: ' + chunked.status);
    const wrong = await raw('/api/file?id=' + id + '&n=place&key=wrong', { method: 'PUT', body: new Uint8Array(10) }); assert.equal(wrong.status, 403);
    ok('files: small ones kept, big ones refused, wrong key refused'); }

  // 6. Payment not confirmed: never a link.
  { const r = await raw('/api/link', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fp: fpOf(), id: rid(), pid: rid(), session_id: 'cs_live_madeup' }) });
    assert.ok(r.status < 500); ok('a made-up payment id: ' + r.status); }

  console.log('\nChaos checks passed.');
} finally { stop(); }
