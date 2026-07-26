# Changelog

All notable changes to the Pengo game are documented here. Format loosely
follows [Keep a Changelog](https://keepachangelog.com/).

## [Unreleased] — second follow-up

Changes made after [PR #2](https://github.com/artsa/arcade-games/pull/2) was approved and merged.

### Changed

- **Reverted the D-pad back to a joystick.** The 4-button D-pad (added in
  the previous round) didn't feel as good in practice as the original
  virtual analog joystick, so it's gone — same drag-and-snap joystick as
  the very first release.
- **Joystick and action button are now half their previous size.** They
  were oversized on every viewport, most visibly on a desktop browser
  window (their `vw`-based sizing is computed against the full viewport
  width, not the letterboxed `#screen` container they sit in, so a wide
  desktop window made them huge) but noticeably large on iPad too. Sizing
  intentionally stays `vw`/`vh`-based rather than switching to fixed
  pixels — just halved.
- **The outer wall border is now a thin fixed 8px strip** instead of a
  full tile's width — frees up canvas space for the actual 13×15 play
  field to render larger. The wall-vibrate flash and stun sound when
  pushing against it are unchanged.
- **Latent egg blocks are now genuinely invisible after the initial
  hatch.** Previously they kept rendering with the distinct "egg" sprite
  forever once revealed; now they render as plain ice again after the
  `hatching` phase ends, same as the original arcade (you can't tell
  which blocks still hold an egg once the initial blink is over).
- **Sno-Bees are now pushed by a sliding block, not destroyed on
  contact.** A Sno-Bee caught in a block's slide path rides along with
  it (visibly, at the same speed) and is only squashed once the block
  reaches its final resting tile — scoring is awarded at that moment,
  not on first contact. Multiple Sno-Bees lined up in one push all ride
  together and are squashed as one multi-kill. The stunned-walkover kill
  is unchanged (same death animation, per your call to keep one visual
  for both).
- **Round-clear banner now waits ~1s after the board is fully settled.**
  Once every enemy/egg condition is met *and* every in-flight death
  animation has finished, the engine pauses briefly before showing the
  score breakdown, instead of popping it up the instant the last kill
  registers.

### Added

- **Sno-Bee proximity homing.** Within a Chebyshev distance of 2 tiles
  (`max(|dx|, |dy|) ≤ 2`) of Pengo, a Sno-Bee always paths toward Pengo
  regardless of the round's random chase chance, reverting to normal
  wander/chase-probability behavior once it drifts back out past that
  radius. Layers on top of the existing per-round chase probability
  rather than replacing it.

See [DESIGN.md](./DESIGN.md) for the full design rationale.

## [0.2.0]

Changes made after the initial implementation ([PR #1](https://github.com/artsa/arcade-games/pull/1)) was approved and merged — see [PR #2](https://github.com/artsa/arcade-games/pull/2).

### Changed

- **Round-start sequence.** Rounds now open with a scripted intro instead
  of dropping the player straight into play:
  1. `curtain` — a top-to-bottom wipe reveals the true board (floor gaps
     and diamonds) while a level-start music cue plays. Fully frozen.
  2. `hatching` — egg-bearing ice blocks blink to show they hold an egg.
     The player **can move** during this phase, but the push/crush
     button has no effect yet and there's nothing to collide with. At
     the end, eggs flagged to hatch immediately spawn as Sno-Bees; the
     rest quietly stop blinking (still latent internally).
  3. `fanfare` — a "get ready" jingle plays; the game is fully frozen.
  4. `playing` — normal gameplay begins. The round-elapsed clock (feeding
     the 60s time bonus and the 2-minute Blob timer) starts here, not at
     the top of `curtain`, so the ~4.5s intro doesn't eat into it.
- **Controls: joystick replaced with a 4-button D-pad.** Smaller
  footprint than the original virtual analog joystick, and reads more
  clearly as discrete up/down/left/right presses.
- **Pause button moved into the HUD bar** (top), out of an overlay
  floating on top of the canvas — the maze now fills the full stage
  width with nothing drawn over it.
- **Lives shown as a row of Pengo icons** instead of a bare numeric
  count (capped with a `×N` fallback if it ever grows past a handful,
  thanks to the repeatable extra-life bonus below).
- **Extra life bonus is now repeatable** — awarded every 30,000 points
  (30,000; 60,000; 90,000; …) instead of once at a fixed 20,000-point
  threshold.
- **"Add to Home Screen" tip is now title-screen-only.** Previously a
  CSS specificity bug (`.home-screen-hint { display: flex }` beat the
  native `[hidden]` behavior) kept it visible on every screen regardless
  of the `hidden` attribute; both the visibility logic and the CSS bug
  are fixed.
- **Round-clear condition clarified** (behavior unchanged, now stated
  explicitly in DESIGN.md): a round only ends once every Sno-Bee/Blob is
  dead *and* every egg has been resolved — hatched-then-killed, or
  crushed outright before it ever hatched.

### Added

- **Death animations** for Pengo, Sno-Bees/Blobs, and eggs — a couple of
  frames (burst/stumble) play at the point of destruction instead of the
  sprite just vanishing. Pengo's own death animation now holds the
  actual respawn (or game-over transition) back until it finishes.
- **Floating score popups** — a "+400"-style number rises and fades at
  the location of every scoring kill (multi-kill crushes, stunned
  walk-overs), egg crush, and diamond-line bonus.
- **Offline-safe score submission queue** (`QueuedScoreRepository`): a
  decorator around `ScoreRepository` that durably queues submissions in
  localStorage and flushes them against the wrapped repository, retrying
  on the next submission or when the browser comes back online. The
  localStorage adapter itself never fails, so this is inert for now —
  it's there so a future REST-backed adapter can go offline without
  losing a score, with no call-site changes needed.
- New placeholder audio cues: `level_start_music.mp3` (curtain phase),
  `round_start_fanfare.mp3` (fanfare phase).
- New sprite frames/clips: `death` clip on `pengo.png`, `snobee.png`,
  `blob.png`, and `egg.png`.

### Fixed

- `.home-screen-hint[hidden]` now actually hides the element (see above).

See [DESIGN.md](./DESIGN.md) for the full design rationale behind each
of these, and [README.md](./README.md) / [CONTRIBUTING.md](./CONTRIBUTING.md)
for how to play, run, and develop the game.

## [0.1.0] — initial release

Initial playable implementation — see [PR #1](https://github.com/artsa/arcade-games/pull/1).

- Vite + TypeScript + Canvas 2D SPA, no UI framework.
- Portrait layout for iPad, touch controls, keyboard fallback for dev.
- Core mechanics: tile-based movement, ice/diamond block slide-and-crush
  physics, wall-vibrate stun, Sno-Bee AI with egg-hatch replacement,
  Blob transformation (2-minute timer and lone-survivor rules), diamond
  line bonus, round-clear time bonus.
- Scoring: exponential multi-kill table (400/1,600/3,200/6,400), egg
  crush (500), stunned walk-over (100), diamond bonus (5,000/10,000).
- 16 hand-authored fixed maps (13×15 interior + implicit wall border),
  looping endlessly with scaling difficulty tiers.
- 8-bit pixel-art sprite sheets and placeholder synthesized audio
  (original compositions — not the copyrighted arcade audio).
- Ports-and-adapters persistence (`ScoreRepository`/`SettingsRepository`)
  backed by localStorage.
- Standalone "game mode" (web manifest) with a Fullscreen API fallback.
- Full UI flow: title, pause, round-clear banner, intermission,
  game-over, each with a high-score table.
