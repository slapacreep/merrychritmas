// Brand fonts: only faces in the open catalogue are served, each fetched from the catalogue's host and nowhere else.
import assert from 'node:assert/strict';
import { fontPath, fontResponse } from '../src/fonts.js';
const req = new Request('https://alwaysyours.io/font/lora.woff2');
assert.ok(fontPath('lora').endsWith('.woff2')); assert.ok(fontPath('playfair-display'));
for (const bad of ['', '../x', 'Lora', 'lora.woff2', 'no-such-face-at-all', '__proto__', 'constructor', 'a'.repeat(61)]) assert.equal(fontPath(bad), '', bad);
const calls = []; const ok = async (u, o) => { calls.push(u); return new Response(new Uint8Array([119, 79, 70, 50, 1, 2, 3]), { status: 200 }); };
const r = await fontResponse(req, 'lora', ok);
assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'font/woff2'); assert.match(r.headers.get('cache-control'), /immutable/); assert.equal((await r.arrayBuffer()).byteLength, 7);
assert.equal(calls.length, 1); assert.ok(calls[0].startsWith('https://fonts.gstatic.com/s/lora/'), 'fetched from the catalogue host only');
assert.equal((await fontResponse(req, 'evil/../../x', ok)).status, 404); assert.equal(calls.length, 1, 'an unknown name fetches nothing');
assert.equal((await fontResponse(req, 'lora', async () => new Response('no', { status: 404 }))).status, 502);
assert.equal((await fontResponse(req, 'lora', async () => new Response(new Uint8Array(0)))).status, 502);
assert.equal((await fontResponse(req, 'lora', async () => { throw new Error('offline'); })).status, 502, 'a failed fetch is a clean refusal');
console.log('Brand fonts: all checks passed.');
