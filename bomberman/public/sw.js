// Hand-written service worker (no Workbox — keeps the dependency
// footprint at Vite + TypeScript only, per DESIGN.md §3). Precaches the
// known static assets (which keep stable filenames since Vite copies
// public/ verbatim) on install, then caches every other same-origin GET
// response (the hashed JS/CSS bundle files) the first time it's fetched,
// so the game is fully playable offline after one visit.

const CACHE_VERSION = "bombboy-v1";

const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./sprites/player.png",
  "./sprites/player.json",
  "./sprites/enemy.png",
  "./sprites/enemy.json",
  "./sprites/bomb.png",
  "./sprites/bomb.json",
  "./sprites/explosion.png",
  "./sprites/explosion.json",
  "./sprites/tile-indestructible.png",
  "./sprites/tile-indestructible.json",
  "./sprites/tile-breakable.png",
  "./sprites/tile-breakable.json",
  "./sprites/tile-floor.png",
  "./sprites/tile-floor.json",
  "./sprites/powerup-bomb.png",
  "./sprites/powerup-bomb.json",
  "./sprites/powerup-fire.png",
  "./sprites/powerup-fire.json",
  "./sprites/powerup-speed.png",
  "./sprites/powerup-speed.json",
  "./sprites/powerup-jump.png",
  "./sprites/powerup-jump.json",
  "./sprites/icon-180.png",
  "./sprites/icon-192.png",
  "./sprites/icon-512.png",
  "./audio/bomb_place.mp3",
  "./audio/explosion.mp3",
  "./audio/wall_break.mp3",
  "./audio/powerup_pickup.mp3",
  "./audio/jump.mp3",
  "./audio/enemy_destroyed.mp3",
  "./audio/player_death.mp3",
  "./audio/round_clear.mp3",
  "./audio/game_over.mp3",
  "./audio/initials_move.mp3",
  "./audio/initials_confirm.mp3",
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
