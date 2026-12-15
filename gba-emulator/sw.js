// GBA emulator PWA service worker: network-first for the page so updates
// (new version labels/layouts) are never stuck behind a stale cache.
const CACHE = 'gba-emu-v8';
const ASSETS = ["./", "index.html", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png", "mgba/engine-specs.js", "mgba/mgba.config.js", "mgba/mgba.core.js", "mgba/mgba.js", "mgba/mgba.options.js", "mgba/mgba.sdk.js", "mgba/mgba.wasm", "mgba/mgba.zip.js"];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Bypass the HTTP cache so a bumped cache really gets fresh assets.
    await cache.addAll(ASSETS.map((a) => new Request(a, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.enable(); } catch (_) {}
    }
    await self.clients.claim();
  })());
});

function isPageRequest(request, url) {
  return request.mode === 'navigate'
    || url.pathname.endsWith('/')
    || url.pathname.endsWith('/index.html');
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (isPageRequest(request, url)) {
    // Network-first: always try the live page, fall back to cache offline.
    e.respondWith((async () => {
      try {
        const preload = e.preloadResponse ? await e.preloadResponse : null;
        const res = preload || await fetch(request.url, { cache: 'no-store', credentials: 'same-origin' });
        if (res && res.ok) {
          const cache = await caches.open(CACHE);
          await cache.put('index.html', res.clone());
          await cache.put('./', res.clone());
        }
        return res;
      } catch (_) {
        const cache = await caches.open(CACHE);
        return (await cache.match('index.html'))
          || (await cache.match(request))
          || (await cache.match('./'))
          || Response.error();
      }
    })());
    return;
  }

  // Static assets (icons, manifest, mgba wasm/js): cache-first.
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request);
    if (hit) return hit;
    const res = await fetch(request);
    if (res && res.ok) await cache.put(request, res.clone());
    return res;
  })());
});
