# Bomb Boy — Design Document

Status: **Implemented** (v1 — see [README.md](./README.md) for how to
play/run/deploy, [CONTRIBUTING.md](./CONTRIBUTING.md) for the dev
workflow). This document is kept as a record of the design decisions
behind the implementation; it may drift from the code over time — the
code is the source of truth for exact behavior.

A single-page, installable PWA reimplementation of the classic
grid-based bomb-and-blast arcade formula, built to be played one-handed
on a phone or two-handed on an iPad in **portrait orientation only**,
with a floating virtual joystick and bomb button overlaid directly on
top of the game canvas so the play field itself fills the whole screen.

This document reflects the decisions made in a 19-question clarification
round (plus follow-up feedback) and is the basis for the implementation
below.

## 1. Tech stack & project layout

- **Stack:** Vite + TypeScript 7 (the newer native/Go-based compiler) on
  Node 24, rendering via HTML5 Canvas 2D.
- **No UI framework** — same convention as this repo's other game,
  `pengo/`: no React/Vue/Svelte/Angular, no component library. The HUD is
  drawn directly on the canvas (see §2); the handful of DOM overlays
  (title, pause, initials entry, game over) are plain elements styled
  with plain CSS, wired up with vanilla TypeScript/DOM APIs. This keeps
  the dependency footprint to just Vite + TypeScript, in service of the
  fast-start-time goal (§2.2) and to stay copy-paste-able for future
  games in this repo.
- **No backend.** Fully static SPA — plain HTML/CSS/JS/image/audio assets
  after build — deployable to any static host, and fully playable
  offline once installed (§3, §7).
- **Repo layout:**
  ```
  /                       repo root
    README.md             index of games in this repo
    /pengo/                the other game in this repo
    /bomberman/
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
        maze/               Grid model + fixed-arena generator (§3.1)
        entities/           Player, Enemy, Bomb, Explosion, PowerUp, Mover (tile-slide helper)
        input/               joystick + bomb-button + keyboard input handling
        render/              Canvas renderer + sprite-sheet loader
        audio/               AudioManager (SFX + music + mute)
        ui/                  title/pause/initials-entry/game-over screens, gameMode, orientationGuard
        persistence/         ports + localStorage adapters + offline queue (§7)
        sw-register.ts       service worker registration
      public/
        sprites/            32×32 pixel-art sheets (PNG) + animation metadata (JSON), icons
        audio/              compressed placeholder sound files (see §6.2)
        manifest.webmanifest
        sw.js               hand-written precache/cache-first service worker (§3)
      tools/
        generate_sprites.py, generate_audio.py   one-off authoring scripts (see CONTRIBUTING.md)
  ```
- `/README.md` (repo root) is updated with a row linking to this game.

### 1.1 Naming

The user-facing brand is **"Bomb Boy"** — used in the manifest `name`,
the HUD, and this game's `README.md` title — to avoid using Konami's
registered "Bomberman" trademark for the in-app/store-facing name. The
folder itself stays `bomberman/` (an internal working name, not shown to
players).

## 2. Target platform & layout

- **Primary target:** phone and iPad, portrait orientation only, touch
  input. Also playable on desktop with a keyboard for development.
- **Orientation is enforced, not just requested:** `manifest.webmanifest`
  sets `"orientation": "portrait"` (locks the orientation when launched
  as an installed standalone app on platforms that honor it), **and**
  `orientationGuard.ts` shows a full-viewport "rotate your device" CSS
  overlay whenever `window.matchMedia('(orientation: landscape)')`
  matches — this is the fallback for browsers/contexts that don't honor
  the manifest lock (notably iOS Safari outside of standalone mode).
  Gameplay is paused while the overlay is up.
- **Layout — the one deliberate deviation from `pengo/`'s control
  band:** the canvas fills the **entire viewport**, with nothing
  reserved below it. The HUD (countdown timer, enemies remaining, mute
  indicator) is drawn directly on the canvas, not as a separate DOM bar,
  so 100% of the screen is "the game." The joystick (bottom-left) and
  bomb button (bottom-right) are semi-transparent, absolutely-positioned
  DOM elements **floating on top of the canvas** in the lower part of
  the screen — not a separate control strip beneath it — so the play
  field is visually maximized and the controls read as an overlay rather
  than a UI chrome. A small semi-transparent pause icon (top-right,
  floating) is the only other persistent DOM control.
- **Canvas scaling:** the canvas is sized to the viewport in CSS pixels
  and internally rendered at device-pixel-ratio resolution for crisp
  pixel-art scaling (`image-rendering: pixelated`), recalculated on
  resize/orientation change.
- **"Game mode" — hiding the browser chrome:** same two mechanisms as
  `pengo/`: a Web App Manifest (`display: "standalone"`) plus
  `apple-mobile-web-app-capable` lets the player "Add to Home Screen" for
  a chrome-free standalone app (a one-time dismissible hint on the title
  screen prompts this when not already running standalone), and a
  Fullscreen API call on the first tap is the fallback for players who
  just open the URL in a browser tab.

### 2.1 Controls

| Input | Action |
|---|---|
| Joystick (touch, bottom-left, floating over canvas) | Move (4-directional, snapped) |
| Bomb button (touch, bottom-right, floating over canvas) | Place a bomb (plays the `shoot` animation clip) |
| Arrow keys / WASD (keyboard) | Move |
| Space (keyboard) | Place a bomb |
| Pause icon (top-right, floating) | Opens pause overlay |

Controls are implemented with pointer events (`pointerdown/move/up`), so
they work with touch, mouse, and stylus alike. The joystick's drag vector
snaps to the dominant of up/down/left/right (small dead zone at center =
no input); diagonal movement isn't possible, matching the classic grid
formula.

### 2.2 Design priorities

Three explicit priorities shape every implementation choice below:

- **Simplicity** — no abstraction beyond what v1 actually needs (e.g. one
  fixed arena, not a level-loading system; a plain module-level constants
  table for difficulty, not a tier system pengo-style, since v1 has only
  one difficulty).
- **Graphical finesse within that simplicity** — screen shake on
  explosions, small particle bursts on kills/pickups/wall-breaks, eased
  tile-to-tile movement, and floating "+" feedback, all still drawn with
  plain Canvas 2D primitives and sprite frames rather than a heavier
  rendering engine.
- **Fast start time** — no framework, a small number of small sprite
  sheets, a service worker that precaches everything on first visit so
  every subsequent load (including the very first paint) needs no
  network round trip, and no blocking preloads before the title screen
  can render.

## 3. Offline & installability

- `manifest.webmanifest`: `name: "Bomb Boy"`, `short_name: "Bomb Boy"`,
  `display: "standalone"`, `orientation: "portrait"`, icons at 180/192/512.
- `public/sw.js` (hand-written, no Workbox — keeps the dependency
  footprint at Vite + TypeScript only): on `install`, precaches every
  built asset (JS/CSS/HTML/sprites/audio) under a versioned cache name;
  on `fetch`, serves cache-first with a network fallback; on `activate`,
  deletes stale cache versions from a previous build. This means the
  game is **fully playable offline** after the first visit — a step
  further than `pengo/`, which ships a manifest but no service worker.
- `src/sw-register.ts` registers the worker on load and listens for
  updates (new version available → swapped in on next launch).

## 4. Core mechanics

### 4.1 Grid & arena (fixed layout, one difficulty tier for v1)

- **13 columns × 11 rows**, 0-indexed. The outer ring (row 0, row 10,
  column 0, column 12) is an indestructible border.
- Interior indestructible **pillars** sit at every `(row, col)` where
  both are even, within the interior (rows 2/4/6/8, columns 2/4/6/8/10) —
  the classic alternating-pillar look.
- All remaining interior tiles start as **floor**, then ~75% of them are
  randomly converted to **breakable walls**, except a 2-tile-deep "safe
  zone" kept clear around each of the four interior corners so no player
  or enemy spawns boxed in.
- **Spawns:** the player starts at the top-left interior corner `(1, 1)`;
  three enemies start at the other three interior corners.
- The arena is regenerated (new random breakable-wall layout) each run —
  simple to build, and keeps replays from feeling identical, while still
  being "one fixed-size arena, one difficulty tier" per the v1 scope
  decision (no level progression).

### 4.2 Bombs & explosions

- The bomb button places a bomb on the player's current tile, up to
  `bombCapacity` (starts at 1) live at once.
- A placed bomb has a **2.5s fuse**, then detonates in a plus-shape:
  the tile it's on, plus `fireRange` tiles (starts at 1) in each of the
  4 directions, stopping at the first indestructible pillar/border tile
  hit in that direction.
- A breakable wall caught in the blast is destroyed (with a chance to
  reveal a power-up underneath, §4.4); the blast does not continue past
  a breakable wall's tile.
- Any player or enemy caught in the blast dies.
- A blast reaching another live bomb detonates it immediately too
  (chain reactions), resolved breadth-first so a long chain still reads
  as a fast ripple rather than a hard freeze.

### 4.3 Player & enemies

- The player moves one tile at a time, animated as a smooth eased slide
  between tile centers (via the shared `Mover` helper), not an instant
  teleport. Dies on contact with an active explosion tile or a live
  enemy.
- **3 AI enemies**, each: wanders with directional persistence (keeps
  moving the same way until blocked, then picks a new random open
  direction), with a per-tick chance to instead path a step toward the
  player. Blocked by pillars, breakable walls, and live bombs. Dies when
  caught in an explosion.

### 4.4 Power-ups

Destroying a breakable wall has a chance to reveal one of four
power-ups, picked up by walking over it:

| Power-up | Effect | Cap |
|---|---|---|
| Bomb-up | +1 simultaneous bomb capacity | 8 |
| Fire-up | +1 blast range | 8 |
| Speed-up | +movement speed | 4 tiers |
| Jump | +1 stored jump charge — hop over the next wall/bomb tile directly ahead, playing the `jump` clip | 3 stored |

### 4.5 Timer & win/lose condition

- A **150-second countdown** starts when play begins.
- **Win:** every enemy is destroyed before the timer reaches zero. The
  clear time (elapsed, not remaining) is what's compared against the
  leaderboard (§7) — faster clears score better, arcade-style.
- **Lose:** either the timer reaches zero with enemies still alive, or
  the player dies (contact with an explosion or an enemy).

## 5. Game flow / screens

1. **Title screen:** game title, "Tap to Play" (also triggers the
   Fullscreen API fallback per §2), top-5 leaderboard, brief control
   hint, and — if not already running standalone — a one-time
   dismissible "Add to Home Screen" hint.
2. **Name entry (first run only):** a short prompt for the player's
   name, stored via `SettingsRepository` (§7), used to default future
   initials entries (§5.5). Skippable; if skipped, initials default to
   `"AAA"` instead.
3. **Countdown ("Ready?"):** a brief 3-2-1 freeze before the timer and
   AI start, so the player isn't ambushed the instant the screen
   appears.
4. **Gameplay screen:** full-bleed canvas. HUD (countdown timer, enemies
   remaining, mute indicator) is drawn on the canvas itself; joystick,
   bomb button, and the pause icon float on top of it (§2).
5. **Pause overlay:** Resume / Restart / Mute Toggle / Quit to Title.
6. **Win screen:** clear time shown, "extra-move" victory animation
   plays once on the player sprite.
7. **Game over screen:** cause of death / time-up, best time so far.
8. **Initials entry (only shown when the run's clear time makes the top
   5):** classic arcade 3-letter entry — joystick up/down cycles the
   current letter, bomb button confirms and advances — pre-filled from
   the first 3 letters of the stored player name (§5.2, §7.2).
9. **Leaderboard:** shown after initials entry (or directly from the
   title screen), top 5 times with initials.

## 6. Visual & audio style

### 6.1 Visual — 32×32 pixel-art sprites, edge-to-edge

- All sprite frames are exactly **32×32px**, with the character/object
  art filling the frame edge-to-edge (no padding or dead space) —
  chosen for a bold, readable look at small on-screen tile sizes on a
  phone.
- **Required animation clips per character sheet:** `walk` (4-directional
  for the player; a single wobble-walk for enemies), `jump`, `shoot`
  (the bomb-drop action), `dying`, and `extra-move` (a victory/taunt
  pose played once on a win). Enemies get `walk` + `dying` at minimum;
  bombs get a fuse-tick idle loop; explosions get a one-shot burst clip;
  power-ups get an idle + sparkle loop.
- **Format:** one PNG sprite sheet + one JSON metadata file per entity
  (frame width/height + named clips → frame index list + fps), loaded by
  `render/SpriteSheet.ts` and stepped on a timer — the same small,
  dependency-free loader pattern as `pengo/`'s.
- This is **original pixel art created for this project**, generated
  programmatically (`tools/generate_sprites.py`) — not extracted from or
  modeled on any real Bomberman game's assets, avoiding any
  copyright/trademark concern.
- **Juice, within the simple Canvas 2D renderer:** a brief screen-shake
  on explosions, small radiating particle bursts on wall-breaks/enemy
  kills/power-up pickups, and floating "+" text is not used here (no
  score-per-kill system in v1) but the win/lose transition gets a short
  freeze-frame beat before the overlay appears, so the final moment
  reads clearly.

### 6.2 Audio

- **SFX + background music + a mute toggle**, persisted via
  `SettingsRepository` (§7).
- **Placeholder audio note:** all audio files are **original synthesized
  placeholder sounds** (`tools/generate_audio.py`, numpy + `lameenc`,
  no ffmpeg dependency) — simple tones/noise bursts, not modeled on or
  extracted from any real Bomberman game's audio. Swap any file under
  `public/audio/` for your own without touching any code.
- **Format:** MP3 (`.mp3`) — universally supported including Safari/
  iPadOS, unlike Ogg Vorbis.
- **File list** (`public/audio/`): `bomb_place`, `explosion`,
  `wall_break`, `powerup_pickup`, `jump`, `enemy_destroyed`,
  `player_death`, `round_clear`, `game_over`, `initials_move`,
  `initials_confirm`, `background` (looping).

## 7. Persistence — ports & adapters

To keep a future move to a networked/remote leaderboard a drop-in swap
rather than a rewrite, leaderboard persistence is built as a **port
(interface) + adapter** pair, plus an **offline-safe queueing
decorator** — not a direct `localStorage` call scattered through the
game code:

- **Port** — `src/persistence/scoreRepository.ts`:
  ```ts
  interface ScoreEntry { initials: string; timeMs: number; achievedAt: string; }

  interface ScoreRepository {
    getTopScores(limit: number): Promise<ScoreEntry[]>;
    submitScore(entry: ScoreEntry): Promise<void>;
  }
  ```
  (`async` from day one, even though the localStorage adapter is
  synchronous under the hood, so a future network adapter can slot in
  without changing any call site.)
- **Adapter (v1)** — `localStorageScoreRepository.ts`: reads/writes a
  JSON blob under one localStorage key, sorted and truncated to the top
  5 fastest clear times.
- **`QueuedScoreRepository` decorator** wraps whichever adapter is
  configured: `submitScore` first appends to a durable local queue, then
  attempts to flush it in order; the first failure during a flush stops
  that pass and leaves the remainder queued for the next attempt (next
  app start, next submit, or an `online` event). Since the v1 inner
  adapter is localStorage and effectively never fails, this is invisible
  in practice today — but it means a future `RestScoreRepository` (same
  port, network calls instead of localStorage) can be introduced later
  with **zero changes to game code**, and a result earned while offline
  is never silently lost.
- **`SettingsRepository`** (same port/adapter shape) stores the mute
  preference and the optional player display name used to default
  initials entry.
- A small composition point in `main.ts` constructs the adapters, wraps
  the score adapter in `QueuedScoreRepository`, and injects both into the
  UI/engine — the rest of the codebase only ever imports the
  `ScoreRepository`/`SettingsRepository` interfaces.

### 7.1 Initials entry

When a run's clear time makes the top 5, an arcade-style 3-letter entry
screen appears: joystick up/down cycles the currently-selected letter,
the bomb button confirms it and advances to the next slot. All 3 letters
are **pre-filled from the first 3 letters of the stored player name**
(uppercased, padded with `_` if the name is shorter) rather than
starting blank — still fully editable per entry.

## 8. Deployment

The build output (`vite build`) is a plain static bundle — any static
host works. `bomberman/README.md` documents four targets, automated via
this repo's first `.github/workflows`:

1. **GitHub Pages — primary, always-on target.** Needs only the
   built-in `GITHUB_TOKEN`; deploys on every push to the default branch
   that touches `bomberman/**`.
2. **AWS (S3 + CloudFront).** Gated on `AWS_ACCESS_KEY_ID` /
   `AWS_SECRET_ACCESS_KEY` / `S3_BUCKET` (+ region/distribution id)
   being set as repo secrets — the workflow job is skipped, not failed,
   until they are.
3. **Cloudflare Pages.** Gated on `CLOUDFLARE_API_TOKEN` /
   `CLOUDFLARE_ACCOUNT_ID`.
4. **Codeberg Pages — free EU host.** Same finding as `pengo/`'s
   deployment survey: most European PaaS/CDN options (UpCloud, Clever
   Cloud, Scaleway, Bunny.net) are inexpensive but paid-from-day-one, not
   free-forever; Codeberg (a German non-profit) is the exception with a
   genuinely permanent free static-hosting tier. Gated on `CODEBERG_TOKEN`;
   a manual `git push` fallback is documented for anyone who'd rather not
   add that secret.

Every workflow runs on `ubuntu-24.04` (pinned explicitly — `20.04` is
already retired and `22.04` is on GitHub's deprecation timeline) with
current action major versions at time of writing: `actions/checkout@v7`,
`actions/setup-node@v7` (Node 24), `actions/configure-pages@v6`,
`actions/upload-pages-artifact@v5`, `actions/deploy-pages@v5`,
`aws-actions/configure-aws-credentials@v6`, `cloudflare/wrangler-action@v4`.

## 9. Non-goals (explicitly out of scope for v1)

- Local or online multiplayer.
- Level progression / multiple arenas / difficulty tiers (one fixed-size
  arena, one difficulty for v1, per the scoping decision).
- A score system beyond clear-time ranking (no per-kill points table).
- A "hurry up" mechanic when the timer runs low (time-up is simply a
  loss).
- Any audio or art derived from or modeled on a real Bomberman game's
  actual assets (see §6.1, §6.2).

## 10. Open implementation risks / things to validate during build

- Touch joystick/bomb-button responsiveness and the floating-overlay
  layout (controls on top of the canvas, not below it) on real phone/
  iPad Safari and Chrome — validated here via desktop browser touch
  emulation and pointer-event logic review; real-device testing isn't
  available in this environment.
- Random breakable-wall seeding needs a quick sanity check that the
  player's and each enemy's spawn corner is never fully sealed off by
  chance — the fixed safe-zone clearing (§4.1) is the guard for this.
- Service worker cache-versioning needs to be bumped on every asset
  change during development, or a stale cache will mask new builds —
  documented in CONTRIBUTING.md.
- Balancing enemy wander/chase probability and the 150s timer against
  actual played difficulty is approximate for v1 and tunable via
  `engine/difficulty.ts`'s constants rather than exhaustively playtested.
