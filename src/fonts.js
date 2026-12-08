// Open-source faces for business brands. The browser only ever asks this site for a font: the file is fetched here,
// from the open catalogue's own host, and handed on. So a recipient's phone never contacts anyone else, and the
// page's rule of loading fonts from this site alone still holds. Only faces in the catalogue (fontmap.js) are served.
import MAP from './fontmap.js';

const HOST = 'https://fonts.gstatic.com/s/';
export const fontPath = id => (typeof id === 'string' && /^[a-z0-9-]{1,60}$/.test(id) && Object.prototype.hasOwnProperty.call(MAP, id) ? MAP[id] : '');

export async function fontResponse(request, id, send = fetch) {
  const path = fontPath(id);
  if (!path) return new Response('No such font.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
  const store = typeof caches !== 'undefined' && caches.default ? caches.default : null, key = new Request(new URL('/font/' + id + '.woff2', request.url).toString());
  if (store) { const hit = await store.match(key); if (hit) return hit; }
  const fail = () => new Response('That font could not be fetched.', { status: 502, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  let got;
  try { got = await send(HOST + path, { headers: { Accept: 'font/woff2' } }); } catch (err) { return fail(); }
  if (!got.ok) return new Response('That font could not be fetched.', { status: 502, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  const bytes = await got.arrayBuffer();
  // A font file is small; anything outsized is not one.
  if (!bytes.byteLength || bytes.byteLength > 3 * 1024 * 1024) return new Response('That font could not be fetched.', { status: 502, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  const res = new Response(bytes, { headers: { 'Content-Type': 'font/woff2', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
  if (store) await store.put(key, res.clone());
  return res;
}
