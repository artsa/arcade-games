# Contributing to Carrot Hunter

## Development workflow

1. **Branch from `main`.** Use a descriptive branch name, e.g.
   `feature/robot-pathfinding` or `fix/joystick-deadzone`.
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

- `src/level/` — the fixed platform layout, carrot positions, and enemy
  spawn table (`level.ts`), plus the shared world/platform types
  (`types.ts`).
- `src/entities/` — `Bunny` (the player), `Enemy` (both the ground robot
  and the flying drone), and `Carrot`. Movement/physics itself lives in
  `engine/GameEngine.ts`, not on these classes — they're state plus small
  helpers.
- `src/engine/` — `GameEngine.ts` (the game loop, physics, collision,
  and the full state machine — including the initials virtual keyboard's
  cursor/buffer state), `difficulty.ts` (the v1 constants table, see
  "Tuning the glide mechanic" below), `scoring.ts` (score formatting),
  `keyboardLayout.ts` (the 9×3 initials-keyboard layout, shared with
  `ui/VirtualKeyboard.ts`).
- `src/input/` — the floating joystick + jump button (pointer events)
  plus a keyboard fallback for development.
- `src/render/` — `Renderer.ts` (canvas drawing: platforms, carrots,
  enemies, the bunny, particles, HUD) and `SpriteSheet.ts` (the
  sprite/clip animator).
- `src/audio/` — `AudioManager.ts` (sound effect + music playback, mute).
- `src/ui/` — DOM overlays (title/pause/win/lose/leaderboard),
  `VirtualKeyboard.ts` (the initials entry screen — see DESIGN.md §5.1),
  `gameMode.ts` (standalone/fullscreen handling), and
  `orientationGuard.ts` (the portrait-only rotate prompt).
- `src/persistence/` — ports (interfaces) plus localStorage adapters for
  the leaderboard and settings, plus the `QueuedScoreRepository`
  offline-safe decorator (see DESIGN.md §7 — this is the layer to extend
  if you add a networked backend later). There's no player-name field
  anywhere in here — see "There is no name-entry screen" below.
- `public/sprites/`, `public/audio/` — game art and sound assets.
- `tools/` — one-off authoring scripts used to generate the initial
  sprites/audio. Not run by the app itself; re-run them (or edit their
  output by hand) if you want to regenerate placeholder content.

### There is no name-entry screen — don't add one

This is a deliberate, central design decision (see DESIGN.md §5.1, §9):
`GameEngine`'s state machine has no name-entry state anywhere, and the
settings storage layer only ever stores the mute preference. Initials
are collected exactly once, after a run ends, and only if the score
qualifies for the top 5, via `ui/VirtualKeyboard.ts` — the bunny herself
is the cursor over an on-screen letter grid, driven by the same joystick
and jump button used during gameplay. If you're tempted to add a "what's
your name?" prompt anywhere (for example to personalize a title-screen
greeting), don't — it's an explicit non-goal for this game.

### No text is ever drawn from a sprite sheet

All text in this game — headings, buttons, score tables, and the HUD/
countdown text drawn on the canvas — is set in the **Sixtyfour** Google
Font, loaded via the `<link>` tags in `index.html`'s `<head>` and applied
through CSS `font-family` (for DOM text) or the Canvas 2D `ctx.font`
property (for on-canvas text, see `render/Renderer.ts`). There is no
letter/number sprite sheet in this project, and none should be added —
if you need new on-screen text, style it with this font rather than
drawing bitmap letters.

## Tuning the glide mechanic

`src/engine/difficulty.ts` holds `gravity`, `jumpVelocity` (the ground
takeoff strength), and `flapVelocity` (the weaker mid-air ear-flap
strength) as plain, commented constants — see DESIGN.md §4.2 for the
mechanic itself. The current values are tuned so that tapping the jump
button roughly 6-7 times per second while airborne lets the bunny glide
the full width of the screen while losing only about two bunny-heights
of altitude. To re-tune:

1. Change `flapVelocity` (and/or `gravity`) in `difficulty.ts`.
2. Play-test by holding a horizontal direction and tapping jump rapidly
   and steadily while airborne, watching how much altitude is lost
   crossing the screen.
3. If the bunny climbs instead of gliding, `flapVelocity` is too strong
   relative to `gravity` for the assumed tap rate — a flap that fully
   resets vertical velocity before gravity has pulled it positive again
   will compound into an indefinite climb. If she sinks too fast even
   with rapid tapping, `flapVelocity` is too weak.
4. If you change `gravity`, double-check the normal (non-glide) jump's
   apex height (`jumpVelocity² / (2 × gravity)`) still comfortably clears
   the gaps between platform tiers in `src/level/level.ts`, and that the
   flight-only carrots (§4.3 in DESIGN.md) are still positioned higher
   above their nearest platform than that apex height, so they remain
   reachable only with a flap's assistance.

## Editing the level layout

`src/level/level.ts` holds the fixed platform rects (`PLATFORMS`), the
20 carrot positions (`CARROT_SPOTS`, 2 flagged `gold: true`, 4 floating
in open air as flight-only pickups), and the enemy spawn table
(`ENEMY_SPAWNS`). All three are plain arrays — no level-loading system —
so tweaking the layout is just editing those literals. See "Tuning the
glide mechanic" above for how platform-gap height interacts with the
jump/flap physics constants.

## Editing or replacing sprites

Sprites are plain **PNG sprite sheets + a JSON metadata file**, loaded at
runtime by `src/render/SpriteSheet.ts`. Every gameplay sprite frame is
**32×32px with the art filling the frame edge-to-edge** (no padding).

### File format

For each entity (`public/sprites/<name>.png` + `public/sprites/<name>.json`):

- The **PNG** is a horizontal strip of equal-size frames, left to right,
  frame `0` first. No padding/margins between frames.
- The **JSON** describes the frame size and named animation clips:
  ```json
  {
    "frameWidth": 32,
    "frameHeight": 32,
    "clips": {
      "walk-left": { "frames": [0, 1, 0, 2], "fps": 7 },
      "idle-left": { "frames": [0], "fps": 1 }
    }
  }
  ```
  - Each clip is a **sequence of frame indices** and an `fps` controlling
    how fast the sequence advances.
  - Clip **names are looked up by the renderer/entities** — see
    `Bunny.clipName()`/`Enemy.clipName()` in `src/entities/` and
    `Renderer.ts` for exactly which clips each entity needs: the bunny
    needs `idle-{left,right}`, `walk-{left,right}`, `jump-{left,right}`,
    `flap-{left,right}`, `dying`, `win-pose`; enemies need
    `robot-move`/`robot-frozen` and `drone-move`/`drone-frozen`; ordinary
    carrots need `idle`, golden carrots need `gold`; platforms need
    `idle`.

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

Placeholder sounds are original synthesized sound effects — simple
tones/noise bursts meant as stand-ins, not final audio (see DESIGN.md
§6.2). Each `public/audio/<name>.mp3` can be swapped for your own `.mp3`
file of the same name with no code changes needed — filenames are listed
in `src/audio/AudioManager.ts`. MP3 is used specifically because Safari/
iPadOS doesn't support Ogg Vorbis.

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

- Automated tests (none exist yet — `GameEngine`'s physics/collision
  logic is pure enough to unit test without a DOM).
- A networked score-repository adapter implementing the
  `ScoreRepository` port (DESIGN.md §7), if/when a networked leaderboard
  backend exists.
- Looping waves after a full clear, with escalating enemy count
  (explicitly out of scope for v1 — see DESIGN.md §9).
- More enemy archetypes, or a genuine "hurry up" mechanic.
