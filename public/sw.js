// The Nice List: keeps a card working with no internet once it has been opened, for cards kept on a Home Screen.
// The card's words never pass through here as a request: they are after the # in its link, and kept on the phone.
//
// Once a card has been opened, it is served from the phone and never asks the server again: so reopening it,
// for example at the special place itself, sends nothing anywhere, not even an internet address that would
// hint at where the recipient is. (A photo or music the buyer changes after that is not fetched.)
const CACHE = 'nice-list-2', CHASE = 'nl-chase';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== CHASE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const put = res => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; };
  if (url.pathname.startsWith('/k/')) {
    // Every card of an occasion shares one page, so any stored copy will do.
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req).then(put)));
  } else if (url.pathname === '/api/file' || url.pathname.startsWith('/font/') || url.pathname === '/mindar.js' || url.pathname === '/piano.js' || url.pathname === '/duff.js' || /^\/(icon-\d+|apple-touch-icon)\.png$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(put)));
  }
});

// Reply reminders for invitations. The push arrives empty: what it says, and the link it opens, were stored on this
// phone when the guest asked to be reminded, and are removed when they reply. Nothing about the invitation is sent here.
const waiting = () => caches.open(CHASE).then(c => c.keys().then(ks => Promise.all(ks.map(k => c.match(k).then(r => r.json()).then(v => ({ id: new URL(k.url).pathname, v })).catch(() => null))))).then(a => a.filter(x => x && x.v && typeof x.v.url === 'string'));
self.addEventListener('push', e => e.waitUntil(waiting().then(list => {
  // A phone with nothing waiting no longer wants these: stop them at the source, having shown the one notice a push must show.
  if (!list.length) return self.registration.showNotification('Always Yours,', { tag: 'nl-chase', icon: '/icon-192.png' }).then(() => self.registration.pushManager.getSubscription()).then(s => s && s.unsubscribe());
  return Promise.all(list.map(x => self.registration.showNotification(String(x.v.title || 'Always Yours,').slice(0, 60), { body: String(x.v.body || '').slice(0, 80), tag: x.id, icon: '/icon-192.png', badge: '/icon-192.png', data: { url: x.v.url } })));
})));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  let url = '/';
  try { const u = new URL(e.notification.data && e.notification.data.url, self.location.origin); if (u.origin === self.location.origin) url = u.href; } catch (err) {}
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { const c = cs.find(w => w.url === url); return c ? c.focus() : self.clients.openWindow(url); }));
});
