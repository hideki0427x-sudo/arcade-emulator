// 『俺の青春を返せ。』PWA service worker.
// Cache name carries the build stamp; page requests are network-first so a
// new build is never stuck behind a stale cache. Old caches of this app are
// deleted on activate (other apps on the same origin keep theirs).
const CACHE = 'ore-no-seishun-v170-20261229';
const ASSETS = ["./", "index.html", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png", "assets/confession-transfer.mp4", "assets/celes-sword-training.mp4", "assets/sota-aoharu.mp4", "assets/castle-astel.jpg", "assets/lilith-rescue.jpg", "assets/modern-bgm.mp3", "assets/title-bgm.mp3", "assets/snow-field-bgm.mp3", "assets/snow-station-bgm.mp3", "assets/return-train-bgm.mp3", "assets/shitenno-boss-bgm.mp3", "assets/town-bgm.mp3", "assets/train-bgm.mp3", "assets/train-zombie-bgm.mp3", "assets/field-bgm.mp3", "assets/celes-gate-bgm.mp3", "assets/sota-street-bgm.mp3", "assets/lilith-wall-bgm.mp3", "assets/karna-fly.webp", "assets/stand-celes.webp", "assets/stand-sota.webp", "assets/stand-lilith.webp", "assets/sprites/sota_adv_walk.webp", "assets/sprites/sota_adv_atk.webp", "assets/sprites/sota_adv_maegeri.webp", "assets/sprites/sota_adv_mawashigeri.webp", "assets/sprites/sota_adv_sword.webp", "assets/sprites/sky_back.webp", "assets/sky-sea.webp", "assets/sky-castle.webp", "assets/sky-cloud.webp", "assets/sprites/sky_back_frames.webp", "assets/sprites/sky155_effect.webp", "assets/sprites/sky155_sea.webp", "assets/sprites/sky155_cloud_dark.webp", "assets/sprites/sky155_cloud_field.webp", "assets/sprites/sky155_castle.webp", "assets/sprites/sky155_enemy_front.webp", "assets/sprites/sky155_enemy_back.webp", "assets/sprites/sky155_player.webp", "assets/sprites/sky156_sabato_island.webp", "assets/sprites/sky161_player.webp", "assets/sprites/sky161_player_frames.webp", "assets/sprites/sky161_player_right_frames.webp", "assets/sprites/npc_sabato_king.webp", "assets/sprites/necron.webp", "assets/sprites/train_npc_walk.webp", "assets/sprites/train_npc_back.webp"];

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
    await Promise.all(keys
      .filter((k) => k.startsWith('ore-no-seishun-') && k !== CACHE)
      .map((k) => caches.delete(k)));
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

  // Static assets (icons, manifest): cache-first.
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request);
    if (hit) return hit;
    const res = await fetch(request);
    if (res && res.ok) await cache.put(request, res.clone());
    return res;
  })());
});
