// The Nice List: keeps a card working with no internet once it has been opened, for cards kept on a Home Screen.
// The card's words never pass through here as a request: they are after the # in its link, and kept on the phone.
//
// Once a card has been opened, it is served from the phone and never asks the server again: so reopening it,
// for example at the special place itself, sends nothing anywhere, not even an internet address that would
// hint at where the recipient is. (A keepsake on the monthly plan is the exception: it asks whether it has changed.)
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
  } else if (url.pathname.startsWith('/lang/')) {
    // Letters and languages. For a card someone has kept, the phone's own copy is used and nothing is asked of the site;
    // on the site itself, the newest when there is a connection.
    const kept = () => caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req).then(put));
    const newest = () => fetch(req).then(put).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || Response.error()));
    e.respondWith((e.clientId ? self.clients.get(e.clientId) : Promise.resolve(null)).catch(() => null).then(c => (c && new URL(c.url).pathname.startsWith('/k/') ? kept() : newest())));
  } else if (url.pathname === '/' || url.pathname === '/life.js' || url.pathname === '/duas.js') {
    // The site itself: always the newest when there is a connection, and the last one seen when there is not.
    e.respondWith(fetch(req).then(put).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || Response.error())));
  }
});

// Reply reminders for invitations. The push arrives empty: what it says, and the link it opens, were stored on this
// phone when the guest asked to be reminded, and are removed when they reply. Nothing about the invitation is sent here.
const waiting = () => caches.open(CHASE).then(c => c.keys().then(ks => Promise.all(ks.map(k => c.match(k).then(r => r.json()).then(v => ({ id: new URL(k.url).pathname, v })).catch(() => null))))).then(a => a.filter(x => x && x.v && typeof x.v.url === 'string'));
// New stars work the same way. A keepsake that can grow leaves a note here: the moments its waiting stars appear
// (or, for its sender, the moments to be reminded the day is coming), and the version last seen. When a push arrives,
// a note whose moment has come is shown; so is one whose keepsake has changed since. Nothing else is.
const SOON = 20 * 60 * 1000;
const starDue = x => {
  const v = x.v, now = Date.now(), when = Array.isArray(v.when) ? v.when : [];
  const due = when.some(t => t <= now + SOON), left = when.filter(t => t > now + SOON);
  const keep = ver => caches.open(CHASE).then(c => c.put(x.id, new Response(JSON.stringify({ ...v, when: left, ver: ver || v.ver }), { headers: { 'Content-Type': 'application/json' } })));
  if (due || v.who !== 'r' || !v.sid) return (due ? keep() : Promise.resolve()).then(() => due);
  return fetch('/api/short/ver', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: v.sid }) }).then(r => r.json())
    .then(j => (j && j.ver > (v.ver || 1) ? keep(j.ver).then(() => true) : false)).catch(() => false);
};
// For whoever made an invitation: a note per invitation, holding its key to the replies. When a push comes, the phone
// asks how many replies there are and when the last came; a newer one than last time is a new reply, and is shown.
const hostDue = x => {
  const v = x.v, ask = (path, body) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()).catch(() => null);
  const save = nv => caches.open(CHASE).then(c => c.put(x.id, new Response(JSON.stringify(nv), { headers: { 'Content-Type': 'application/json' } })));
  // A new reply, or (on a shared itinerary or to-do list) a new check-in: whichever came, the notice says so.
  return Promise.all([ask('/api/rsvp/count', { fp: v.fp, key: v.key }), v.steps ? ask('/api/steps/count', { fp: v.fp, key: v.key }) : null]).then(([r, s]) => {
    const rNew = r && r.at > (v.at || 0), sNew = s && s.at > (v.sat || 0);
    if (!rNew && !sNew) return false;
    const nv = { ...v, at: rNew ? r.at : v.at, sat: sNew ? s.at : v.sat };
    if (sNew && !rNew && v.title2) x.v = { ...nv, title: v.title2, url: v.url2 || v.url };
    return save(nv).then(() => true);
  });
};
const notice = x => self.registration.showNotification(String(x.v.title || 'Always Yours,').slice(0, 60), { body: String(x.v.body || '').slice(0, 80), tag: x.id, icon: '/icon-192.png', badge: '/icon-192.png', data: { url: x.v.url } });
self.addEventListener('push', e => e.waitUntil(waiting().then(list => {
  // A phone with nothing waiting no longer wants these: stop them at the source, having shown the one notice a push must show.
  if (!list.length) return self.registration.showNotification('Always Yours,', { tag: 'nl-chase', icon: '/icon-192.png' }).then(() => self.registration.pushManager.getSubscription()).then(s => s && s.unsubscribe());
  const chases = list.filter(x => x.v.kind !== 'star' && x.v.kind !== 'host'), starry = list.filter(x => x.v.kind === 'star'), hosts = list.filter(x => x.v.kind === 'host');
  return Promise.all(starry.map(x => starDue(x).then(due => (due ? x : null))).concat(hosts.map(x => hostDue(x).then(due => (due ? x : null))))).then(due => {
    const show = chases.concat(due.filter(Boolean));
    // A push must show something: if no moment has quite come, the nearest keepsake (or invitation) is named.
    return Promise.all((show.length ? show : starry.concat(hosts).slice(0, 1)).map(notice));
  });
})));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  let url = '/';
  try { const u = new URL(e.notification.data && e.notification.data.url, self.location.origin); if (u.origin === self.location.origin) url = u.href; } catch (err) {}
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { const c = cs.find(w => w.url === url); return c ? c.focus() : self.clients.openWindow(url); }));
});
