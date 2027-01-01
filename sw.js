// Keeps the page working in the shop with a weak signal. Pages come from the network first; pictures and fonts from the phone first.
const SHELL = 'page-099d1a1b8e', KEEP = 'pictures-3';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(SHELL).then(c => c.addAll(['./', 'style.css', 'app.js', 'data.js', 'img/icon.svg', 'fonts/alexandria.woff2', 'fonts/plex_regular.woff2', 'fonts/plex_semibold.woff2']))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(k => k !== SHELL && k !== KEEP).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('.mp4')) return;
  if (/\.(webp|png|jpg|woff2)$/.test(u.pathname)) { e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(KEEP).then(c => c.put(e.request, copy)); } return r; }))); return; }
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(SHELL).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(hit => hit || caches.match('./'))));
});
