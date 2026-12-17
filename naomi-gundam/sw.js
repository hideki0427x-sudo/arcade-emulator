// NAOMI Gundam PWA service worker (naomi-v48): network-first for the page
// so new builds are never stuck behind a stale cache (the v12/v13 cache
// confusion). Static assets are cache-first; the ~10MB core bundle is
// runtime-cached on first successful fetch, not precached, so install
// stays light and a failed core download cannot break installation.
// blob:/data: requests (user-selected ROM files) are never intercepted.
const CACHE = 'naomi-gundam-v48';
const ASSETS = ["./", "index.html", "manifest.webmanifest",
  "icon-180.png", "icon-192.png", "icon-512.png"];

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
  // Never touch blob:/data: (ROM/BIOS file handoff) or cross-origin.
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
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

  // Static assets (icons, manifest, EmulatorJS frontend, core bundle):
  // cache-first, runtime-cached on first fetch. Versioned URLs (?v=NN)
  // miss the old entry naturally, so a new build fetches fresh files.
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request);
    if (hit) return hit;
    const res = await fetch(request);
    if (res && res.ok) {
      try { await cache.put(request, res.clone()); } catch (_) {}
    }
    return res;
  })());
});
