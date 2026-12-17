/* Offline support. The app shell is cached on install. The cut-out tool (about 60 MB) is cached the first time it is used. */
const VERSION = 'os-v2';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'fonts/fonts.css',
  'fonts/jakarta-latin.woff2', 'fonts/jakarta-latin-ext.woff2', 'fonts/playfair-italic-latin.woff2', 'fonts/playfair-italic-latin-ext.woff2',
  'js/app.js', 'js/util.js', 'js/data.js', 'js/store.js', 'js/state.js', 'js/cutout.js', 'js/cutout-worker.js', 'js/playground.js', 'js/diary.js', 'js/settings.js',
  'vendor/bgr/bgr.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== 'os-model').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/camera/')) return; // Lens has its own service worker and cache
  if (url.pathname.includes('/vendor/bgr/data/')) {
    e.respondWith(caches.open('os-model').then(async c => (await c.match(e.request)) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })));
    return;
  }
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => { caches.open(VERSION).then(c => c.put('index.html', r.clone())); return r; }).catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
