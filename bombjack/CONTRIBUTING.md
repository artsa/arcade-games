# Contributing to Blast Jack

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
   in a browser at a phone/iPad landscape viewport size.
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

- `src/level/` — the fixed platform layout, bomb spots, and enemy spawn
  table (`level.ts`), plus shared world/platform types (`types.ts`).
- `src/entities/` — `Jack` (the player), `Enemy` (both Strider and Flyer
  archetypes), and `Bomb`. Movement/physics itself lives in
  `engine/GameEngine.ts`, not on these classes — they're state + small
  helpers, same split as `bomberman/`'s entities.
- `src/engine/` — `GameEngine.ts` (game loop, physics, collision, the
  state machine — including the initials virtual keyboard's cursor/
  buffer state), `difficulty.ts` (the v1 constants table), `scoring.ts`
  (score formatting), `keyboardLayout.ts` (the 9×3 initials-keyboard
  layout, shared with `ui/VirtualKeyboard.ts`).
- `src/input/` — the floating joystick + jump button (pointer events)
  plus a keyboard fallback for development.
- `src/render/` — `Renderer.ts` (canvas drawing: platforms, bombs,
  enemies, Jack, particles, HUD) and `SpriteSheet.ts` (the sprite/clip
  animator, unchanged from `bomberman/`'s).
- `src/audio/` — `AudioManager.ts` (SFX + music playback, mute).
- `src/ui/` — DOM overlays (title/pause/win/lose/leaderboard),
  `VirtualKeyboard.ts` (the initials entry screen — §5.1 DESIGN.md),
  `gameMode.ts` (standalone/fullscreen), and `orientationGuard.ts` (the
  landscape-only rotate prompt).
- `src/persistence/` — ports (interfaces) + localStorage adapters for
  the leaderboard and settings, plus the `QueuedScoreRepository`
  offline-safe decorator (see DESIGN.md §7 — this is the layer to
  extend if you add a networked backend later). Note there's no
  player-name field anywhere in here — see the next section.
- `public/sprites/`, `public/audio/` — game art and sound assets.
- `tools/` — one-off authoring scripts used to generate the initial
  sprites/audio. Not run by the app itself; re-run them (or edit their
  output by hand) if you want to regenerate placeholder content.

### There is no name-entry screen — don't add one

This is the one deliberate mechanic change from `bomberman/` (DESIGN.md
§5.1, §9): `GameEngine`'s state machine has no `nameEntry` state, and
`SettingsRepository` only ever stores the mute preference. Initials are
collected exactly once, after a run ends and only if the score
qualifies for the top 5, via `ui/VirtualKeyboard.ts` — the Jack sprite
itself is the cursor over an on-screen letter grid, driven by the same
joystick + jump button as gameplay. If you're tempted to add a
"what's your name?" prompt anywhere (e.g. to personalize a title-screen
greeting), don't — it's an explicit non-goal for this game.

## Editing the level layout

`src/level/level.ts` holds the fixed platform rects (`PLATFORMS`), the
20 bomb positions (`BOMB_SPOTS`, 2 flagged `gold: true`), and the enemy
spawn table (`ENEMY_SPAWNS`). All three are plain arrays — no
level-loading system — so tweaking the layout is just editing those
literals. Keep in mind Jack's fixed jump apex height (`DIFFICULTY.
jumpVelocity`/`gravity` in `engine/difficulty.ts`) when raising platform
gaps, or some bombs may become unreachable.

## Editing or replacing sprites

Sprites are plain **PNG sprite sheets + a JSON metadata file**, loaded
at runtime by `src/render/SpriteSheet.ts` — identical format to
`bomberman/`'s. Gameplay sprites are **32×32px** frames; the initials
keyboard's letter font (`public/sprites/keyboard-font.png`) uses a
deliberately coarser **16×16px** grid so each glyph reads as visibly
blocky pixels once scaled up (`image-rendering: pixelated`) — see
DESIGN.md §6.1 for why. `public/sprites/jack-cursor.png` is a single
static frame (not a strip) used only as the `<img>` cursor on the
initials keyboard.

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
    `Jack.clipName()`/`Enemy.clipName()` in `src/entities/` and
    `Renderer.ts` for exactly which clips each entity needs: Jack needs
    `idle-{left,right}`, `walk-{left,right}`, `jump-{left,right}`,
    `dying`, `win-pose`; enemies need `strider-move`/`strider-frozen` and
    `flyer-move`/`flyer-frozen`; ordinary bombs need `idle`, gold bombs
    need `gold`; platforms need `idle`.

### Workflow for hand-editing art

1. Open the existing PNG in your editor of choice (pixel-art tools like
   [Aseprite](https://www.aseprite.org/) or
   [Piskel](https://www.piskelapp.com/) make animation frames easiest to
   manage).
2. Edit frames in place, or add new frames to the right-hand end of the
   strip and reference their index in the JSON's `clips`.
3. Keep frame sizes consistent within a sheet (32×32 for gameplay
   sprites, 16×16 for the letter font).
4. Save, refresh the dev server — no build step for sprite changes in
   dev (Vite serves `public/` as-is).

`tools/generate_sprites.py` (Python, needs `Pillow`: `pip install
pillow`) generated the initial placeholder art programmatically — re-run
it for a fresh starting point, or use it as a reference for the expected
output shape when building your own pipeline.

## Editing or replacing audio

Placeholder sounds are original synthesized SFX — simple tones/noise
bursts, not modeled on or extracted from any real Bomb Jack audio (see
DESIGN.md §6.2). Each `public/audio/<name>.mp3` can be swapped for your
own `.mp3` file of the same name with no code changes needed —
filenames are listed in `src/audio/AudioManager.ts`. MP3 is used
specifically because Safari/iPadOS doesn't support Ogg Vorbis.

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
- A `RestScoreRepository` adapter implementing the `ScoreRepository`
  port (DESIGN.md §7), if/when a networked leaderboard backend exists.
- Looping waves after a full clear, with escalating enemy count
  (explicitly out of scope for v1 — see DESIGN.md §9).
- More enemy archetypes, or a genuine "hurry up" mechanic.
