# Contributing to Bomb Boy

## Development workflow

1. **Branch from `main`.** Use a descriptive branch name, e.g.
   `feature/enemy-pathfinding` or `fix/joystick-deadzone`.
2. **Make your changes.** Run these before opening a PR:
   ```bash
   npm run typecheck
   npm run build
   ```
   There's no automated test suite yet (see "Ideas for future work"
   below) — at minimum, run `npm run dev` and click through the change
   in a browser at a phone/iPad portrait viewport size.
3. **Commit** with a clear, descriptive message explaining *why*, not
   just *what*.
4. **Open a pull request** against `main`. Describe what changed and how
   you tested it (a screenshot or short clip is helpful for anything
   visual). Link any related issue.
5. **Address review feedback** as additional commits.
6. Once approved and merged, delete the branch.

Keep pull requests scoped to one change — a bug fix, one new feature,
one balance pass — rather than bundling unrelated changes.

### Project structure

See [DESIGN.md](./DESIGN.md) §1 for the full rationale; in short:

- `src/maze/` — the grid tile model (`Grid.ts`) and the fixed-layout +
  random-breakable-wall arena generator (`arena.ts`).
- `src/entities/` — `Player`, `Enemy`, `Bomb`, `Explosion`, `PowerUp`,
  and the shared `Mover` tile-to-tile slide animation helper.
- `src/engine/` — `GameEngine.ts` (game loop, physics, state machine),
  `difficulty.ts` (the v1 constants table), `scoring.ts` (time
  formatting).
- `src/input/` — the floating joystick + bomb button (pointer events)
  plus a keyboard fallback for development.
- `src/render/` — `Renderer.ts` (canvas drawing, screen shake, particle
  bursts, HUD) and `SpriteSheet.ts` (the sprite/clip animator).
- `src/audio/` — `AudioManager.ts` (SFX + music playback, mute).
- `src/ui/` — DOM overlays (title/name-entry/pause/win/lose/initials/
  leaderboard), `gameMode.ts` (standalone/fullscreen), and
  `orientationGuard.ts` (the portrait-only rotate prompt).
- `src/persistence/` — ports (interfaces) + localStorage adapters for
  the leaderboard and settings, plus the `QueuedScoreRepository`
  offline-safe decorator (see DESIGN.md §7 — this is the layer to
  extend if you add a networked backend later).
- `public/sprites/`, `public/audio/` — game art and sound assets.
- `tools/` — one-off authoring scripts used to generate the initial
  sprites/audio. Not run by the app itself; re-run them (or edit their
  output by hand) if you want to regenerate placeholder content.

## Editing the arena

`src/maze/arena.ts` generates a fresh 13×11 layout each run: indestructible
pillars at fixed positions, breakable walls seeded at ~75% density over
the rest of the interior (except cleared spawn safe-zones). To change
the arena size, density, or spawn layout, edit the constants at the top
of that file and `src/maze/types.ts`'s `COLS`/`ROWS`.

## Editing or replacing sprites

Sprites are plain **PNG sprite sheets + a JSON metadata file**, loaded
at runtime by `src/render/SpriteSheet.ts` — same simple format as the
other game in this repo (`pengo/`). Every frame in this project is
**32×32px with the art filling the frame edge-to-edge** (no padding).

### File format

For each entity (`public/sprites/<name>.png` + `public/sprites/<name>.json`):

- The **PNG** is a horizontal strip of equal-size 32×32 frames, left to
  right, frame `0` first. No padding/margins between frames.
- The **JSON** describes the frame size and named animation clips:
  ```json
  {
    "frameWidth": 32,
    "frameHeight": 32,
    "clips": {
      "walk-down": { "frames": [0, 1, 0, 2], "fps": 7 },
      "idle-down": { "frames": [0], "fps": 1 }
    }
  }
  ```
  - Each clip is a **sequence of frame indices** and an `fps` controlling
    how fast the sequence advances.
  - Clip **names are looked up by the renderer/entities** — see
    `Player.clipName()`/`Enemy.clipName()` in `src/entities/` and
    `Renderer.ts` for exactly which clips each entity needs: the player
    needs `walk-{up,down,left,right}`, `idle-{up,down,left,right}`,
    `shoot`, `jump`, `dying`, `extra-move`; enemies need `walk` and
    `dying`; bombs need `fuse-tick`; explosions need `burst`; power-ups
    and tiles need `idle`.

### Workflow for hand-editing art

1. Open the existing PNG in your editor of choice (pixel-art tools like
   [Aseprite](https://www.aseprite.org/) or
   [Piskel](https://www.piskelapp.com/) make animation frames easiest to
   manage).
2. Edit frames in place, or add new frames to the right-hand end of the
   strip and reference their index in the JSON's `clips`.
3. Keep every frame exactly 32×32px.
4. Save, refresh the dev server — no build step for sprite changes in
   dev (Vite serves `public/` as-is).

`tools/generate_sprites.py` (Python, needs `Pillow`: `pip install
pillow`) generated the initial placeholder art programmatically — re-run
it for a fresh starting point, or use it as a reference for the expected
output shape when building your own pipeline.

## Editing or replacing audio

Placeholder sounds are original synthesized SFX — simple tones/noise
bursts, not modeled on or extracted from any real Bomberman game's
audio (see DESIGN.md §6.2). Each `public/audio/<name>.mp3` can be
swapped for your own `.mp3` file of the same name with no code changes
needed — filenames are listed in `src/audio/AudioManager.ts`. MP3 is
used specifically because Safari/iPadOS doesn't support Ogg Vorbis.

`tools/generate_audio.py` (Python, needs `numpy` and `lameenc`: `pip
install numpy lameenc`) generated the placeholder set via simple
waveform synthesis — no `ffmpeg` dependency required.

## Bumping the service worker cache

`public/sw.js` precaches assets under a versioned cache name
(`CACHE_VERSION`). **Bump that constant whenever you change any cached
asset** during development/deployment — otherwise a returning visitor's
browser may keep serving the stale cached version instead of picking up
the new build.

## Ideas for future work

- Automated tests (none exist yet — `GameEngine`'s physics/AI logic is
  pure enough to unit test without a DOM).
- A `RestScoreRepository` adapter implementing the `ScoreRepository`
  port (DESIGN.md §7), if/when a networked leaderboard backend exists.
- Level progression / multiple arenas / difficulty tiers (explicitly out
  of scope for v1 — see DESIGN.md §9).
- A "hurry up" mechanic when the timer runs low.
