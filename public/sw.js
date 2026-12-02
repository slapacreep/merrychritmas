// The Nice List: keeps a card working with no internet once it has been opened, for cards kept on a Home Screen.
// A card's page (and its own audio) is fetched fresh when there is a connection (so a changed picture shows up) and
// served from the phone when there is not. The camera finder and icons rarely change, so they come from the phone first.
const CACHE = 'nice-list-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const put = res => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; };
  if (url.pathname.startsWith('/k/') || url.pathname === '/api/audio') {
    e.respondWith(fetch(req).then(put).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || Response.error())));
  } else if (url.pathname === '/mindar.js' || /^\/(icon-\d+|apple-touch-icon)\.png$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(put)));
  }
});
