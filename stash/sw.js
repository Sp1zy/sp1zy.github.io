/* Stash service worker: caches the app shell so Stash opens offline.
   Your photos never pass through here. They're encrypted in IndexedDB and never leave the device. */
const VERSION='stash-v3';
const SHELL=['./','./index.html','./app.js?v=3','./manifest.webmanifest',
  './assets/fonts/instrument-sans.woff2','./assets/fonts/instrument-serif.woff2','./assets/fonts/instrument-serif-italic.woff2',
  './assets/icon-192.png','./assets/icon-512.png','./assets/apple-touch-icon.png'];

self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});

self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET'||new URL(req.url).origin!==location.origin)return;
  if(req.mode==='navigate'){
    // network first so updates arrive; fall back to the cached shell when offline
    e.respondWith(fetch(req).then(r=>{const c=r.clone();caches.open(VERSION).then(x=>x.put('./index.html',c));return r}).catch(()=>caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(req).then(hit=>hit||fetch(req)));
});
