// Tija service worker: offline shell, network-first for pages, never caches API calls.
const V = 'tija-v29';
const SHELL = ['./', 'index.html', 'brief.html', 'track.html', 'privacy.html', 'shared/tokens.css', 'shared/config.js', 'shared/api.js', 'owner/app.css', 'owner/core.js', 'owner/app.js', 'manifest.webmanifest', 'icons/icon.svg', 'favicon.ico', 'icons/icon-192.png', 'fonts/GeistSerif-VF.woff2', 'fonts/Geist-VF.woff2', 'fonts/GeistMono-VF.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => Promise.allSettled(SHELL.map(u => c.add(new Request(u, { cache: 'reload' }))))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // API + fonts go straight to network
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(V).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow('./index.html')));
});
