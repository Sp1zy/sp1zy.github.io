// Clara service worker: app shell offline, network-first for the page so updates arrive.
// On every app.js / index.html change: bump VERSION here and ?v=N in index.html + below.
const VERSION = 'clara-v1';
const SHELL = [
  './', 'index.html', 'app.js?v=1', 'config.js?v=1', 'manifest.webmanifest',
  'assets/fonts/atkinson-400.woff2', 'assets/fonts/atkinson-700.woff2',
  'assets/icon-192.png', 'assets/icon-512.png', 'assets/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // API calls go straight to the network
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
