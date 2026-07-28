# Blast Jack — Design Document

Status: **Implemented** (v1 — see [README.md](./README.md) for how to
play/run/deploy, [CONTRIBUTING.md](./CONTRIBUTING.md) for the dev
workflow). This document is kept as a record of the design decisions
behind the implementation; it may drift from the code over time — the
code is the source of truth for exact behavior.

A single-page, installable PWA reimplementation of the classic
platform-hopping bomb-collecting arcade formula (Tehkan's 1984 *Bomb
Jack*): one screen full of platforms, a floaty fixed-arc jump you can
steer mid-air, bombs to collect in sequence, and patrol enemies to
dodge. Built to reuse this repo's existing conventions — see
`bomberman/` (Bomb Boy) — for the tech stack, project layout, sprite/
audio format, PWA plumbing, persistence pattern, and deploy workflows.

## 1. Tech stack & project layout

Identical stack and conventions to `bomberman/`, so this project stays
copy-paste-consistent for whoever builds the next game in this repo:

- **Stack:** Vite + TypeScript 7 on Node 24, rendering via HTML5 Canvas
  2D. No UI framework — the HUD and the game world are drawn on the
  canvas; the handful of DOM overlays (title, pause, initials entry,
  game over, leaderboard) are plain elements styled with plain CSS,
  wired up with vanilla TypeScript/DOM APIs.
- **No backend.** Fully static SPA, deployable to any static host, fully
  playable offline once installed (§3).
- **Repo layout:**
  ```
  /bombjack/
    README.md            how to play, how to run, how to deploy this game
    CONTRIBUTING.md       dev workflow for this game
    DESIGN.md             this document
    CHANGELOG.md
    package.json
    vite.config.ts
    tsconfig.json
    index.html
    src/
      main.ts             composition root
      engine/             GameEngine (state machine + tick loop), difficulty, scoring
      level/              Platform layout + fixed-arena definition (§4.1)
      entities/           Jack (player), Enemy, Bomb, physics helper
      input/              joystick + jump-button + keyboard input handling
      render/             Canvas renderer + sprite-sheet loader (same loader as bomberman/)
      audio/              AudioManager (SFX + music + mute)
      ui/                 title/pause/win/lose/leaderboard screens + the initials
                          virtual keyboard (§5.1), gameMode, orientationGuard
      persistence/        ports + localStorage adapters + offline queue (§7)
      sw-register.ts       service worker registration
    public/
      sprites/            pixel-art sheets (PNG) + animation metadata (JSON), icons,
                          the 8-bit letter-font sheet used by the initials keyboard
      audio/              compressed placeholder sound files
      manifest.webmanifest
      sw.js               hand-written precache/cache-first service worker
    tools/
      generate_sprites.py, generate_audio.py   one-off authoring scripts
  ```
- `/README.md` (repo root) is updated with a row linking to this game.

### 1.1 Naming

The user-facing brand is **"Blast Jack"** — used in the manifest `name`,
the HUD, and this game's `README.md` title — to avoid using Tehkan/
Tecmo's registered **"Bomb Jack"** trademark for the in-app/store-facing
name (the same reasoning `bomberman/` applied to avoid Konami's
"Bomberman" trademark). The folder itself stays `bombjack/` (an internal
working name, not shown to players); the player character is referred to
as **Jack** throughout the code and UI.

## 2. Target platform & layout

- **Primary target:** phone and iPad, **landscape orientation only**,
  touch input. Also playable on desktop with a keyboard for development.
- **Deliberate deviation from `bomberman/`'s portrait lock:** Bomb Jack's
  defining trait is a wide screen of platforms spread across the full
  width, with horizontal screen-wrap — a portrait layout would cramp the
  platform layout into an unplayably narrow strip. `manifest.webmanifest`
  sets `"orientation": "landscape"`, and `orientationGuard.ts` shows a
  full-viewport "rotate your device" overlay whenever
  `window.matchMedia('(orientation: portrait)')` matches (the inverse
  condition of `bomberman/`'s guard). Gameplay is paused while the
  overlay is up.
- **Layout:** same full-bleed-canvas convention as `bomberman/` — the
  canvas fills the entire viewport, HUD (score, lives, bomb progress) is
  drawn directly on the canvas, and the joystick (bottom-left, left/right
  only — no vertical axis needed since jumping has its own button) and
  jump button (bottom-right) float as semi-transparent DOM overlays on
  top of it. A small floating pause icon (top-right) is the only other
  persistent DOM control.
- **Canvas scaling:** the world is simulated in a fixed virtual
  resolution (`WORLD_W × WORLD_H`, §4.1) and letterboxed to fit the
  viewport at the largest integer-friendly scale that preserves aspect
  ratio (device-pixel-ratio aware, `image-rendering: pixelated`),
  recalculated on resize/orientation change — the same idea as
  `bomberman/`'s tile-size fit, generalized from a tile grid to a
  continuous pixel world.
- **"Game mode":** identical mechanism to `bomberman/` — installable Web
  App Manifest (`display: "standalone"`) plus a Fullscreen API fallback
  on first tap (`ui/gameMode.ts`, reused verbatim).

### 2.1 Controls

| Input | Action |
|---|---|
| Joystick (touch, bottom-left, floating over canvas; horizontal axis only) | Move left/right, and steers Jack's arc while airborne |
| Jump button (touch, bottom-right, floating over canvas) | Jump (only while grounded — no double jump, §4.2) |
| Arrow keys / A-D (keyboard) | Move left/right |
| Space (keyboard) | Jump |
| Pause icon (top-right, floating) | Opens pause overlay |
| Same joystick + jump button (initials entry screen) | Move the Jack cursor around the letter grid / pick the highlighted letter — §5.1 |

Controls are implemented with pointer events, exactly like
`bomberman/`'s `InputController`, minus the vertical joystick axis
(unused here — the *y*-axis reads at all times but the engine only ever
consumes `dx`).

### 2.2 Design priorities

Same three priorities as `bomberman/`, applied to this game's mechanics:

- **Simplicity** — one fixed platform layout, one difficulty tier (a
  constants table, not a tier system), a single playthrough per run
  (collect every bomb or run out of lives) rather than looping waves.
- **Graphical finesse within that simplicity** — screen shake on life
  loss, a screen-wide color pulse + particle burst when the gold bomb is
  grabbed, floating "+points" text on every pickup, and a squash-and-
  stretch on Jack's jump arc — all still plain Canvas 2D primitives and
  sprite frames.
- **Fast start time** — no framework, small sprite sheets, a precaching
  service worker, no blocking preloads before the title screen renders.

## 3. Offline & installability

Identical approach to `bomberman/`: `manifest.webmanifest` (`display:
"standalone"`, `orientation: "landscape"`, icons at 180/192/512), a
hand-written `public/sw.js` (precache-on-install, cache-first fetch,
stale-cache cleanup on activate — no Workbox), and `src/sw-register.ts`
registering it on load. Fully playable offline after the first visit.

## 4. Core mechanics

### 4.1 World & platforms (fixed layout, one difficulty tier for v1)

- The world is simulated in a fixed virtual resolution, **320×180**
  pixel units (16:9, matching the landscape-only lock), letterboxed to
  fit any real viewport.
- **10 fixed one-way platforms** at staggered heights (a "wedding cake"
  arrangement typical of the genre: a wide platform along the floor, then
  progressively narrower platforms stepping up on alternating sides,
  plus two short floating platforms near the top) — defined as plain
  `{x, y, width}` rects in `level/level.ts`, the same "just a constants
  table, not a level-loading system" choice `bomberman/` made for its
  arena.
- **One-way collision:** a platform is only solid when Jack is moving
  downward and his feet are at or above the platform's surface that
  frame — he can freely jump up through a platform from below and land
  on top of it, matching the genre's platform feel.
- **Horizontal screen-wrap:** walking (or flying, for enemies) off the
  left edge reappears on the right and vice versa; there are no side
  walls.
- **Spawns:** Jack starts centered on the floor platform. Enemies spawn
  spread across the mid-height platforms.
- Because the layout is fixed (no per-run randomization, unlike
  `bomberman/`'s arena), every run plays the identical platform shape —
  intentional, since the genre's replay value comes from enemy/bomb
  positioning and player skill, not maze variety.

### 4.2 Jack's movement — fixed-arc jump, steerable mid-air

This is the genre's signature mechanic, carried over faithfully:

- Jack accelerates left/right up to a max ground speed while grounded.
- Pressing jump while grounded launches Jack upward at a **fixed initial
  velocity** — the jump's height and total airtime are therefore always
  the same, **there is no variable jump height and no double jump**.
- **While airborne, horizontal input still fully steers Jack** (same
  acceleration/max-speed as on the ground) — only gravity affects
  vertical velocity once airborne. This is what makes the genre's
  jump feel different from a typical platformer: you commit to a fixed
  arc but can freely redirect where it lands.
- Landing on any platform (or the floor) resets to grounded state,
  enabling the next jump.

### 4.3 Bombs & scoring

- **20 bombs** are placed at fixed positions across the platforms (on
  top of platform surfaces), collected by touching them, in whatever
  order the player reaches them.
- **18 are ordinary bombs:** each renders identically (a simple
  blue-flame idle/sparkle clip) and scores `100 + 20 × (ordinary bombs
  already collected this run)`, capped at `500` — so early pickups are
  cheap and the streak pays off more as the level clears out.
- **2 are gold bombs**, at fixed positions on the level (not randomized,
  and not tied to pickup order) — rendered with a distinct glowing gold
  clip from the start, so the player can see and route toward them.
  Collecting one is worth a flat `1000`-point bonus and triggers a
  **6-second enemy freeze**: every currently-alive enemy stops moving
  and its sprite swaps to a stunned look; touching a frozen enemy
  removes it and adds `300` bonus points instead of costing a life.
  Enemies not touched during the freeze simply resume their normal
  patrol once it ends.
- **Win condition:** all 20 bombs are collected. There is no timer
  (unlike `bomberman/`) and no "hurry up" mechanic — the genre's
  original pace is score-and-survival, not a countdown.

### 4.4 Enemies & lives

- **3 lives.** Touching a live (non-frozen) enemy costs a life: Jack
  respawns at the level's start position with a brief (1.5s) flicker of
  invulnerability, and play continues with all remaining bombs, enemy
  positions, and score untouched. Losing the third life ends the run
  (`lose` state).
- **Two enemy archetypes**, matching the original's mix of ground and
  air threats without needing a full pathfinding system:
  - **Strider** — patrols back and forth along one platform's width,
    reversing at the platform's edges (or the level's own edges, for the
    floor platform).
  - **Flyer** — floats in a gentle sine-wave path across the full level
    height and width, ignoring platform collision (it visually passes
    over/through them), wrapping at the screen edges like Jack does.
- **3 enemies to start** (2 Striders + 1 Flyer) — a single difficulty
  tier for v1, tuned via `engine/difficulty.ts`'s constants, the same
  "no tier system" choice `bomberman/` made.

## 5. Game flow / screens

1. **Title screen:** game title, "Tap to Play" (also triggers the
   Fullscreen API fallback), top-5 leaderboard, brief control hint, and
   — if not already running standalone — a one-time dismissible "Add to
   Home Screen" hint.
2. **Countdown ("Ready?"):** a brief 3-2-1 freeze before enemies and
   physics start.
3. **Gameplay screen:** full-bleed canvas. HUD (score, lives, bombs
   remaining) is drawn on the canvas itself; joystick, jump button, and
   the pause icon float on top of it (§2).
4. **Pause overlay:** Resume / Restart / Mute Toggle / Quit to Title.
5. **Win screen** (all bombs collected): final score shown.
6. **Game over screen** (lives exhausted): final score shown.
7. **Initials entry** (only shown when the run's score makes the top 5)
   — §5.1.
8. **Leaderboard:** shown after initials entry (or directly from the
   title screen), top 5 scores with initials.

### 5.1 Initials entry — no name-entry screen, ever

This is the one deliberate flow change from `bomberman/`, per this
project's brief:

- **There is no name-entry screen anywhere in the app** — not on first
  run, not ever. `GameEngine`'s state machine has no `nameEntry` state
  at all (`bomberman/`'s `GameEngine` has `title → nameEntry →
  countdown → …`; this one goes straight `title → countdown → …`). No
  player name is asked for or stored; `SettingsRepository` here only
  ever holds the mute preference.
- Initials are captured **exactly once, after a run ends**, and only
  when the run's score would make the top 5 — same qualifying-score gate
  as `bomberman/`'s clear-time gate, just compared as "higher is
  better" instead of "faster is better".
- **The entry mechanism itself is new:** instead of an up/down
  letter-cycling wheel, the screen shows a **9×3 grid of every letter
  A–Z plus a DEL tile**, laid out in an 8-bit pixel font (§6.1), and
  **the Jack sprite itself is the cursor** — the same character the
  player just finished platforming with. The joystick/arrow keys move
  Jack one grid cell at a time (wrapping at the grid's edges, Pac-Man-
  tunnel style); the jump button/Space "picks" whichever letter Jack is
  currently standing on, appending it to the 3-letter slot display (or,
  on the DEL tile, erasing the last picked letter). The screen advances
  to the leaderboard automatically once all 3 slots are filled.
- This reuses the exact same input model as gameplay (steer + a single
  action button) instead of introducing a distinct up/down/confirm
  scheme, so the transition from "just finished platforming" to
  "picking your initials by moving Jack around" feels continuous rather
  than like a different, more old-fashioned UI bolted on.
- Implementation: `ui/VirtualKeyboard.ts` owns the DOM grid (27 absolutely-
  laid-out cells, each showing one glyph from the 8-bit letter-font
  sprite sheet via CSS `background-position`) and animates the cursor
  `<img>` (Jack's idle sprite frame) to the selected cell's position with
  a short CSS transition, so the cursor visibly *hops* cell to cell
  rather than snapping. `GameEngine` owns the actual state (`keyboardCursor:
  {row, col}`, `initialsBuffer: string[]`) — `VirtualKeyboard` is a pure
  view over it, same "engine owns state, UI syncs to it" split
  `bomberman/`'s `UIController` uses throughout.

## 6. Visual & audio style

### 6.1 Visual — 32×32 pixel-art sprites, edge-to-edge, plus an 8-bit letter font

- Same sprite-sheet format as `bomberman/`: one PNG strip + one JSON
  clip-metadata file per entity, loaded by the same `render/
  SpriteSheet.ts` (copied verbatim — no format changes needed). Frames
  are **32×32px**, art filling the frame edge-to-edge.
- **Required clips:** Jack needs `idle-{left,right}`, `walk-{left,right}`,
  `jump-{left,right}`, `dying`, `win-pose`; enemies need `<kind>-move`
  and `<kind>-frozen` for both Striders and Flyers (frozen used during
  the freeze window, §4.3); ordinary bombs get one blue-flame idle/
  sparkle clip, gold bombs a separate glowing gold clip; platforms get a
  static `idle` tile clip.
- **The initials keyboard's letters are their own sprite sheet**
  (`public/sprites/keyboard-font.png` + `.json`): 27 frames (A–Z + a DEL
  glyph) at a **16×16** chunky pixel-grid resolution — deliberately
  coarser than the 32×32 gameplay sprites so each letterform reads as
  visibly blocky "8-bit" pixels once scaled up by the browser with
  `image-rendering: pixelated` to the on-screen cell size, rather than
  looking like a normal anti-aliased font. This is the concrete answer to
  the "letters must be in 8-bit style" requirement: real chunky-pixel
  glyphs, not a monospace font pretending to be retro.
- **Original pixel art**, generated programmatically
  (`tools/generate_sprites.py`), not extracted from or modeled on any
  real Bomb Jack assets — avoiding any copyright/trademark concern with
  Tehkan/Tecmo's original.
- **Juice:** a brief squash on landing, a small particle sparkle on every
  bomb pickup (color matching that bomb's tier), a screen-wide gold pulse
  + particle burst on the gold bomb, and a short invulnerability flicker
  on respawn after a life loss.

### 6.2 Audio

Same approach as `bomberman/`: SFX + background music + mute toggle,
persisted via `SettingsRepository`; **original synthesized placeholder
audio** (`tools/generate_audio.py`, numpy + `lameenc`, no ffmpeg
dependency) — simple tones/noise bursts, not modeled on any real Bomb
Jack audio. MP3 format for Safari/iPadOS compatibility.

**File list** (`public/audio/`): `bomb_pickup`, `gold_bomb`,
`enemy_frozen`, `enemy_defeated`, `jump`, `life_lost`, `round_clear`,
`game_over`, `keyboard_move`, `keyboard_pick`, `background` (looping).

## 7. Persistence — ports & adapters

Same pattern as `bomberman/`, adapted for score-based (not time-based)
ranking and with no player-name field at all (since there's no name
entry, §5.1):

- **Port** — `src/persistence/scoreRepository.ts`:
  ```ts
  interface ScoreEntry { initials: string; score: number; achievedAt: string; }

  interface ScoreRepository {
    getTopScores(limit: number): Promise<ScoreEntry[]>;
    submitScore(entry: ScoreEntry): Promise<void>;
  }
  ```
- **Adapter (v1)** — `localStorageScoreRepository.ts`: reads/writes a
  JSON blob under one localStorage key, sorted descending by score and
  truncated to the top 5.
- **`QueuedScoreRepository` decorator** — identical offline-safe queueing
  behavior to `bomberman/`'s (append-then-flush, first failure stops
  that pass and leaves the remainder queued), so a networked
  `RestScoreRepository` could be introduced later with zero game-code
  changes.
- **`SettingsRepository`** — same port/adapter shape, but stores **only**
  the mute preference (no `playerName`, since no name is ever collected).
- `main.ts` composes the adapters and injects the ports into
  `GameEngine`/UI, exactly like `bomberman/`.

## 8. Deployment

Identical to `bomberman/`: `vite build` produces a static bundle,
deployable anywhere. `bombjack/README.md` documents the same four
targets, automated via `.github/workflows/bombjack-*.yml` (copied from
`bomberman-*.yml` and re-pointed at this game's folder/project name):
GitHub Pages (primary, always-on, no secrets needed), AWS (S3 +
CloudFront, secret-gated), Cloudflare Pages (secret-gated), Codeberg
Pages (free EU host, token-gated). Same action versions/runner
(`ubuntu-24.04`, `actions/checkout@v7`, `actions/setup-node@v7` on Node
24, etc.) as `bomberman/`'s workflows, for consistency across this repo.

## 9. Non-goals (explicitly out of scope for v1)

- Local or online multiplayer.
- Level progression / multiple platform layouts / looping waves after a
  full clear (one fixed layout, one playthrough per run, per the scoping
  decision — matches `bomberman/`'s equivalent non-goal).
- A "hurry up" / timer mechanic (the genre's original pace has none).
- Any audio or art derived from or modeled on the real Bomb Jack's
  actual assets (see §6.1, §6.2).
- A name-entry screen of any kind, at any point (see §5.1 — this is the
  central, deliberate change from `bomberman/` for this game).

## 10. Open implementation risks / things to validate during build

- Touch joystick (horizontal-only) + jump-button responsiveness on real
  phone/iPad Safari and Chrome — validated here via desktop browser
  touch emulation and pointer-event logic review; real-device testing
  isn't available in this environment.
- The fixed platform layout needs a quick sanity check that every bomb
  is actually reachable given Jack's fixed jump arc (jump height/airtime
  vs. the vertical gap between staggered platforms) — tuned via
  `engine/difficulty.ts`'s physics constants rather than exhaustively
  playtested.
- Service worker cache-versioning needs to be bumped on every asset
  change during development, or a stale cache will mask new builds —
  documented in CONTRIBUTING.md.
- Balancing enemy patrol speed/Flyer sine-wave amplitude against Jack's
  jump arc for actual played difficulty is approximate for v1.
