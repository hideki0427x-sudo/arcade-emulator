// 『俺の青春を返せ。』PWA service worker.
// Cache name carries the build stamp; page requests are network-first so a
// new build is never stuck behind a stale cache. Old caches of this app are
// deleted on activate (other apps on the same origin keep theirs).
const CACHE = 'ore-no-seishun-v293-20270102';
const ASSETS = ["./", "icon-180.png", "icon-192.png", "icon-512.png", "index.html", "manifest.webmanifest", "assets/castle-astel.jpg", "assets/celes-confession-v281.jpg", "assets/celes-gate-bgm.mp3", "assets/celes-sword-training.mp4", "assets/confession-transfer.mp4", "assets/ending-flashback-trio.jpg", "assets/ending-town-dusk.webp", "assets/field-bgm.mp3", "assets/gate-farewell-v281.jpg", "assets/karna-fly.webp", "assets/karna-sky-inbetween.webp", "assets/karna-sky.webp", "assets/lilith-confession-v281.jpg", "assets/lilith-rescue.jpg", "assets/lilith-wall-bgm.mp3", "assets/mei-reunion-v281.jpg", "assets/modern-bgm.mp3", "assets/return-gate.webp", "assets/return-train-bgm.mp3", "assets/shitenno-boss-bgm.mp3", "assets/sky-castle.webp", "assets/sky-cloud.webp", "assets/sky-sea.webp", "assets/snow-climb-bg.jpg", "assets/snow-field-bgm.mp3", "assets/snow-station-bgm.mp3", "assets/sota-aoharu.mp4", "assets/sota-street-bgm.mp3", "assets/sprites/flight_wyvern_v262.webp", "assets/sprites/necron.webp", "assets/sprites/npc_daisuke_v254.webp", "assets/sprites/npc_karate_f_v273.webp", "assets/sprites/npc_karate_m_v273.webp", "assets/sprites/npc_kosaka_v273.webp", "assets/sprites/npc_mei_adult_v254.webp", "assets/sprites/npc_mei_v254.webp", "assets/sprites/npc_modern_man_v254.webp", "assets/sprites/npc_modern_man_v260.webp", "assets/sprites/npc_modern_man_v280.webp", "assets/sprites/npc_modern_woman_v254.webp", "assets/sprites/npc_modern_woman_v260.webp", "assets/sprites/npc_sabato_king.webp", "assets/sprites/npc_student_f_v254.webp", "assets/sprites/npc_student_f_v260.webp", "assets/sprites/npc_student_m_v254.webp", "assets/sprites/npc_student_m_v260.webp", "assets/sprites/npc_student_m_v270.webp", "assets/sprites/npc_teacher_v254.webp", "assets/sprites/npc_teacher_v260.webp", "assets/sprites/sabato_zombie_walk.webp", "assets/sprites/sky155_castle.webp", "assets/sprites/sky155_cloud_dark.webp", "assets/sprites/sky155_cloud_field.webp", "assets/sprites/sky155_effect.webp", "assets/sprites/sky155_enemy_back.webp", "assets/sprites/sky155_enemy_front.webp", "assets/sprites/sky155_player.webp", "assets/sprites/sky155_sea.webp", "assets/sprites/sky156_sabato_island.webp", "assets/sprites/sky161_player.webp", "assets/sprites/sky161_player_frames.webp", "assets/sprites/sky161_player_right_frames.webp", "assets/sprites/sky206_island.webp", "assets/sprites/sky206_sea.webp", "assets/sprites/sky206_sky.webp", "assets/sprites/sky_back.webp", "assets/sprites/sky_back_frames.webp", "assets/sprites/snow_golem192.webp", "assets/sprites/sota_adv175_atk.webp", "assets/sprites/sota_adv175_maegeri.webp", "assets/sprites/sota_adv175_mawashigeri.webp", "assets/sprites/sota_adv175_sword.webp", "assets/sprites/sota_adv188_walk.webp", "assets/sprites/sota_adv_atk.webp", "assets/sprites/sota_adv_maegeri.webp", "assets/sprites/sota_adv_mawashigeri.webp", "assets/sprites/sota_adv_sword.webp", "assets/sprites/sota_adv_walk.webp", "assets/sprites/train_npc_back.webp", "assets/sprites/train_npc_walk.webp", "assets/sprites/v171-05d622aa50a0.webp", "assets/sprites/v171-0a1b390f4aa3.webp", "assets/sprites/v171-16826cd65f73.webp", "assets/sprites/v171-1e45a36f190c.webp", "assets/sprites/v171-1f1ce6529b11.webp", "assets/sprites/v171-2131d99d3327.webp", "assets/sprites/v171-236f3ed3b57b.webp", "assets/sprites/v171-26b80d17cff7.webp", "assets/sprites/v171-2a84f8163293.webp", "assets/sprites/v171-2eb82b87605a.webp", "assets/sprites/v171-2ec79b37307a.webp", "assets/sprites/v171-40b3a3870187.webp", "assets/sprites/v171-4705fd0e8112.webp", "assets/sprites/v171-5654abe73a66.webp", "assets/sprites/v171-61fa08e75cbd.webp", "assets/sprites/v171-625be925e3b0.webp", "assets/sprites/v171-71af8fe7beea.webp", "assets/sprites/v171-75337703ab6f.webp", "assets/sprites/v171-7a4a87ca8d0d.webp", "assets/sprites/v171-93b625fc2b3d.webp", "assets/sprites/v171-98fb989aab14.webp", "assets/sprites/v171-9a38f3364fe8.webp", "assets/sprites/v171-9c9a153b94e9.webp", "assets/sprites/v171-9ec337b32c68.webp", "assets/sprites/v171-a4d32b01ac31.webp", "assets/sprites/v171-acdb6fff3c04.webp", "assets/sprites/v171-be07ff701fb7.webp", "assets/sprites/v171-c2aa623ee320.webp", "assets/sprites/v171-d1ad922c5ba5.webp", "assets/sprites/v171-d27b4c1aea90.webp", "assets/sprites/v171-dfac599b28b0.webp", "assets/sprites/v171-f8157bee0854.webp", "assets/sprites/v173-015fb14abf92.webp", "assets/sprites/v173-2acd9cbdd7c3.webp", "assets/sprites/v173-40626301347d.webp", "assets/sprites/v173-42d927d496e1.webp", "assets/sprites/v173-68bdfeeadd32.webp", "assets/sprites/v173-7520cd7fa902.webp", "assets/sprites/v173-78f2bafd9575.webp", "assets/sprites/v173-9e71a31e0558.webp", "assets/sprites/v173-9f460aca0d4e.webp", "assets/sprites/v173-a7023e72384a.webp", "assets/sprites/v173-be87085f6857.webp", "assets/sprites/v173-caecb05e220e.webp", "assets/sprites/v173-cc805d53c9de.webp", "assets/sprites/v173-e8563afab671.webp", "assets/sprites/v173-f7ccdae5c4a9.webp", "assets/sprites/xenos_boss.webp", "assets/sprites/xenos_charred_heavy.webp", "assets/sprites/xenos_ember_knight.webp", "assets/sprites/xenos_form1_fallen.webp", "assets/sprites/xenos_form1_fly.webp", "assets/stand-celes.webp", "assets/stand-grumm.webp", "assets/stand-karna.webp", "assets/stand-lilith.webp", "assets/stand-mei.webp", "assets/stand-necron.webp", "assets/stand-sota-uniform-open.webp", "assets/stand-sota-uniform.webp", "assets/stand-sota.webp", "assets/stand-xenos-form2.webp", "assets/stand-xenos.webp", "assets/title-bgm.mp3", "assets/town-bgm.mp3", "assets/train-bgm.mp3", "assets/train-zombie-bgm.mp3", "assets/v235-9bc0cbcd9470.webp", "assets/v235-c7980cd0edc9.webp", "assets/v236-f93a856dd143.webp", "assets/world-map-topdown.webp", "assets/xenos-bld-brazier.webp", "assets/xenos-bld-capsule.webp", "assets/xenos-bld-castle.webp", "assets/xenos-bld-factory.webp", "assets/xenos-bld-gate.webp", "assets/xenos-bld-pillar.webp", "assets/xenos-bld-statue.webp", "assets/xenos-bld-throne.webp", "assets/xenos-form2.webp", "assets/xenos-lava-bg.webp", "assets/xenos-magma-sea.webp", "assets/xenos-magma-tile-v284.webp", "assets/xenos-rocks.webp", "assets/xenos-slam-impact.webp"];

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
