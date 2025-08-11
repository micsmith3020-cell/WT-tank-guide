const VERSION = 'v1';
const CORE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/xray_placeholder.png',
  './data/vehicles.sample.json'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open('wt-tanks-'+VERSION).then(cache => cache.addAll(CORE)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => !k.endsWith(VERSION)).map(k => caches.delete(k)))));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.mode === 'navigate' || url.pathname.endsWith('.html')) {
    // Network-first for HTML
    e.respondWith(fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open('wt-tanks-'+VERSION).then(cache => cache.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request)));
    return;
  }
  // Cache-first for static
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)));
});
