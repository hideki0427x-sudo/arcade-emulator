// NAOMI Gundam PWA service worker (naomi-v82): force-update build.
// v66 device log still showed the old build (old core-option errors), so:
// - Page AND scripts/report JSON are network-first with a unique
//   cache-busting query on the network fetch, so HTTP/CDN/SW caches
//   cannot serve a stale build. Cache is offline fallback only.
// - The ~10MB core bundle stays cache-first ONLY under its versioned
//   URL (?v=82): a new build means a new URL = guaranteed fresh core,
//   and activate deletes every older cache.
// - blob:/data: requests (user-selected ROM files) never intercepted.
const CACHE = 'naomi-gundam-v82';
const ASSETS = ["./", "index.html", "manifest.webmanifest",
  "icon-180.png", "icon-192.png", "icon-512.png"];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Fetch with a bust query, store under the clean asset key.
    await Promise.all(ASSETS.map(async (a) => {
      const res = await fetch(a + '?_swi=' + Date.now(),
        { cache: 'reload', credentials: 'same-origin' });
      if (res && res.ok) await cache.put(a, res);
    }));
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

// Scripts and the core report decide which core loads; never serve
// them stale. The core bundle itself is versioned (?v=82) instead.
function isFreshAsset(url) {
  return /\.(?:js|json|css|webmanifest)$/.test(url.pathname)
    && !url.pathname.endsWith('/sw.js');
}

async function networkFirst(request, cacheKey) {
  const cache = await caches.open(CACHE);
  try {
    const bust = new URL(request.url);
    bust.searchParams.set('_swt', String(Date.now()));
    const res = await fetch(bust.toString(),
      { cache: 'no-store', credentials: 'same-origin' });
    if (res && res.ok) {
      try { await cache.put(cacheKey || request, res.clone()); } catch (_) {}
    }
    return res;
  } catch (_) {
    return (await cache.match(cacheKey || request))
      || (await cache.match(request, { ignoreSearch: true }))
      || Response.error();
  }
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;

  if (isPageRequest(request, url)) {
    e.respondWith((async () => {
      const res = await networkFirst(request, 'index.html');
      if (res && res.ok) {
        const cache = await caches.open(CACHE);
        try { await cache.put('./', res.clone()); } catch (_) {}
      }
      return res;
    })());
    return;
  }

  if (isFreshAsset(url)) {
    e.respondWith(networkFirst(request));
    return;
  }

  // Core bundle / wasm / icons: cache-first under versioned URLs.
  // ?v=80 is a new cache key, so the v70 core cannot be the stale one;
  // activate already deleted all older caches.
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request);
    if (hit) return hit;
    const res = await fetch(request, { cache: 'no-store' });
    if (res && res.ok) {
      try { await cache.put(request, res.clone()); } catch (_) {}
    }
    return res;
  })());
});
