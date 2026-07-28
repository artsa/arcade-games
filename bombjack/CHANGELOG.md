# Changelog

All notable changes to Blast Jack are documented here. Format loosely
follows [Keep a Changelog](https://keepachangelog.com/).

## [0.1.0] — initial release

- Vite + TypeScript 7 + Canvas 2D SPA on Node 24, no UI framework — same
  stack and conventions as this repo's `bomberman/` (Bomb Boy).
- Landscape-only layout for phone/iPad, with a floating joystick + jump
  button overlaid directly on top of the full-bleed canvas (HUD drawn on
  the canvas itself), keyboard fallback for development.
- Core mechanics: a fixed 10-platform "wedding cake" layout, a
  fixed-height jump steerable mid-air (no double jump), horizontal
  screen-wrap, 20 collectible bombs (18 ordinary with escalating score,
  2 gold triggering a 6-second enemy freeze), 2 Strider + 1 Flyer enemy,
  3 lives with a respawn-and-continue flow instead of an instant game
  over.
- Fully installable, fully offline-capable PWA: web manifest with a
  landscape orientation lock, a rotate-device fallback overlay, a
  hand-written precache/cache-first service worker, and standalone/
  fullscreen "game mode" handling.
- Pixel-art sprites (original art, generated via
  `tools/generate_sprites.py`) plus original synthesized placeholder
  audio (`tools/generate_audio.py`).
- Ports-and-adapters persistence: a `ScoreRepository`/`SettingsRepository`
  pair backed by localStorage, with a `QueuedScoreRepository` offline-safe
  decorator — score-based ranking, no player-name field.
- **No name-entry screen anywhere.** Initials are collected exactly once,
  after a run ends with a leaderboard-qualifying score, via a new
  virtual-keyboard entry screen: a 9×3 grid of every letter in an 8-bit
  pixel font, with the Jack sprite itself standing in as the cursor
  (steered with the same joystick + jump button used in gameplay).
- Full UI flow: title (with leaderboard), countdown, pause, win/lose,
  initials entry, leaderboard.
- Deployable via `.github/workflows/bombjack-*.yml`: GitHub Pages
  (always-on), plus env/secret-gated AWS (S3 + CloudFront), Cloudflare
  Pages, and Codeberg Pages (free EU host) — see README.md.
