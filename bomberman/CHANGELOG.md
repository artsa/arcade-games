# Changelog

All notable changes to Bomb Boy are documented here. Format loosely
follows [Keep a Changelog](https://keepachangelog.com/).

## [0.1.0] — initial release

- Vite + TypeScript 7 + Canvas 2D SPA on Node 24, no UI framework.
- Portrait-only layout for phone/iPad, with a floating joystick + bomb
  button overlaid directly on top of the full-bleed canvas (HUD drawn on
  the canvas itself), keyboard fallback for development.
- Core mechanics: 13×11 grid arena (fixed pillars + randomly seeded
  breakable walls), bomb placement with a 2.5s fuse, plus-shaped blast
  with chain reactions, 3 AI enemies (wander + chase), Bomb-up/Fire-up/
  Speed-up/Jump power-ups, a 150-second countdown win/lose condition.
- Fully installable, fully offline-capable PWA: web manifest with a
  portrait orientation lock, a rotate-device fallback overlay, a
  hand-written precache/cache-first service worker, and standalone/
  fullscreen "game mode" handling.
- 32×32 edge-to-edge pixel-art sprites (original art, generated via
  `tools/generate_sprites.py`) with walk/jump/shoot/dying/extra-move
  animation clips, plus original synthesized placeholder audio
  (`tools/generate_audio.py`).
- Ports-and-adapters persistence: a `ScoreRepository`/`SettingsRepository`
  pair backed by localStorage, with a `QueuedScoreRepository` offline-safe
  decorator, and an arcade-style 3-letter initials entry screen defaulting
  from the player's stored name.
- Full UI flow: title (with leaderboard), name entry, countdown, pause,
  win/lose, initials entry, leaderboard.
- Deployable via this repo's first `.github/workflows`: GitHub Pages
  (always-on), plus env/secret-gated AWS (S3 + CloudFront), Cloudflare
  Pages, and Codeberg Pages (free EU host) — see README.md.
