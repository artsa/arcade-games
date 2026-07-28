# Changelog

All notable changes to Carrot Hunter are documented here. Format loosely
follows [Keep a Changelog](https://keepachangelog.com/).

## [0.1.0] — initial release

- Vite + TypeScript 7 + Canvas 2D single-page app on Node 24, no UI
  framework.
- Portrait-only layout for phone/iPad, matching the vertical
  arcade-monitor layout this game is inspired by, with a floating
  joystick + jump button overlaid directly on top of the full-bleed
  canvas (HUD drawn on the canvas itself), keyboard fallback for
  development.
- Core mechanics: a fixed 10-platform "wedding cake" tower, a
  ground-takeoff jump plus a repeatable mid-air ear-flap that lets rapid
  button presses glide the bunny across the whole screen while losing
  only about two bunny-heights of altitude (tuning constants documented
  in CONTRIBUTING.md), horizontal screen-wrap, 20 collectible carrots (16
  on platforms with escalating score, 4 floating in open air reachable
  only by flying/gliding, 2 golden carrots triggering a 6-second robot
  stun), 2 ground robots + 1 flying robot drone, 3 lives with a
  respawn-and-continue flow instead of an instant game over.
- Fully installable, fully offline-capable Progressive Web App: web
  manifest with a portrait orientation lock, a rotate-device fallback
  overlay, a hand-written precache/cache-first service worker, and
  standalone/fullscreen "game mode" handling.
- Pixel-art sprites for the bunny (including dedicated ear-flapping
  flight frames), the two robot enemy types, carrots, and platforms —
  original art generated via `tools/generate_sprites.py` — plus original
  synthesized placeholder audio (`tools/generate_audio.py`).
- All text — titles, buttons, score tables, and the on-canvas HUD — is
  set in the Sixtyfour Google Font rather than drawn from sprite sheets.
- Ports-and-adapters persistence: a `ScoreRepository`/`SettingsRepository`
  pair backed by localStorage, with a `QueuedScoreRepository` offline-safe
  decorator — score-based ranking, no player-name field.
- **No name-entry screen anywhere.** Initials are collected exactly once,
  after a run ends with a leaderboard-qualifying score, via a
  virtual-keyboard entry screen: a 9×3 grid of every letter, with the
  bunny sprite itself standing in as the cursor (steered with the same
  joystick + jump button used in gameplay).
- Full UI flow: title (with leaderboard), countdown, pause, win/lose,
  initials entry, leaderboard.
- Deployable via `.github/workflows/bombjack-*.yml`: GitHub Pages
  (always-on), plus env/secret-gated AWS (S3 + CloudFront), Cloudflare
  Pages, and Codeberg Pages (free EU host) — see README.md.
