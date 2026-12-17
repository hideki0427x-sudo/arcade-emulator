// Arcade emulator root PWA service worker (v2026-12-17p).
// Network-first for the page so a new build is never stuck behind a
// stale cache (the "stuck at v11" incident); cache is offline fallback
// only. Subdirectories (naomi-gundam/, nes-emulator/, gba-emulator/)
// have their own service workers with longer scope and are not touched
// here. Large WASM assets are passed through, never cached, so install
// stays light and storage cannot fill with engine bundles.
const CACHE = 'arcade-v2026-12-17p';
const ASSETS = ["./", "index.html", "manifest.webmanifest",
  "icon-180.png", "icon-192.png", "icon-512.png"];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS.map((a) => new Request(a, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE && k.startsWith('arcade-'))
      .map((k) => caches.delete(k)));
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.enable(); } catch (_) {}
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;
  const scope = new URL(self.registration.scope).pathname;
  const rel = url.pathname.startsWith(scope) ? url.pathname.slice(scope.length) : null;
  if (rel === null) return;
  const isPage = request.mode === 'navigate' || rel === '' || rel === 'index.html';
  if (!isPage) return; // assets/WASM/subpages: straight to network / own SW
  // Network-first page, no-store so HTTP cache cannot serve a stale build.
  e.respondWith((async () => {
    try {
      const preload = e.preloadResponse ? await e.preloadResponse : null;
      const bust=new URL(request.url); bust.searchParams.set('_swt',String(Date.now()));
      const res = await fetch(bust.toString(), { cache: 'no-store', credentials: 'same-origin' });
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
});
