// Hand-written service worker (no Workbox — keeps the dependency
// footprint at Vite + TypeScript only, per DESIGN.md §3). Precaches the
// known static assets (which keep stable filenames since Vite copies
// public/ verbatim) on install, then caches every other same-origin GET
// response (the hashed JS/CSS bundle files) the first time it's fetched,
// so the game is fully playable offline after one visit.

const CACHE_VERSION = "blastjack-v1";

const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./sprites/jack.png",
  "./sprites/jack.json",
  "./sprites/jack-cursor.png",
  "./sprites/enemy.png",
  "./sprites/enemy.json",
  "./sprites/bomb.png",
  "./sprites/bomb.json",
  "./sprites/platform.png",
  "./sprites/platform.json",
  "./sprites/keyboard-font.png",
  "./sprites/keyboard-font.json",
  "./sprites/icon-180.png",
  "./sprites/icon-192.png",
  "./sprites/icon-512.png",
  "./audio/bomb_pickup.mp3",
  "./audio/gold_bomb.mp3",
  "./audio/enemy_frozen.mp3",
  "./audio/enemy_defeated.mp3",
  "./audio/jump.mp3",
  "./audio/life_lost.mp3",
  "./audio/round_clear.mp3",
  "./audio/game_over.mp3",
  "./audio/keyboard_move.mp3",
  "./audio/keyboard_pick.mp3",
  "./audio/background.mp3",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            void caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => cached ?? Response.error());
    }),
  );
});
