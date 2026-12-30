// npm run test:e2e : the privacy promise, checked end to end in a real browser against Cloudflare's own simulator.
//   1. Make a card (names, kind words, a location, a clue, a photo, your own music) and "pay" in test mode.
//   2. Check every request the browser sent: none may carry a name, a kind word, the clue or the location.
//   3. Check the stored photo and music cannot be read.
//   4. Open the link as the recipient; open it again offline from its Home Screen address.
//   5. Change one character of the link: it must refuse to open. Take away the public key: it must refuse too.
//   7. A card that opens at a time: closed before it, on the recipient's own clock and time zone, then the star sparkles.
//   8. Owner mode: a wrong owner code is refused; the right one makes a link without payment.
//   9. Affiliates: a sale through a link counts once, at 50%, shows on both dashboards, and never reaches the card.
//   6. A hostile card, paid for and signed, with code hidden in every field and in its locked files: nothing may run,
//      and its downloaded file must not be able to send anything off the device.
// Needs once:  npm install  and  npx playwright install chromium   (or set CHROME_PATH to an installed Chrome)
// It starts its own simulator in test mode (no Stripe, a throwaway signing key) on port 8799.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createHash, webcrypto } from 'node:crypto';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIX = ROOT + 'tests/fixtures/';
const PORT = 8799, BASE = 'http://127.0.0.1:' + PORT;
const SECRETS = ['Zain', 'Sam', 'You light up', '51.50', 'Our corner'];

// A fresh local database for affiliates and messages.
import { execFileSync } from 'node:child_process';
// A fresh test database every run, so a second run starts from the same place as the first.
rmSync(ROOT + '.wrangler/e2e', { recursive: true, force: true });
execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'always-yours', '--local', '--persist-to', '.wrangler/e2e'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, CI: '1' } });
// A throwaway key pair for reply reminders.
const vp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const VAPID = { pub: Buffer.from(await crypto.subtle.exportKey('raw', vp.publicKey)).toString('base64url'), priv: JSON.stringify(await crypto.subtle.exportKey('jwk', vp.privateKey)) };
const sim = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', '.wrangler/e2e',
  '--var', 'ALLOW_FREE:1', '--var', 'LINK_SECRET:e2e-only-secret-0123456789abcdefghijklmnop', '--var', 'STRIPE_SECRET_KEY:',
  '--var', 'VAPID_PUBLIC:' + VAPID.pub, '--var', 'VAPID_PRIVATE:' + VAPID.priv, '--var', 'OWNER_MODE:on', '--var', 'OWNER_CODE:e2e-owner-code-0123456789abcdefghij', '--var', 'BANK_KEY:' + Buffer.alloc(32, 7).toString('base64')],
  { cwd: ROOT, stdio: 'ignore', detached: true });
// The simulator runs in its own process group, so stopping it stops everything it started.
const stop = () => { try { process.kill(-sim.pid, 'SIGTERM'); } catch (e) {} };
process.on('exit', stop);
process.on('SIGINT', () => { stop(); process.exit(130); });

async function waitForSim() {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(BASE + '/')).ok) return; } catch (e) {}
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error('The simulator did not start. Try  npm run dev  to see why.');
}

const step = (n, t) => console.log(n + '. ' + t);

try {
  await waitForSim();
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const seen = [], problems = [];
  const watch = (p, who) => {
    p.on('pageerror', e => problems.push(who + ': ' + e.message));
    p.on('console', m => { if (/Content Security Policy|Refused to/.test(m.text())) problems.push(who + ' blocked: ' + m.text().slice(0, 160)); });
    p.on('request', r => { if (r.url().startsWith(BASE)) seen.push({ who, url: r.url(), body: r.postData() || '' }); });
  };

  // 1. The maker
  const maker = await (await browser.newContext({ viewport: { width: 390, height: 760 }, permissions: ['microphone'] })).newPage();
  watch(maker, 'maker');
  await maker.goto(BASE + '/');
  await maker.evaluate(() => localStorage.clear()); await maker.reload();
  await maker.click('[data-type="card"]'); await maker.click('#w-next'); await maker.click('[data-occ="christmas"]'); await maker.click('#w-next');
  // The greeting has a page of its own: shown in the brand's hand, with the box beneath to change it.
  assert.equal(await maker.textContent('#gr-show'), 'Merry Christmas'); assert.equal(await maker.inputValue('#w-greet'), 'Merry Christmas');
  // The name shares the greeting's page.
  await maker.fill('#w-input', 'Zain'); await maker.click('#w-next');
  // Star style has a page of its own, before the messages.
  await maker.waitForSelector('[data-fxpick]'); await maker.click('#w-next');
  await maker.fill('#c-0', 'You light up every room.');
  // The sender says the first one in their own voice (a test microphone here).
  await maker.click('[data-vrec="0"]'); await maker.waitForTimeout(1500); await maker.click('[data-vstop="0"]'); await maker.waitForSelector('[data-vplay="0"]', { timeout: 20000 });
  await maker.click('#w-next');
  await maker.setInputFiles('#mu-file', FIX + 'song.mp3'); await maker.waitForSelector('#mu-listen');
  await maker.click('#w-next');
  // "Always yours," and who it is from come last; then it is ready.
  assert.match(await maker.textContent('#w-body h1'), /Always yours,/); await maker.fill('#w-input', 'Sam'); await maker.click('#w-next');
  assert.match(await maker.textContent('#w-body h1'), /ready/);
  // The extras are not steps: each is a tap from the last page, and returns there.
  await maker.click('[data-more="place"]');
  await maker.click('[data-op="where"]'); await maker.click('#pl-pick'); await maker.fill('#pl-paste', '51.50070, -0.12460'); await maker.waitForSelector('#pl-loc-x');
  await maker.click('[data-op="how"]'); await maker.setInputFiles('#pl-photo', FIX + 'place.jpg'); await maker.waitForSelector('.pl-thumbs img');
  await maker.fill('#w-input', 'Our corner');
  assert.match(await maker.textContent('#w-next'), /Done/); await maker.click('#w-next'); assert.match(await maker.textContent('#w-body h1'), /ready/);
  await maker.click('[data-more="gift"]');
  assert.match(await maker.textContent('#w-body h1'), /Choose to add a gift/); assert.equal(await maker.getAttribute('[data-gift="n"]', 'aria-pressed'), 'true');
  await maker.click('#w-next');
  await maker.click('[data-more="endpic"]'); await maker.setInputFiles('#ep-file', FIX + 'place.jpg'); await maker.waitForSelector('#ep-img');
  await maker.click('#w-next'); assert.equal(await maker.getAttribute('[data-more="endpic"]', 'aria-pressed'), 'true'); if (!(await maker.isVisible('#pay-row'))) { if (await maker.isVisible('#buy-now')) await maker.click('#buy-now'); await maker.fill('#lt-in', 'Merry Christmas'); await maker.click('#buy-next'); } await maker.click('#pay-plan');
  await maker.waitForSelector('#w-linkcard', { timeout: 20000 });
  const link = await maker.getAttribute('#w-linkcard', 'data-long');
  // What is shown and sent is a short link, named after the title; it opens the same keepsake.
  const shortLink = await maker.getAttribute('#w-linkcard', 'href');
  assert.match(shortLink, /\/merry-christmas\/[A-Za-z0-9]{8}#[A-Za-z0-9_-]{20,}$/, 'the link is short and carries the title'); assert.ok(shortLink.length < 90);
  assert.equal((await maker.textContent('#w-linkcard b')).trim(), 'Merry Christmas', 'the title is the occasion\'s greeting unless changed');
  const shortHtml = await (await fetch(shortLink.split('#')[0])).text(); assert.match(shortHtml, /<meta property="og:title" content="Merry Christmas">/, 'a message preview shows the title');
  const sid = shortLink.split('#')[0].split('/').pop(), srow = await (await fetch(BASE + '/api/short/get', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: sid }) })).json();
  assert.ok(srow.data && !Buffer.from(srow.data, 'base64url').toString('latin1').includes('Zain'), 'the server holds the long link locked');
  const viaShort = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); watch(viaShort, 'short link');
  await viaShort.goto(shortLink); await viaShort.waitForURL(u => u.pathname.startsWith('/k/christmas'), { timeout: 20000 }); await viaShort.waitForSelector('#cover', { timeout: 20000 });
  assert.equal(viaShort.url().split('#')[1], link.split('#')[1], 'the short link opens the very same keepsake'); await viaShort.close();
  // Sending is the maker's own: three links that open their email, messages and WhatsApp with the link ready.
  const sends = await maker.$$eval('.w-send a', l => l.map(i => [i.textContent, i.getAttribute('href')]));
  assert.deepEqual(sends.map(s => s[0]), ['Email', 'Telegram', 'Text', 'WhatsApp', 'X'], 'email, text and WhatsApp, in order');
  assert.ok(['mailto:?subject=', 'https://t.me/share/url?url=', 'sms:?&body=', 'https://wa.me/?text=', 'https://twitter.com/intent/tweet?text='].every((q, i) => sends[i][1].startsWith(q)), 'each opens the right app');
  // Whatever an app sticks to the end of the link, it still opens the same keepsake.
  for (const tail of ['.', ')', '?fbclid=x1']) { const c2 = await browser.newContext({ viewport: { width: 390, height: 844 } }), p2 = await c2.newPage(); await p2.goto(shortLink + tail); await p2.waitForURL(u => u.pathname.startsWith('/k/christmas'), { timeout: 20000 }); assert.equal(p2.url().split('#')[1], link.split('#')[1], 'opens with ' + tail); await c2.close(); }
  assert.ok(sends.every(s => decodeURIComponent(s[1]).includes(shortLink)), 'each carries the whole link');
  const id = (await maker.evaluate(() => JSON.parse(localStorage.getItem('nice-list-shared')))).id;
  step(1, 'card made and paid for (test mode): a link of ' + link.length + ' characters');

  // 2. What the server saw
  // (A locked file is random bytes: three or four letters in a row turn up in it by chance, so there only the longer secrets are looked for.)
  const leaks = seen.filter(s => SECRETS.some(x => (x.length > 4 || !/\/api\/file\?/.test(s.url)) && (decodeURIComponent(s.url) + s.body).includes(x)));
  if (leaks.length) console.log('LEAKS', JSON.stringify(leaks.map(l => [l.url.slice(0, 120), String(l.body).slice(0, 200), SECRETS.filter(x => (decodeURIComponent(l.url) + l.body).includes(x))])));
  assert.deepEqual(leaks, [], 'no request may carry a name, kind word, clue or location');
  const checkout = JSON.parse(seen.find(s => s.url.endsWith('/api/checkout')).body);
  assert.deepEqual(Object.keys(checkout).sort(), ['fp', 'occ', 'pid', 'qty', 'tier'], 'checkout gets only a fingerprint, the occasion, the plan size, how many of it, and a random id for the plan');
  step(2, seen.length + ' requests to the site, none carrying the card');

  // 3. The stored files are locked
  const place = Buffer.from(await (await fetch(BASE + '/api/file?id=' + id + '&n=place')).arrayBuffer());
  const music = Buffer.from(await (await fetch(BASE + '/api/file?id=' + id + '&n=audio')).arrayBuffer());
  const voices = Buffer.from(await (await fetch(BASE + '/api/file?id=' + id + '&n=voices')).arrayBuffer());
  const endPic = Buffer.from(await (await fetch(BASE + '/api/file?id=' + id + '&n=end')).arrayBuffer());
  assert.ok(place.length > 1000 && music.length > 1000 && voices.length > 1000 && endPic.length > 1000, 'all four files were stored');
  for (const [name, buf] of [['photo', place], ['music', music], ['voice', voices], ['final photo', endPic]]) {
    // Short markers could turn up by chance in locked bytes, so they are only looked for where a real file would have them.
    for (const marker of ['data:image', 'audio/', '"imgs"', 'Zain']) assert.ok(!buf.includes(marker), 'stored ' + name + ' must not be readable (' + marker + ')');
    for (const head of ['ID3', '\xff\xd8\xff']) assert.ok(!buf.subarray(0, 64).includes(head), 'stored ' + name + ' must not start like a plain file');
  }
  step(3, 'stored photo (' + place.length + ' bytes), music (' + music.length + ' bytes), voice (' + voices.length + ' bytes) and final photo (' + endPic.length + ' bytes) are locked');

  // 4. The recipient, then offline from the Home Screen address
  const rctx = await browser.newContext({ viewport: { width: 390, height: 760 } });
  const r = await rctx.newPage(); watch(r, 'recipient');
  await r.goto(link);
  await r.waitForFunction(() => /Zain/.test(document.body.textContent), null, { timeout: 15000 });
  assert.ok(await r.isVisible('#lock'), 'with a photo, the card waits for the camera');
  assert.deepEqual(await r.$$eval('.p-top button, .p-top a', a => a.filter(b => b.offsetParent && getComputedStyle(b).visibility !== 'hidden').map(b => b.id)), ['sound-toggle'], 'the recipient sees Sound along the top and nothing else');
  assert.equal(await r.isVisible('#p-about'), false);
  await r.waitForTimeout(2500);
  assert.ok(seen.some(x => x.who === 'recipient' && /n=voices/.test(x.url)), 'the recipient\'s card fetches the voice');
  assert.ok(seen.some(x => x.who === 'recipient' && /n=end/.test(x.url)), 'the recipient\'s card fetches the final photo');
  const start = await r.evaluate(() => location.pathname + location.search);
  await rctx.setOffline(true);
  const off = await rctx.newPage(); watch(off, 'offline');
  await off.goto(BASE + start);
  await off.waitForFunction(() => /Zain/.test(document.body.textContent), null, { timeout: 15000 });
  assert.ok(await off.isVisible('#lock'), 'offline, the photo is still there to unlock it');
  await rctx.setOffline(false);
  // Reopening a kept card, even online (say, at the special place itself), must send nothing to the site.
  // Count only what really goes over the network: answers served from the phone's own copy don't count.
  const network = [];
  const again = await rctx.newPage(); watch(again, 'reopen');
  again.on('response', res => { if (res.url().startsWith(BASE) && !res.fromServiceWorker()) network.push(res.url()); });
  rctx.on('request', req => { if (req.serviceWorker() && req.url().startsWith(BASE)) network.push('(offline helper) ' + req.url()); });
  await again.goto(BASE + start);
  await again.waitForFunction(() => /Zain/.test(document.body.textContent), null, { timeout: 15000 });
  await again.waitForTimeout(2500);
  assert.deepEqual(network, [], 'a kept card asks the site for nothing when reopened');
  step(4, 'the recipient\'s card opens, opens again offline, and reopening it online sends nothing to the site');

  // 5. Changed links, and no key, are refused
  const i = link.indexOf('#') + 20;
  const bad = await (await browser.newContext()).newPage();
  await bad.goto(link.slice(0, i) + (link[i] === 'A' ? 'B' : 'A') + link.slice(i + 1));
  await bad.waitForFunction(() => /could not be opened/.test(document.body.textContent), null, { timeout: 10000 });
  const nokey = await (await browser.newContext()).newPage();
  await nokey.route('**/k/christmas*', async route => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()).replace(/window\.NL_PUB = [^;]*;/, 'window.NL_PUB = [];') });
  });
  await nokey.goto(link);
  await nokey.waitForFunction(() => /could not be opened/.test(document.body.textContent), null, { timeout: 10000 });
  step(5, 'a changed link is refused, and so is any link when there is no key to check it with');

  // 6. A hostile card
  const b64u = b => Buffer.from(b).toString('base64url');
  const X = n => '<img src=x onerror="window.__pwned=\'' + n + '\'">';
  const hid = b64u(webcrypto.getRandomValues(new Uint8Array(16))), hk = b64u(webcrypto.getRandomValues(new Uint8Array(32)));
  const evil = { v: 1, occ: 'christmas', theme: '__proto__', greet: X('greet') + '\u202e', to: '"><svg onload="window.__pwned=1">',
    from: "</script><script>window.__pwned='from'</script>", last: X('last'), comps: [X('comp'), 'x'.repeat(5000), 7, {}],
    place: { loc: null, clue: X('clue') }, when: { d: X('when'), t: '25:99', r: '__proto__' }, f: { id: hid, k: hk } };
  const ebody = b64u(JSON.stringify(evil)), efp = createHash('sha256').update(ebody).digest('hex');
  const signed = await (await fetch(BASE + '/api/link', { method: 'POST', body: JSON.stringify({ fp: efp, id: hid, pid: 'P'.repeat(22) }) })).json();
  const lockIt = async bytes => {
    const key = await webcrypto.subtle.importKey('raw', Buffer.from(hk, 'base64url'), 'AES-GCM', false, ['encrypt']);
    const iv = webcrypto.getRandomValues(new Uint8Array(12));
    return Buffer.concat([Buffer.from(iv), Buffer.from(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes))]);
  };
  const meta = Buffer.from(JSON.stringify({ t: 'text/html', n: X('music') })), len = Buffer.alloc(4); len.writeUInt32BE(meta.length);
  const poisoned = {
    place: Buffer.from(JSON.stringify({ kind: 'photo', imgs: ['data:image/jpeg;base64,AAAA"><script>window.__pwned=2</script>', 'javascript:window.__pwned=3'] })),
    audio: Buffer.concat([len, meta, readFileSync(FIX + 'song.mp3')])
  };
  for (const n of ['place', 'audio']) {
    const up = await fetch(BASE + '/api/file?id=' + hid + '&n=' + n + '&key=' + signed.key, { method: 'PUT', body: await lockIt(poisoned[n]) });
    assert.ok(up.ok, 'hostile ' + n + ' uploaded');
  }
  const hctx = await browser.newContext({ viewport: { width: 390, height: 760 }, acceptDownloads: true });
  const hp = await hctx.newPage(); let dialogs = 0; hp.on('dialog', d => { dialogs++; d.dismiss(); });
  await hp.goto(BASE + '/k/christmas#' + ebody + '.' + signed.sig);
  await hp.waitForFunction(() => /svg onload/.test(document.body.textContent), null, { timeout: 15000 });
  await hp.waitForTimeout(1500);
  assert.equal(await hp.evaluate(() => window.__pwned || null), null, 'nothing hidden in a card may run');
  assert.equal(await hp.isVisible('#lock'), false, 'poisoned pictures are dropped, so there is nothing to lock it with');
  // The save sheet is no longer on the recipient's screen; its file is still checked, by showing the top row for the test.
  await hp.evaluate(() => document.body.classList.remove('recv')); await hp.waitForSelector('#dl-btn', { state: 'visible', timeout: 15000 });
  await hp.click('#dl-btn'); await hp.waitForSelector('#sv-file');
  const dlWait = hp.waitForEvent('download'); await hp.click('#sv-file'); const dl = await dlWait;
  mkdirSync(ROOT + '.wrangler/e2e', { recursive: true });
  const filePath = ROOT + '.wrangler/e2e/hostile.html'; await dl.saveAs(filePath);
  assert.ok(/http-equiv="Content-Security-Policy" content="default-src 'none'/.test(readFileSync(filePath, 'utf8')), 'the file is locked off the network');
  let received = 0; const trap = createServer((q, r) => { received++; r.end(); }).listen(8798);
  const fp2 = await (await browser.newContext()).newPage(); fp2.on('dialog', d => { dialogs++; d.dismiss(); });
  await fp2.goto('file://' + filePath); await fp2.waitForTimeout(2500);
  await fp2.evaluate(async () => {
    const u = 'http://127.0.0.1:8798/';
    try { await fetch(u); } catch (e) {}
    await new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = u; });
    try { navigator.sendBeacon(u, 'x'); } catch (e) {}
    const s = document.createElement('script'); s.src = u; document.head.appendChild(s);
    await new Promise(r => setTimeout(r, 1000));
  });
  trap.close();
  assert.equal(await fp2.evaluate(() => window.__pwned || null), null, 'nothing runs in the downloaded file either');
  assert.equal(received, 0, 'the downloaded file cannot send anything off the device');
  assert.equal(dialogs, 0);
  step(6, 'a hostile signed card ran nothing, and its downloaded file could not reach the network');

  // 7. A card that opens at a time
  const tm = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage(); watch(tm, 'timed');
  await tm.goto(BASE + '/'); await tm.evaluate(() => localStorage.clear()); await tm.reload();
  await tm.click('[data-type="card"]'); await tm.click('#w-next'); await tm.click('[data-occ="christmas"]'); await tm.click('#w-next'); await tm.fill('#w-input', 'Zain');
  for (let k = 0; k < 4; k++) await tm.click('#w-next'); await tm.fill('#w-input', 'Sam'); await tm.click('#w-next'); await tm.click('[data-more="place"]');
  await tm.click('[data-op="when"]'); await tm.click('#t-pick'); await tm.fill('#t-date', '2030-12-25'); await tm.fill('#t-time', '07:00');
  assert.match(await tm.textContent('#w-summary'), /25 December|December 25/, 'the summary says when');
  await tm.click('#w-next'); if (!(await tm.isVisible('#pay-row'))) { if (await tm.isVisible('#buy-now')) await tm.click('#buy-now'); await tm.fill('#lt-in', 'For you'); await tm.click('#buy-next'); } await tm.click('#pay-plan'); await tm.waitForSelector('#w-linkcard', { timeout: 20000 });
  const timed = await tm.getAttribute('#w-linkcard', 'data-long');
  const seal = p => p.evaluate(() => ({ ready: document.getElementById('seal').classList.contains('ready'), gone: document.getElementById('cover').classList.contains('gone') }));
  const at = async (tz, iso) => {
    const c = await browser.newContext({ viewport: { width: 390, height: 800 }, timezoneId: tz }); const pg = await c.newPage(); watch(pg, 'timed ' + tz);
    await pg.clock.install({ time: new Date(iso) }); await pg.goto(timed); await pg.clock.runFor(3000); return pg;
  };
  const eve = await at('Europe/London', '2030-12-24T22:00:00Z');
  assert.deepEqual(await seal(eve), { ready: false, gone: false }, 'closed before the time, and it does not open by itself');
  await eve.click('#seal'); await eve.clock.runFor(1000);
  assert.equal((await seal(eve)).gone, false, 'tapping the star early does nothing');
  await eve.clock.fastForward('09:00:05'); await eve.clock.runFor(1500);
  assert.deepEqual(await seal(eve), { ready: true, gone: false }, 'at 07:00 the star sparkles and waits for a tap');
  await eve.click('#seal'); await eve.clock.runFor(2500);
  assert.equal((await seal(eve)).gone, true, 'tapping the star opens it');
  const ny = await at('America/New_York', '2030-12-25T07:30:00Z');
  assert.equal((await seal(ny)).ready, false, 'in New York it waits for 07:00 New York time');
  step(7, 'a timed card stays closed until 07:00 on the recipient\'s own clock, then the star sparkles and opens on a tap');

  // 8. Owner mode
  const ownerTry = code => fetch(BASE + '/api/owner', { method: 'POST', body: JSON.stringify({ code }) }).then(r => r.status);
  assert.equal(await ownerTry('wrong'), 403);
  assert.equal(await ownerTry('e2e-owner-code-0123456789abcdefghij'), 200);
  const oid = b64u(webcrypto.getRandomValues(new Uint8Array(16)));
  const free = await fetch(BASE + '/api/link', { method: 'POST', body: JSON.stringify({ fp: 'b'.repeat(64), id: oid, owner: 'e2e-owner-code-0123456789abcdefghij' }) });
  const freeBad = await fetch(BASE + '/api/link', { method: 'POST', body: JSON.stringify({ fp: 'b'.repeat(64), id: oid, owner: 'nope' }) });
  assert.equal(free.status, 200); assert.equal(freeBad.status, 403);
  step(8, 'owner mode: the right code makes a link without payment, a wrong one is refused');

  // 9. Affiliates
  const post = (path, body) => fetch(BASE + '/api/' + path, { method: 'POST', body: JSON.stringify(body) }).then(async r => ({ status: r.status, ...(await r.json()) }));
  const joined = await post('aff/join', { name: 'Priya', email: 'priya@example.com', password: 'a-long-test-password', agree: true });
  assert.ok(/^[a-z0-9]{6}$/.test(joined.code) && joined.key.length === 32);
  assert.equal((await post('aff/join', { name: 'Again', email: 'priya@example.com', password: 'a-long-test-password', agree: true })).status, 409);
  assert.equal((await post('aff/login', { email: 'priya@example.com', password: 'wrong-password-123' })).status, 403);
  const session = await post('aff/login', { email: 'priya@example.com', password: 'a-long-test-password' });
  assert.equal(session.status, 200);
  assert.equal((await post('aff/bank', { key: session.key, holder: 'Priya Shah', sort: '12-34-5', account: '12345678' })).status, 400);
  assert.equal((await post('aff/bank', { key: session.key, holder: 'Priya Shah', sort: '12-34-56', account: '12345678' })).status, 200);
  const buyer = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage(); watch(buyer, 'affiliate buyer');
  await buyer.addInitScript(() => { try { localStorage.setItem('nice-list-ads-consent', 'no'); } catch (e) {} });
  await buyer.goto(BASE + '/?r=' + joined.code);
  await buyer.click('[data-type="card"]'); await buyer.click('#w-next'); await buyer.click('[data-occ="christmas"]'); await buyer.click('#w-next'); await buyer.fill('#w-input', 'Zain');
  // Seven kind words, paid for.
  await buyer.click('#w-next'); await buyer.click('#w-next'); await buyer.waitForSelector('#c-plus'); await buyer.click('#c-plus');
  for (let k = 0; k < 2; k++) await buyer.click('#w-next'); await buyer.fill('#w-input', 'Sam'); await buyer.click('#w-next'); if (!(await buyer.isVisible('#pay-row'))) { if (await buyer.isVisible('#buy-now')) await buyer.click('#buy-now'); await buyer.fill('#lt-in', 'For you'); await buyer.click('#buy-next'); } await buyer.click('#pay-plan');
  await buyer.waitForSelector('#w-linkcard', { timeout: 20000 });
  const boughtLink = await buyer.getAttribute('#w-linkcard', 'data-long');
  assert.ok(!boughtLink.includes(joined.code) && !Buffer.from(boughtLink.split('#')[1].split('.')[0], 'base64url').toString().includes(joined.code), 'the card knows nothing of the affiliate');
  const me = await post('aff/me', { key: joined.key });
  assert.equal(me.sales, 1); assert.equal(me.earned, 400); assert.equal(me.owed, 400); assert.equal(me.visits30, 1);
  assert.ok(me.bankReady && me.bank.account.endsWith('5678') && !JSON.stringify(me).includes('12345678'), 'bank details shown only in part');
  assert.equal((await post('aff/me', { key: session.key })).owed, 400, 'a log-in sees the same live dashboard');
  const ov = await post('owner/overview', { code: 'e2e-owner-code-0123456789abcdefghij' });
  assert.equal(ov.affiliates.find(x => x.code === joined.code).owed, 400);
  assert.equal(ov.affiliates.find(x => x.code === joined.code).hasBank, true);
  const rep = await fetch(BASE + '/api/owner/report', { method: 'POST', body: JSON.stringify({ code: 'e2e-owner-code-0123456789abcdefghij' }) });
  const csv = await rep.text();
  assert.ok(rep.status === 200 && /attachment/.test(rep.headers.get('content-disposition')), 'the report downloads');
  assert.ok(csv.includes('Priya Shah') && csv.includes('12-34-56') && csv.includes('12345678') && csv.includes('4.00'), 'the report has who to pay, where and how much');
  assert.equal((await fetch(BASE + '/api/owner/report', { method: 'POST', body: JSON.stringify({ code: 'nope' }) })).status, 403);
  assert.equal((await post('owner/overview', { code: 'nope' })).status, 403);
  // What people buy: counts only, refused without the code, and nothing in it that could name anyone.
  const sales = await post('owner/stats', { code: 'e2e-owner-code-0123456789abcdefghij', period: 'all' });
  assert.ok(sales.total.n >= 1 && sales.occasions.length >= 1 && sales.kinds.length >= 1, 'the card bought earlier is counted');
  assert.ok(!/Zain|fingerprint|@/.test(JSON.stringify(sales)), 'the sales report holds no personal detail');
  assert.equal((await post('owner/stats', { code: 'nope' })).status, 403);
  const stDay = await post('owner/stats', { code: 'e2e-owner-code-0123456789abcdefghij', period: 'day', seg: 'b' });
  assert.equal(stDay.total.n, 0, 'a filter that matches nothing counts nothing');
  await post('owner/paid', { code: 'e2e-owner-code-0123456789abcdefghij', aff: joined.code, amount: 400 });
  assert.equal((await post('aff/me', { key: joined.key })).owed, 0);
  assert.ok(!(await (await fetch(BASE + '/api/owner/report', { method: 'POST', body: JSON.stringify({ code: 'e2e-owner-code-0123456789abcdefghij' }) })).text()).includes('Priya'), 'once paid, off the report');
  const opened = await post('owner/open', { code: 'e2e-owner-code-0123456789abcdefghij', aff: joined.code });
  assert.equal((await post('aff/me', { key: opened.key })).code, joined.code, 'the owner can open the affiliate\'s dashboard');
  assert.equal((await post('owner/open', { code: 'nope', aff: joined.code })).status, 403);
  const view = await (await browser.newContext({ viewport: { width: 390, height: 900 } })).newPage(); watch(view, 'owner view');
  await view.goto(BASE + '/#view=' + opened.key);
  await view.waitForSelector('#aff-bank', { timeout: 15000 });
  assert.ok(/viewing this as the owner/.test(await view.textContent('#ab-aff')) && !(await view.evaluate(() => localStorage.getItem('nl-aff'))), 'owner view shows their dashboard and saves nothing');
  assert.equal((await post('aff/password', { key: opened.key, password: 'new-password-12' })).status, 200);
  assert.equal((await post('aff/login', { email: 'priya@example.com', password: 'new-password-12' })).status, 200, 'a new password works');
  // A link the owner made stops working after a week (made to look old here).
  const old = await post('owner/open', { code: 'e2e-owner-code-0123456789abcdefghij', aff: joined.code });
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'always-yours', '--local', '--persist-to', '.wrangler/e2e', '--command', "UPDATE sessions SET created = 0 WHERE kind = 'owner'"], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, CI: '1' } });
  const expired = await post('aff/me', { key: old.key });
  assert.ok(expired.status === 403 && /expired/.test(expired.error), 'an old owner-made link has expired');
  await post('aff/logout', { key: session.key });
  assert.equal((await post('aff/me', { key: session.key })).status, 403);
  assert.equal((await post('aff/me', { key: 'x'.repeat(32) })).status, 403);
  step(9, 'affiliates: log in, add bank details, owner opens their dashboard, new password signs other devices out, old links expire; a £7.99 plan shows £4.00 owed live and on the payments report, is paid off, and never reaches the card');

  // 10. The trailer studio: owner only, and it plays a full take.
  assert.equal((await fetch(BASE + '/studio/', { redirect: 'manual' })).status, 401);
  assert.equal((await fetch(BASE + '/studio/card.html', { headers: { Authorization: 'Basic ' + Buffer.from('me:wrong').toString('base64') } })).status, 401);
  const sctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, httpCredentials: { username: 'owner', password: 'e2e-owner-code-0123456789abcdefghij' } });
  const st = await sctx.newPage(); watch(st, 'studio');
  await st.goto(BASE + '/studio/'); await st.waitForTimeout(1500);
  await st.click('#sc-play');
  await st.waitForFunction(() => /Play again/.test(document.getElementById('sc-note').textContent), null, { timeout: 45000 });
  assert.equal(await st.evaluate(() => document.querySelector('#end-cap .uni')), null);
  assert.equal(await st.evaluate(() => document.querySelector('#end-cap .sign').textContent), 'Always yours,');
  assert.equal(await st.evaluate(() => document.querySelectorAll('#outro li').length), 4);
  step(10, 'showcase: refused without the owner code; with it, three stars open by themselves, then "Always yours," with the name and the closing lines');

  // 11. An invitation: made, paid for in test mode, and opened by a guest from its link.
  const host = await (await browser.newContext({ viewport: { width: 390, height: 760 } })).newPage(); watch(host, 'host');
  await host.goto(BASE + '/'); await host.evaluate(() => localStorage.clear()); await host.reload();
  await host.click('[data-type="invite"]'); 
  assert.match(await host.textContent('#w-body h1'), /Always Yours,/, 'choosing Keepsake or Invitation does not move on by itself'); assert.equal(await host.getAttribute('[data-type="invite"]', 'aria-pressed'), 'true');
  await host.click('#w-next'); await host.click('[data-kind="wedding"]'); await host.click('#w-next');
  await host.fill('#w-input', 'Amira & Yusuf\'s Wedding'); await host.click('#w-next');
  await host.fill('#iv-date', '2027-06-12'); await host.fill('#iv-time', '14:00'); await host.fill('#iv-venue', 'Kew Gardens, London');
  await host.fill('#iv-map', 'https://www.google.com/maps/place/Kew/@51.4787198,-0.2955827,17z');
  assert.equal(await host.$('[data-gift]'), null, 'the gift is not among the event\'s details'); await host.click('#w-next');
  await host.click('#w-next'); await host.click('#w-next');
  await host.click('.mu-tune[data-tune="d"]'); await host.click('#w-next');
  // Replies: a day to reply by (none unless chosen: an open invitation) and up to three questions, all optional.
  assert.match(await host.textContent('#w-body h1'), /Reply/); assert.equal(await host.$('[data-food]'), null, 'there is no separate food choice');
  // Questions: add one (Yes / No to start), pick a suggestion with its own responses, edit a response, add and remove.
  await host.click('#iv-qadd'); assert.deepEqual(await host.$$eval('[data-qo="0"]', l => l.map(i => i.value)), ['Yes', 'No']); await host.fill('[data-qq="0"]', 'Will you bring a plus one?');
  await host.selectOption('#iv-qsug', { label: 'Meal choice?' }); assert.deepEqual(await host.$$eval('[data-qo="1"]', l => l.map(i => i.value)), ['Meat', 'Fish', 'Veggie', 'Vegan']);
  await host.fill('[data-qo="1"][data-k="2"]', 'Veg'); await host.click('[data-qoadd="1"]'); assert.equal(await host.getAttribute('[data-qo="1"][data-k="4"]', 'maxlength'), '10', 'a response is up to 10 characters');
  await host.fill('[data-qo="1"][data-k="4"]', 'Halal'); await host.click('[data-qomin="1"]'); assert.equal(await host.$$eval('[data-qo="1"]', l => l.length), 4, 'a response can be taken away again');
  await host.click('#iv-qadd'); assert.equal(await host.$$eval('[data-qq]', l => l.length), 3); await host.click('[data-qdel="2"]'); assert.equal(await host.$$eval('[data-qq]', l => l.length), 2, 'and so can a question');
  assert.equal(await host.getAttribute('[data-by="n"]', 'aria-pressed'), 'true'); assert.equal(await host.$('#iv-by'), null, 'no day to reply by unless one is chosen');
  await host.click('[data-by="c"]'); await host.fill('#iv-by', '2027-05-01'); await host.fill('[data-qq="0"]', 'Will you bring a plus one?'); await host.click('#w-next');
  // Reminders to reply come after it: daily unless the host says otherwise.
  assert.match(await host.textContent('#w-body h1'), /Remind guests to reply/); assert.equal(await host.getAttribute('[data-chase="24"]', 'aria-pressed'), 'true');
  await host.click('[data-chase="1"]'); await host.click('#w-next');
  // Who is inviting comes last; the gift and the photo are extras on the last page.
  await host.fill('#w-input', 'The Khan family'); await host.click('#w-next'); await host.click('[data-more="gift"]');
  assert.match(await host.textContent('#w-body h1'), /Choose to add a gift/);
  // A gift: the host's own payment link and details. A link that is not plain https is dropped.
  assert.equal(await host.getAttribute('[data-gift="n"]', 'aria-pressed'), 'true', 'no gift is asked for unless the host chooses');
  await host.click('[data-gift="Honeymoon fund"]'); assert.equal(await host.$('[data-gs]'), null, 'nothing is asked for until a link or details are added');
  await host.click('#gs-add-l'); await host.fill('[data-gs="0"]', 'javascript:alert(1)');
  await host.click('#gs-add-d'); await host.fill('[data-gs="1"]', 'A & Y Khan, 12-34-56, 12345678'); await host.fill('[data-gsi="1"]', 'Use your name as the reference.');
  await host.click('#gs-add-l'); await host.click('[data-gsx="2"]'); assert.equal(await host.$$eval('[data-gs]', l => l.length), 2, 'any of them can be taken away');
  assert.equal(await host.evaluate(() => window.__pwn), undefined);
  await host.fill('[data-gs="0"]', 'https://paypal.me/amirayusuf'); await host.click('#w-next');
  // An invitation can carry a small photo under the name.
  await host.click('[data-more="endpic"]'); await host.setInputFiles('#ep-file', FIX + 'place.jpg'); await host.waitForSelector('#ep-img'); await host.click('#w-next'); if (!(await host.isVisible('#pay-row'))) { if (await host.isVisible('#buy-now')) await host.click('#buy-now'); await host.fill('#lt-in', 'You are invited'); await host.click('#buy-next'); } await host.click('#pay-plan');
  await host.waitForSelector('#w-linkcard', { timeout: 20000 });
  const invLink = await host.getAttribute('#w-linkcard', 'data-long');
  const invShort = await host.getAttribute('#w-linkcard', 'href'); assert.match(invShort, /\/you-are-invited\/[A-Za-z0-9]{8}#/, 'an invitation\'s short link is named for what it is');
  assert.ok(/\/k\/invite\?t=[a-z]+#/.test(invLink), 'an invitation has its own kind of link, which names its shade');
  const pv = await (await fetch(BASE + '/k/mothers?t=wine')).text();
  assert.ok(pv.includes('/star-wine.png"'), 'the link preview is the card\'s shade with a star');
  assert.ok((await (await fetch(BASE + '/k/fathers?t=%22%3E')).text()).includes('/star-black.png"'), 'an unknown shade falls back to black');
  assert.equal((await fetch(BASE + '/star-wine.png')).headers.get('content-type'), 'image/png');
  const gctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await gctx.addInitScript(() => { window.NL_STUDIO = 1; });
  const guest = await gctx.newPage(); watch(guest, 'guest');
  await guest.goto(invLink); await guest.waitForSelector('#seal.ready', { timeout: 20000 });
  assert.match(await guest.textContent('#cover'), /An invitation\s*for you/);
  await guest.click('#seal'); await guest.waitForTimeout(3000);
  const gtext = await guest.evaluate(() => document.getElementById('message').innerText);
  for (const want of ['You are invited to', 'Amira & Yusuf\'s Wedding', 'Kew Gardens, London', 'Always yours,', 'THE KHAN FAMILY']) assert.ok(gtext.includes(want), 'the invitation shows: ' + want);
  assert.equal(await guest.evaluate(() => window.__studio.song()), 'duff');
  await guest.waitForSelector('.inv-pic img', { timeout: 15000 });
  assert.ok(await guest.evaluate(() => { const t = document.querySelector('.inv-title').getBoundingClientRect(), p = document.querySelector('.inv-pic').getBoundingClientRect(); return p.top >= t.bottom - 1 && Math.abs((p.left + p.right) / 2 - innerWidth / 2) < 2 && p.width <= 140; }), 'the photo is small, centred, under the name');
  const spots = await guest.evaluate(() => window.__studio.lights().map(l => [Math.round(l.x), Math.round(l.y)]));
  assert.equal(spots.length, 3);
  // Check-ins on a shared list: locked text only. Writing and reading need the genuine link (or the sender's key).
  {
    const raw = decodeURIComponent(invLink.split('#')[1]).split('~')[0], dot = raw.lastIndexOf('.'), body = raw.slice(0, dot), sig = raw.slice(dot + 1);
    const fp = createHash('sha256').update(body).digest('hex'), post = (p, b) => fetch(BASE + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
    const data = Buffer.from('locked check-in '.repeat(4)).toString('base64url');
    assert.equal((await post('steps', { fp, sig, gid: '0123456789abcdef', data })).status, 200, 'a check-in with the real link is kept');
    assert.equal((await post('steps', { fp, sig: 'A' + sig.slice(1, -2) + 'AA', gid: '0123456789abcdef', data })).status, 403, 'a forged link cannot check in');
    const lj = await (await post('steps/list', { fp, sig })).json(); assert.equal(lj.people.length, 1); assert.equal(lj.people[0].data, data);
    assert.equal((await post('steps/list', { fp })).status, 403, 'no link, no list'); assert.equal((await post('steps/count', { fp, key: 'nope' })).status, 403);
  }
  await guest.mouse.click(spots[0][0], spots[0][1]); await guest.waitForTimeout(1000);
  assert.equal(await guest.textContent('#inv-note'), 'Your presence is the only gift we need.');
  // A wedding's stars are roses now: the touched one goes to hang on the arch of roses; every other stays exactly where it is.
  assert.deepEqual((await guest.evaluate(() => window.__studio.lights().map(l => [Math.round(l.x), Math.round(l.y)]))).slice(1), spots.slice(1), 'the other stars stay exactly where they are');
  await guest.click('#inv-map');
  assert.ok((await guest.getAttribute('.inv-opt', 'href')).includes('query=51.47872,-0.29558'));
  await guest.click('#inv-x'); await guest.click('#inv-cal');
  assert.ok((await guest.$$eval('.inv-opt', x => x.map(a => a.getAttribute('href')).join(' '))).includes('dates=20270612T140000/20270612T170000'));
  // A guest who is not ready to reply asks to be reminded: the phone is asked for permission, the server is given
  // only the phone's push address, and what the reminder says stays on the phone. (The push service is stood in for.)
  const lctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await lctx.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { get: () => window.__perm || 'default' });
    Notification.requestPermission = () => { window.__perm = 'granted'; return Promise.resolve('granted'); };
    PushManager.prototype.subscribe = function (o) { window.__subKey = o.applicationServerKey.length; return Promise.resolve({ endpoint: 'https://fcm.googleapis.com/fcm/send/e2e-guest' }); };
  });
  const later = await lctx.newPage(); watch(later, 'later'); const pushed = [];
  later.on('request', r => { if (/\/api\/push\//.test(r.url()) && r.method() === 'POST') pushed.push([r.url().split('/api/')[1], r.postDataJSON()]); });
  const saraLink = invLink + '~g' + Buffer.from('Aunt Sara').toString('base64url');
  await later.goto(saraLink); await later.waitForSelector('#seal.ready', { timeout: 20000 }); await later.click('#seal'); await later.waitForTimeout(2500);
  await later.click('#inv-rsvp'); assert.equal(await later.textContent('#rsvp-later'), 'Remind me later'); assert.equal(await later.$('#rsvp-name'), null);
  await later.click('#rsvp-later'); await later.waitForFunction(() => Object.keys(localStorage).some(k => /^nl-chase-/.test(k)), null, { timeout: 15000 });
  assert.equal(await later.evaluate(() => window.__subKey), 65, 'the phone subscribes with our public key');
  assert.equal(pushed.length, 1); assert.equal(pushed[0][0], 'push/sub'); assert.equal(pushed[0][1].every, 1, 'at the pace the host chose');
  assert.deepEqual(Object.keys(pushed[0][1]).sort(), ['endpoint', 'every', 'fp', 'gid', 'sig', 'until'], 'the server is told nothing else');
  assert.equal(new Date(pushed[0][1].until).getFullYear(), 2027, 'and only until the event');
  const kept = await later.evaluate(async () => { const c = await caches.open('nl-chase'), ks = await c.keys(); return ks.length === 1 ? (await c.match(ks[0])).json() : null; });
  assert.ok(kept && kept.title === 'Amira & Yusuf\'s Wedding' && kept.body === 'Will you be there?' && kept.url.split('#')[1] === saraLink.split('#')[1] && new URL(kept.url).origin === BASE, 'what the reminder says and opens is kept on the phone: ' + JSON.stringify([kept.title, kept.body, kept.url.slice(-60), saraLink.slice(-60), kept.url.split('#')[1] === saraLink.split('#')[1]]) + ' // says and opens is kept on the phone');
  await later.click('#inv-rsvp'); assert.equal(await later.textContent('#rsvp-later'), 'Stop reminding me'); await later.click('#rsvp-y'); await later.waitForSelector('#rsvp-qsend'); await later.evaluate(() => { document.querySelectorAll('.qa-one').forEach(r => { if (!r.getAttribute('data-v')) r.lastElementChild.click(); }); }); await later.click('#rsvp-qsend');
  await later.waitForFunction(() => !Object.keys(localStorage).some(k => /^nl-chase-/.test(k)), null, { timeout: 15000 });
  await later.waitForFunction(async () => !(await (await caches.open('nl-chase')).keys()).length, null, { timeout: 8000 });
  const after = await (await fetch(BASE + '/api/push/sub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pushed[0][1]) })).json();
  assert.deepEqual(after, { ok: true, replied: true }, 'a reply ends the reminders, on the phone and on the server');
  await lctx.close();
  // ---- The free tier: six kind words and a tune, with no payment; whatever a free link claims, only that much shows.
  // Opens one star, wherever the stars happen to be: taps across the sky until the counter appears.
  const tapAny = async pg => { await pg.waitForTimeout(4600); for (let pass = 0; pass < 30; pass++) { for (let y = 130; y < 760; y += 42) for (const x of [46, 344, 30, 72, 114, 156, 198, 240, 282, 324, 366]) { await pg.mouse.click(x, y); }
    await pg.waitForTimeout(300); if (/\/ \d+/.test(await pg.textContent('#count'))) return; } throw new Error('no star could be opened'); };
  const fctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); const fr = await fctx.newPage(); watch(fr, 'free'); const sent = [];
  fr.on('request', r => { if (/\/api\/(link|checkout|file)/.test(r.url()) && r.method() !== 'GET') sent.push([r.url().split('/api/')[1].split('?')[0], r.method() === 'POST' ? r.postDataJSON() : null]); });
  await fr.goto(BASE + '/'); await fr.waitForSelector('[data-type="card"]');
  await fr.click('[data-type="card"]'); await fr.click('#w-next'); await fr.click('[data-occ="thanks"]'); await fr.click('#w-next'); await fr.fill('#w-input', 'Noor');
  for (let k = 0; k < 9 && !(await fr.$('#w-pay-note')); k++) { await fr.click('#w-next'); await fr.waitForTimeout(150); if (/Always yours,/.test(await fr.textContent('#w-body h1'))) await fr.fill('#w-input', 'Sam'); }
  assert.equal(await fr.$('#free-go'), null, 'there is no free option'); assert.match(await fr.textContent('#pay-once'), /£2\.99 one-off/); assert.match(await fr.textContent('#pay-plan'), /£29\.99 a quarter/); assert.equal(await fr.$eval('#w-next', e => getComputedStyle(e).visibility), 'hidden', 'the two price buttons replace Next');
  // The maker's own test link is a free link of its own, and opens as one.
  await fr.evaluate(() => { window.__shared = null; navigator.share = u => { window.__shared = u; return Promise.resolve(); }; }); await fr.click('#test-go'); await fr.waitForFunction(() => window.__shared, null, { timeout: 15000 });
  const freeLink = await fr.evaluate(() => window.__shared.url);
  assert.deepEqual(sent.map(s => s[0]), ['link'], 'no checkout and no uploads for a free keepsake'); assert.equal(sent[0][1].free, true); assert.deepEqual(Object.keys(sent[0][1]).filter(k => sent[0][1][k] !== undefined && sent[0][1][k] !== null).sort(), ['fp', 'free', 'id', 'occ'], 'only a fingerprint and the kind of occasion are sent');
  const fo = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); watch(fo, 'free-open');
  await fo.goto(freeLink); await fo.waitForSelector('#seal.ready', { timeout: 20000 }); assert.match(await fo.textContent('#cover'), /Noor/);
  await fo.click('#seal'); await tapAny(fo); assert.match(await fo.textContent('#count'), /\/ 6$/);
  // The invitation to make one belongs to the ending, so every star is opened first.
  for (let pass = 0; pass < 90 && !/^6 \/ 6/.test(await fo.textContent('#count')); pass++) { for (let y = 130; y < 760; y += 42) for (const x of [46, 344, 30, 72, 114, 156, 198, 240, 282, 324, 366]) { await fo.mouse.click(x, y); } await fo.waitForTimeout(1300); }
  // A framed style waits for its frame to be complete, so the recipient keeps tapping.
  for (let pass = 0; pass < 120 && !(await fo.isVisible('#p-make')); pass++) { await fo.mouse.click(195, 700); await fo.waitForTimeout(250); }
  await fo.waitForSelector('#p-make', { state: 'visible', timeout: 30000 });
  assert.ok(await fo.isVisible('#p-make'), 'a keepsake ends by inviting the recipient to make one'); assert.equal(await fo.getAttribute('#p-make', 'href'), '/');
  // A free signature on a fuller card: thirty words, a time lock and a gift are claimed; six words and nothing else are shown.
  const big = { v: 1, occ: 'thanks', greet: 'Thank you', to: 'Noor', from: 'Sam', theme: 'black', last: '', nl: 1, comps: Array.from({ length: 30 }, (_, i) => 'Line ' + (i + 1) + '.'), when: { d: '2099-01-01', t: '09:00' }, gf: { l: 'A gift', u: 'https://example.com/pay' }, f: { id: 'A'.repeat(22), k: 'B'.repeat(43) } };
  const bigBody = Buffer.from(JSON.stringify(big)).toString('base64url'), bigFp = createHash('sha256').update(bigBody).digest('hex');
  const bigSig = (await (await fetch(BASE + '/api/link', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fp: bigFp, id: 'A'.repeat(22), free: true }) })).json());
  assert.ok(bigSig.sig && bigSig.free && !bigSig.key && !bigSig.rk, 'a free signature carries no key for files or replies');
  const fb = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); watch(fb, 'free-big'); const fetched = [];
  fb.on('request', r => { if (/\/api\/file/.test(r.url())) fetched.push(r.url()); });
  await fb.goto(BASE + '/k/thanks?t=black#' + bigBody + '.' + bigSig.sig); await fb.waitForSelector('#seal.ready', { timeout: 20000 }); await fb.click('#seal');
  await tapAny(fb);
  assert.match(await fb.textContent('#count'), /\/ 6$/, 'six words, whatever the link claims'); assert.equal(fetched.length, 0, 'and no files are asked for');
  // The free signature is not a paid one: it cannot collect replies, and a paid card with a free signature swapped in still opens only as free.
  const asInv = await fetch(BASE + '/api/rsvp/list', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fp: bigFp, sig: bigSig.sig, rk: 'x' }) });
  assert.ok(asInv.status >= 400, 'a free signature is refused for invitations');
  await fctx.close();
  step(11, 'invitation: made and paid for, the guest sees the event, opens the place in a map, adds it to a calendar, and the stars hold the reminders in fixed spots');

  // 12. Replies: a guest with their own link says yes, another with the shared link says no, and only the host sees the list.

  const sara = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); watch(sara, 'named guest');
  await sara.goto(invLink + '~g' + Buffer.from('Aunt Sara').toString('base64url')); await sara.waitForSelector('#seal.ready', { timeout: 20000 }); await sara.click('#seal'); await sara.waitForTimeout(2500);
  await sara.click('#inv-rsvp');
  assert.match(await sara.textContent('.inv-card h2'), /Aunt Sara, will you be there\?/);
  assert.equal(await sara.$('#rsvp-name'), null, 'a guest with their own link is not asked for a name');
  await sara.click('#rsvp-y');
  // Saying yes brings the host's question before the reply is sent.
  await sara.waitForSelector('#rsvp-q0'); assert.equal(await sara.textContent('#rsvp-ql0'), 'Will you bring a plus one?'); assert.equal(await sara.textContent('#rsvp-ql1'), 'Meal choice?'); assert.equal(await sara.$('#rsvp-q2'), null, 'only the questions the host wrote are asked');
  // Nothing is sent until every question is answered, and each takes one response only.
  await sara.click('#rsvp-qsend'); assert.match(await sara.textContent('#rsvp-note'), /answer each question/);
  await sara.click('#rsvp-q0 [data-v="Yes"]'); await sara.click('#rsvp-qsend'); assert.match(await sara.textContent('#rsvp-note'), /answer each question/);
  assert.deepEqual(await sara.$$eval('#rsvp-q1 button', l => l.map(b => b.textContent)), ['Meat', 'Fish', 'Veg', 'Vegan'], 'the host\'s own responses, as edited');
  await sara.click('#rsvp-q1 [data-v="Veg"]'); await sara.click('#rsvp-q1 [data-v="Fish"]'); assert.deepEqual(await sara.$$eval('#rsvp-q1 .on', l => l.map(b => b.textContent)), ['Fish'], 'choosing another moves the choice');
  await sara.click('#rsvp-qsend'); await sara.waitForFunction(() => /You are coming/.test(document.getElementById('inv-rsvp').textContent), null, { timeout: 15000 });
  // Having replied, she is shown the gift: the host's page to open, the details to copy, and a way to say it is sent.
  await sara.waitForSelector('#gift-sent', { timeout: 8000 });
  assert.match(await sara.textContent('.inv-card h2'), /Honeymoon fund/);
  assert.equal(await sara.getAttribute('.inv-card a.inv-opt', 'href'), 'https://paypal.me/amirayusuf', 'the gift opens the host\'s own payment page');
  assert.equal(await sara.getAttribute('.inv-card a.inv-opt', 'target'), '_blank');
  assert.match(await sara.textContent('.inv-card'), /paypal\.me/);
  // The gift's card sits in the middle of the screen; the details are on its other side, with how to use them.
  assert.ok(await sara.evaluate(() => { const c = document.querySelector('.inv-card').getBoundingClientRect(); return Math.abs((c.top + c.bottom) / 2 - innerHeight / 2) < 40; }), 'the gift card is in the middle');
  await sara.click('.gift-turn'); await sara.waitForSelector('.gift-code'); assert.match(await sara.textContent('.gift-code'), /12-34-56/); assert.match(await sara.textContent('.gift-how'), /reference/);
  await sara.click('#gift-front'); await sara.waitForSelector('#gift-sent');
  await sara.click('#gift-sent'); await sara.waitForFunction(() => Object.keys(localStorage).some(k => /"g":1/.test(localStorage.getItem(k))), null, { timeout: 15000 });
  await guest.click('#inv-x'); await guest.click('#inv-rsvp'); await guest.click('#rsvp-n');
  assert.match(await guest.textContent('#rsvp-note'), /add your name/);
  await guest.fill('#rsvp-name', 'Bilal'); await guest.click('#rsvp-n');
  await guest.waitForFunction(() => /You cannot come/.test(document.getElementById('inv-rsvp').textContent), null, { timeout: 15000 });
  await guest.waitForSelector('#gift-sent', { timeout: 8000 }); await guest.click('#inv-x'); // one who cannot come is offered the gift too, and may simply close it
  await guest.click('#inv-rsvp'); assert.ok(await guest.$('#rsvp-gift'), 'the gift stays within reach from the reply'); await guest.click('#rsvp-y'); await guest.waitForSelector('#rsvp-qsend'); await guest.evaluate(() => { document.querySelectorAll('.qa-one').forEach(r => { if (!r.getAttribute('data-v')) r.lastElementChild.click(); }); }); await guest.click('#rsvp-qsend'); // a change of mind replaces the reply, it does not add one
  await guest.waitForFunction(() => /You are coming/.test(document.getElementById('inv-rsvp').textContent), null, { timeout: 15000 });
  await host.fill('#gl-name', 'Aunt Sara'); await host.click('#gl-add'); await host.waitForSelector('[data-gcopy="0"]');
  await host.click('[data-gsend="0"]');
  const gs = await host.$$eval('.gl .w-send a', l => l.map(i => decodeURIComponent(i.getAttribute('href'))));
  assert.ok(gs.length === 5 && gs.every(h => h.includes(invShort + '~g')), 'a guest\'s own link can be sent by email, Telegram, text, WhatsApp or X');
  await host.click('[data-gsend="0"]'); assert.equal(await host.$$eval('.gl .w-send', l => l.length), 0, 'and the choices fold away again');
  await host.fill('#gl-name', 'Uncle Omar'); await host.press('#gl-name', 'Enter'); await host.waitForSelector('[data-gcopy="1"]');
  await host.click('#gl-replies'); await host.waitForFunction(() => /2 coming/.test(document.getElementById('gl-note').textContent), null, { timeout: 15000 });
  const rowsText = await host.$$eval('.gl-row', x => x.map(r => r.querySelector('.gl-n').textContent + ': ' + r.querySelector('.gl-s').textContent));
  assert.deepEqual(rowsText, ['Aunt Sara: Coming', 'Uncle Omar: No reply yet', 'Bilal: Coming']);
  const sh = await host.evaluate(() => JSON.parse(localStorage.getItem('nice-list-shared')));
  const fpInv = createHash('sha256').update(invLink.split('#')[1].split('.')[0]).digest('hex');
  const rpost = (path, body) => fetch(BASE + '/api' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await rpost('/rsvp/list', { fp: fpInv, key: 'x'.repeat(32) })).status, 403, 'the list is refused without the host\'s key');
  assert.equal((await rpost('/rsvp', { fp: fpInv, sig: 'AAAA', gid: '0'.repeat(16), data: 'A'.repeat(60) })).status, 403, 'a reply needs the invitation\'s real signature');
  const stored = await (await rpost('/rsvp/list', { fp: fpInv, key: sh.rk })).json();
  assert.equal(stored.replies.length, 2);
  // Unsend: only the sender's key takes it back; from then on the link is reported gone, and stays so.
  assert.deepEqual(await (await rpost('/gone', { fp: fpInv })).json(), { gone: false });
  assert.equal((await rpost('/unsend', { fp: fpInv, key: 'x'.repeat(32) })).status, 403, 'nobody else can unsend it');
  assert.deepEqual(await (await rpost('/gone', { fp: fpInv })).json(), { gone: false });
  const fpOther = createHash('sha256').update('another card entirely').digest('hex');
  assert.equal((await rpost('/unsend', { fp: fpOther, key: sh.rk })).status, 403, 'a key unsends its own card only');

  for (const r of stored.replies) { const raw = Buffer.from(r.data, 'base64url').toString('latin1'); assert.ok(!raw.includes('Sara') && !raw.includes('Bilal'), 'replies are stored locked'); }
  const hostView = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); watch(hostView, 'host link');
  await hostView.goto(invLink + '~h' + sh.rk); await hostView.waitForSelector('#seal.ready', { timeout: 20000 }); await hostView.click('#seal'); await hostView.waitForTimeout(2500);
  await hostView.click('#inv-replies'); await hostView.waitForSelector('.rs-table td', { timeout: 15000 });
  assert.deepEqual((await hostView.$$eval('.rs-table tr.rs-row td:first-child', x => x.map(l => l.firstChild.textContent))).sort(), ['Aunt Sara', 'Bilal']);
  assert.deepEqual(await hostView.$$eval('.rs-table tr.rs-row', x => x.map(r => r.cells[0].firstChild.textContent + ':' + r.cells[2].textContent).sort()), ['Aunt Sara:\u2713', 'Bilal:'], 'the table marks who says they have sent a gift');
  assert.deepEqual(await hostView.$$eval('.rs-q', x => x.map(l => l.textContent)), ['Yes \u00b7 Fish', 'No \u00b7 Vegan'], 'a guest\'s answers sit under their name');
  // Each question's responses are counted above the table, and touching a guest opens their whole reply.
  assert.match(await hostView.textContent('.rs-food'), /Meal choice\?(Fish 1 \u00b7 Vegan 1|Vegan 1 \u00b7 Fish 1)/); assert.match(await hostView.textContent('.rs-food'), /Will you bring a plus one\?(Yes 1 \u00b7 No 1|No 1 \u00b7 Yes 1)/);
  await hostView.click('tr.rs-row:has-text("Aunt Sara")'); const whole = await hostView.textContent('tr.rs-row:has-text("Aunt Sara") + tr.rs-more');
  assert.match(whole, /ReplyComing/); assert.match(whole, /Will you bring a plus one\?Yes/); assert.match(whole, /Meal choice\?Fish/); assert.match(whole, /GiftSays a gift was sent/); assert.match(whole, /Replied\w+ \d/);
  // The gift the host set up is there too, to open or copy.
  assert.equal(await hostView.getAttribute('.rs-gift a.rs-glink', 'href'), 'https://paypal.me/amirayusuf'); assert.match(await hostView.textContent('.rs-gift'), /12-34-56/);
  // An update from the host: posted with the host's key, stored locked, shown to guests at the top of the invitation.
  assert.equal((await rpost('/note', { fp: fpInv, key: 'x'.repeat(32), data: 'A'.repeat(60) })).status, 403, 'only the host can post an update');
  assert.equal((await rpost('/note/get', { fp: fpInv, sig: 'AAAA' })).status, 403, 'an update needs the invitation\'s real signature');
  await hostView.click('#inv-x'); await hostView.click('#inv-post'); await hostView.fill('#up-text', 'The venue has moved to the Orangery.'); await hostView.click('#up-post');
  await hostView.waitForSelector('#up-share', { timeout: 15000 });
  const sigInv = invLink.split('#')[1].split('.')[1];
  const noteRow = await (await rpost('/note/get', { fp: fpInv, sig: sigInv })).json();
  assert.ok(noteRow.data && !Buffer.from(noteRow.data, 'base64url').toString('latin1').includes('Orangery'), 'the update is stored locked');
  const reader = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); watch(reader, 'guest reading an update');
  await reader.goto(invLink); await reader.waitForSelector('#seal.ready', { timeout: 20000 }); await reader.click('#seal');
  await reader.waitForSelector('#inv-up:not([hidden])', { timeout: 20000 }); assert.match(await reader.textContent('.inv-by'), /Reply by .*May/);
  await reader.click('#inv-up'); assert.match(await reader.textContent('.up-read'), /moved to the Orangery/); await reader.close();
  await hostView.click('#inv-x'); await hostView.click('#inv-replies'); await hostView.waitForSelector('.rs-table td', { timeout: 15000 });
  // One table with the totals above it, and a file of the same rows to download.
  const sums = await hostView.$$eval('.rs-sum span', x => x.map(l => l.textContent)); assert.equal(sums.length >= 2 && /Coming/.test(sums[0]) && /Not coming/.test(sums[1]), true, 'totals of who is coming and who is not');
  assert.equal(parseInt(sums[0], 10) + parseInt(sums[1], 10), 2, 'the totals add up to the replies'); assert.ok(sums.some(t => /^1Gift$/.test(t)), 'and count the gifts guests say they have sent');
  const [rdl] = await Promise.all([hostView.waitForEvent('download'), hostView.click('#rs-dl')]);
  const rcsv = (await import('node:fs')).readFileSync(await rdl.path(), 'utf8');
  assert.match(rdl.suggestedFilename(), / replies\.csv$/); assert.match(rcsv, /"Aunt Sara","Coming","[^"]+","Yes","Fish","Says a gift was sent"/, 'each guest on one row: reply, when, answers, gift');
  assert.match(rcsv, /"Bilal","Coming","[^"]+","No","Vegan",""/); assert.match(rcsv, /"Coming","2"/); assert.match(rcsv, /"Meal choice\?","Fish","1"/); assert.match(rcsv, /"Meal choice\?","Vegan","1"/); assert.match(rcsv, /"Gift","Honeymoon fund"/);
  // And the same as a real PDF file.
  const [rpdf] = await Promise.all([hostView.waitForEvent('download'), hostView.click('#rs-pdf')]);
  const pdf = (await import('node:fs')).readFileSync(await rpdf.path(), 'latin1');
  assert.match(rpdf.suggestedFilename(), / replies\.pdf$/); assert.ok(pdf.startsWith('%PDF-1.4') && /%%EOF$/.test(pdf) && /\(Aunt Sara\)/.test(pdf) && /\(Fish\)/.test(pdf) && /\(Vegan: 1\)/.test(pdf), 'the PDF holds the same rows');
  step(12, 'replies: a guest with their own link and one with the shared link reply; the host sees who is coming, here and from their private link; the server holds only locked text');

  assert.deepEqual(problems, [], 'no page errors and nothing blocked by the security rules');
  await Promise.race([browser.close(), new Promise(r => setTimeout(r, 5000))]);
  assert.equal((await rpost('/unsend', { fp: fpInv, key: sh.rk })).status, 200, 'the sender unsends it');
  assert.deepEqual(await (await rpost('/gone', { fp: fpInv })).json(), { gone: true }, 'and the link is gone for everyone');
  assert.equal((await rpost('/unsend', { fp: fpInv, key: sh.rk })).status, 200, 'unsending twice does no harm');
  console.log('\nEnd-to-end checks passed.');
} catch (err) {
  console.error('\n' + (err && err.stack || err));
  process.exitCode = 1;
} finally {
  stop();
  setTimeout(() => process.exit(), 500);
}
