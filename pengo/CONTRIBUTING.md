# Contributing to Pengo

## Development workflow

1. **Branch from `main`.** Use a descriptive branch name, e.g.
   `feature/blob-corner-animation` or `fix/joystick-deadzone`.
2. **Make your changes.** Run these before opening a PR:
   ```bash
   npm run typecheck
   npm run build
   ```
   There's no automated test suite yet (see "Ideas for future work"
   below if you'd like to add one) — at minimum, run `npm run dev` and
   click through the change in a browser.
3. **Commit** with a clear, descriptive message explaining *why*, not
   just *what*.
4. **Open a pull request** against `main`. Describe what changed and how
   you tested it (a screenshot or short clip is helpful for anything
   visual). Link any related issue.
5. **Address review feedback** as additional commits — no need to
   force-push/rebase mid-review unless asked.
6. Once approved, the PR is merged (squash or merge, per whoever's
   merging it — this repo doesn't mandate one). Delete the branch after
   merge.

Keep pull requests scoped to one change — a bug fix, one new feature, one
balance pass — rather than bundling unrelated changes, so they're easier
to review and revert independently if needed.

### Project structure

See [DESIGN.md](./DESIGN.md) §1 for the full rationale; in short:

- `src/maze/` — the fixed per-round map data model and loader (grid size,
  tile codes) and `Grid.ts` (the mutable runtime board).
- `src/entities/` — Pengo, enemies (Sno-Bee/Blob), and the shared `Mover`
  tile-to-tile animation helper.
- `src/engine/` — `GameEngine.ts` (the game loop, physics, and state
  machine), `scoring.ts`, `difficulty.ts`.
- `src/input/` — keyboard + virtual joystick/button handling.
- `src/audio/` — sound playback.
- `src/render/` — canvas drawing and the sprite sheet animator.
- `src/ui/` — DOM overlays (title/pause/game-over/intermission), HUD,
  and "game mode" (fullscreen/standalone) handling.
- `src/persistence/` — ports (interfaces) + localStorage adapters for
  scores and settings (see DESIGN.md §7 for the ports-and-adapters
  rationale — this is the layer to extend if you add a backend later).
- `public/maps/round-NN.json` — the 16 round layouts (see below).
- `public/sprites/`, `public/audio/` — game art and sound assets (see
  below).
- `tools/` — one-off authoring scripts used to generate the initial maps/
  sprites/audio. Not run by the app itself; re-run them (or edit their
  output by hand) if you want to regenerate placeholder content.

## Editing the maps

Each round is a plain JSON file at `public/maps/round-NN.json` — a 13×15
grid of tile codes (`0`=floor, `1`=ice, `2`=egg-bearing ice, `3`=diamond),
plus `playerStart`, `eggs` (which egg tiles hatch immediately vs. stay
latent), and `diamonds` (redundant with the tile grid, kept for
convenience). Edit these directly by hand — no build step needed, just
reload the dev server. `tools/generate-maps.mjs` is the script that
produced the initial set, if you want a fresh starting point to edit from
instead of hand-authoring a layout from scratch.

## Editing or replacing sprites

Sprites are plain **PNG sprite sheets + a JSON metadata file**, loaded at
runtime by `src/render/SpriteSheet.ts`. The format is intentionally
simple and editable in **any image editor** — pixel-art-focused tools
like [Aseprite](https://www.aseprite.org/) (paid) or
[Piskel](https://www.piskelapp.com/) (free, browser-based) make animation
frames easiest to manage, but plain GIMP/Photoshop/Krita/etc. work fine
too since it's just a flat grid of same-size frames.

### File format

For each entity (`public/sprites/<name>.png` + `public/sprites/<name>.json`):

- The **PNG** is a horizontal strip of equal-size frames, left to right,
  frame `0` first. No padding/margins between frames.
- The **JSON** describes the frame size and named animation clips:
  ```json
  {
    "frameWidth": 16,
    "frameHeight": 16,
    "clips": {
      "walk-down": { "frames": [0, 1, 2, 1], "fps": 7 },
      "idle-down": { "frames": [1], "fps": 1 }
    }
  }
  ```
  - `frameWidth`/`frameHeight` in pixels — must evenly divide the PNG's
    width (the loader derives the frame count from
    `image.width / frameWidth`).
  - Each clip is a **sequence of frame indices** (frames can repeat or
    appear in any order, e.g. a walk cycle bouncing back and forth) and
    an `fps` controlling how fast the sequence advances.
  - Clip **names are looked up by the renderer** — see
    `src/render/Renderer.ts` for exactly which clip names each entity
    needs (e.g. Pengo needs `walk-{up,down,left,right}` and
    `idle-{up,down,left,right}`; Sno-Bees need `fly` and `stunned`; ice/
    diamond/egg tiles just need `idle`). Adding a *new* clip your code
    doesn't reference yet is harmless — it just won't be used until
    something calls for it.

### Workflow for hand-editing art

1. Open the existing PNG in your editor of choice at a high zoom level
   (they're small — 16×16px per frame by default).
2. Edit frames in place, or add new frames to the right-hand end of the
   strip and reference their index in the JSON's `clips`.
3. Keep every frame the exact same pixel size as `frameWidth`×
   `frameHeight` — the sheet is a uniform grid, not a packed atlas.
4. Save, refresh the dev server — no build step for sprite changes in
   dev (Vite serves `public/` as-is).
5. If you resize the base frame dimensions, update `frameWidth`/
   `frameHeight` in the JSON to match.

`tools/generate_sprites.py` (Python, needs `Pillow`: `pip install pillow`)
is the script that generated the initial placeholder art — re-run it for
a fresh starting point, or use it as a reference for the expected output
shape when building your own generator/pipeline.

## Editing or replacing audio

Placeholder sounds are original synthesized SFX (see DESIGN.md §6.2 for
why — the arcade original's audio is still under copyright and isn't
used here). Each `public/audio/<name>.mp3` can be swapped for your own
`.mp3` file of the same name with no code changes needed — filenames are
listed in `src/audio/AudioManager.ts`. MP3 is used specifically because
Safari/iPadOS doesn't support Ogg Vorbis.

`tools/generate_audio.py` (Python, needs `numpy` and `lameenc`:
`pip install numpy lameenc`) generated the placeholder set via simple
waveform synthesis — no `ffmpeg` dependency required.

## Ideas for future work

- Automated tests (none exist yet — a good first contribution would be
  unit tests for `GameEngine`'s scoring/physics logic, which is pure
  enough to test without a DOM).
- A `RestScoreRepository` adapter implementing the `ScoreRepository` port
  (DESIGN.md §7), if/when a backend exists.
- Authentic reproductions of the original 16 arcade maze layouts, if
  someone has verified source data (see DESIGN.md §3.7).
- More elaborate intermission animations.
