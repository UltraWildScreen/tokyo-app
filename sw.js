// Service worker: per funzionare anche offline
const CACHE = 'tokyo-v14';
const ASSETS = [
  './',
  'index.html',
  'styles.css',
  'js/app.js',
  'js/dice3d.js',
  'js/sound.js',
  'js/fireworks.js',
  'sounds/hit.mp3',
  'sounds/death.mp3',
  'vendor/three-lite.js',
  'fonts/outfit-latin-wght-normal.woff2',
  'fonts/outfit-latin-ext-wght-normal.woff2',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

// Prima la rete (così gli aggiornamenti arrivano subito), la cache solo se offline
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
