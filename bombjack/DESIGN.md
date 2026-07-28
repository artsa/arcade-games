# Carrot Hunter — Design Document

Status: **Implemented** (v1 — see [README.md](./README.md) for how to
play/run/deploy, [CONTRIBUTING.md](./CONTRIBUTING.md) for the dev
workflow). This document is kept as a record of the design decisions
behind the implementation; it may drift from the code over time — the
code is the source of truth for exact behavior.

Carrot Hunter is a single-page, installable Progressive Web App: a
platform-hopping, carrot-collecting arcade game starring a fluffy bunny
who hops and glides between platforms, gathering every carrot on screen
while dodging a patrol of cute evil robots — all on one tall, portrait
screen inspired by the vertical arcade-monitor layout of classic
platform-collector games from the 1980s.

## 1. Tech stack & project layout

- **Stack:** Vite + TypeScript 7 on Node 24, rendering via HTML5 Canvas
  2D. There is no UI framework — the HUD and the game world are drawn
  directly on the canvas every frame; the handful of DOM overlays
  (title, pause, initials entry, game over, leaderboard) are plain HTML
  elements styled with plain CSS and wired up with vanilla TypeScript/DOM
  APIs. This keeps the dependency footprint to just Vite + TypeScript,
  in service of a fast start time (no framework to parse or hydrate
  before the title screen can render) and keeps the codebase simple to
  read end to end.
- **No backend.** The whole game is a fully static single-page app —
  plain HTML/CSS/JS/image/audio files after building — deployable to any
  static file host, and fully playable offline once a player has visited
  it once (see §3).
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
      main.ts             composition root — wires every module together and runs the frame loop
      engine/             GameEngine (state machine + physics + tick loop), difficulty constants, scoring, the initials keyboard layout
      level/              the fixed platform layout, carrot positions, and enemy spawn table
      entities/           Bunny (player), Enemy (both robot archetypes), Carrot
      input/              the floating joystick + jump button, plus a keyboard fallback for development
      render/             the canvas renderer and the sprite-sheet loader
      audio/              sound-effect and music playback, with a mute toggle
      ui/                 the DOM overlays (title/pause/win/lose/leaderboard), the initials virtual keyboard, standalone/fullscreen handling, and the portrait-only rotate-device guard
      persistence/         the leaderboard/settings storage layer (see §7)
      sw-register.ts       registers the offline service worker on load
    public/
      sprites/            32×32 pixel-art sheets (PNG) + animation metadata (JSON) for every character/object, plus app icons
      audio/              placeholder sound files (see §6.2)
      manifest.webmanifest
      sw.js               hand-written offline-caching service worker (see §3)
    tools/
      generate_sprites.py, generate_audio.py   one-off scripts that generated the placeholder art/audio (see CONTRIBUTING.md)
  ```
- The repo root `README.md` links to this game alongside any other games
  in the same repository.

### 1.1 Naming

The player-facing title is **"Carrot Hunter"** — used in the manifest
`name`, the browser tab title, the title screen, and this game's
`README.md`. The project folder itself is named `bombjack/`, an internal
working name left over from this game's origin as a reinterpretation of
a classic 1980s platform-and-collect arcade formula; it is never shown
to players.

## 2. Target platform & layout

- **Primary target:** phone and iPad, **portrait orientation only**,
  touch input. Also fully playable on desktop with a keyboard, for
  development and testing.
- **Why portrait:** the game's platform layout is a tall, narrow tower —
  one wide floor with progressively smaller platforms stepping up on
  alternating sides toward a single platform at the very top — matching
  the vertical arcade-monitor layout of the classic platform-and-collect
  games this design draws on. A wide, landscape screen would badly
  compress that tower; portrait is the layout the level was designed
  for. `manifest.webmanifest` sets `"orientation": "portrait"` (locking
  the orientation when launched as an installed standalone app on
  platforms that honor it), **and** `ui/orientationGuard.ts` shows a
  full-viewport "rotate your device" overlay whenever
  `window.matchMedia('(orientation: landscape)')` matches — the fallback
  for browsers/contexts that don't honor the manifest lock (notably iOS
  Safari outside of standalone/installed mode). Gameplay is paused while
  that overlay is showing.
- **Layout:** the canvas fills the entire viewport. The HUD (score,
  lives remaining, carrots remaining) is drawn directly on the canvas,
  not as a separate DOM bar, so the play field is the entire screen. A
  floating joystick (bottom-left) and a jump button (bottom-right) are
  semi-transparent, absolutely-positioned DOM elements layered on top of
  the canvas in its lower portion, so they read as a touch overlay rather
  than separate UI chrome below the game. A small semi-transparent pause
  icon (top-right, floating) is the only other persistent DOM control.
- **Canvas scaling:** the game world is simulated at a fixed virtual
  resolution, **200×300** pixel units (a 2:3 portrait aspect ratio), and
  is letterboxed to fit any real viewport at the largest scale that
  preserves that aspect ratio, recalculated on resize/orientation
  change. The canvas is rendered at device-pixel-ratio resolution with
  `image-rendering: pixelated`, so pixel art stays crisp at any zoom
  level.
- **"Game mode" — hiding the browser chrome:** a Web App Manifest
  (`display: "standalone"`) plus `apple-mobile-web-app-capable` lets a
  player "Add to Home Screen" for a chrome-free standalone app (a
  one-time dismissible hint on the title screen prompts this when the
  game isn't already running standalone); a Fullscreen API call on the
  first tap is the fallback for players who just open the URL in a
  regular browser tab.

### 2.1 Controls

| Input | Action |
|---|---|
| Joystick (touch, bottom-left, floating over canvas) | Move left/right, and steers the bunny's horizontal drift while airborne |
| Jump button (touch, bottom-right, floating over canvas) | Jump from the ground, or flap the bunny's ears to gain lift while already airborne (§4.2) |
| Arrow keys / A-D (keyboard) | Move left/right |
| Space (keyboard) | Jump / flap |
| Pause icon (top-right, floating) | Opens the pause overlay |
| Same joystick + jump button (initials entry screen) | Move the bunny cursor around the letter grid / pick the highlighted letter — §5.1 |

Controls are implemented with pointer events (`pointerdown`/`pointermove`/
`pointerup`), so touch, mouse, and stylus input all work identically. The
joystick reports the full 4-way direction at all times (used to steer
the initials-entry cursor, §5.1) even though ordinary gameplay only ever
reads its left/right component.

### 2.2 Design priorities

Three explicit priorities shape every implementation choice in this
document:

- **Simplicity** — one fixed platform layout, one difficulty tier (a
  plain constants table, not a tier system), and a single playthrough
  per run (collect every carrot, or run out of lives) rather than
  looping waves of increasing difficulty.
- **Graphical finesse within that simplicity** — a brief screen shake on
  life loss, a screen-wide color pulse plus a particle burst when a
  golden carrot is grabbed, floating "+points" text on every pickup, and
  a squash on landing — all still drawn with plain Canvas 2D primitives
  and sprite frames rather than a heavier rendering engine.
- **Fast start time** — no framework, a small number of small sprite
  sheets, a service worker that precaches every asset on first visit so
  every later load (including the very first paint) needs no network
  round trip, and no blocking preloads before the title screen can
  render.

## 3. Offline & installability

- `manifest.webmanifest` declares `name: "Carrot Hunter"`,
  `display: "standalone"`, `orientation: "portrait"`, and icons at
  180/192/512px.
- `public/sw.js` is a hand-written service worker (no Workbox or other
  build-time service-worker tooling — keeping the dependency footprint
  at just Vite + TypeScript): on `install` it precaches every built asset
  (JS/CSS/HTML/sprite/audio file) under a versioned cache name; on
  `fetch` it serves cache-first with a network fallback; on `activate`
  it deletes any stale cache from a previous build. This means the game
  is **fully playable offline** after the very first visit.
- `src/sw-register.ts` registers the worker on load and listens for
  updates, so a new build is picked up the next time the game launches.

## 4. Core mechanics

### 4.1 World & platforms (fixed layout, one difficulty tier for v1)

- The world is simulated in a fixed virtual resolution, **200×300**
  pixel units, letterboxed to fit any real viewport (§2).
- **10 fixed one-way platforms**, arranged as a tall "wedding cake"
  tower: a wide floor spans the full width at the bottom; above it, a
  pair of platforms on the left and right; above that, one wide platform
  centered; then another left/right pair, narrower; another centered
  platform, narrower still; another left/right pair, smaller yet; and
  finally a single small platform at the very top. Platform positions
  and widths are plain literals in `src/level/level.ts` — not a
  level-loading system — since v1 ships exactly one layout.
- **One-way collision:** a platform is only solid when the bunny is
  moving downward and her feet are at or above that platform's surface
  during that frame — she can freely jump straight up through a platform
  from below and land on top of it once she rises past it, which is what
  lets a single jump (or a flap-assisted glide, §4.2) reach the next
  tier up.
- **Horizontal screen-wrap:** walking (or flying) off the left edge of
  the screen reappears on the right edge, and vice versa; there are no
  side walls anywhere in the level.
- **Spawn point:** the bunny always starts centered on the floor.
  Enemies spawn at fixed positions on the middle platforms (§4.4).
- The layout is not randomized between runs — every playthrough starts
  from the identical platform shape and carrot/enemy placement.
  Replayability comes from the player's own skill and route choice
  (which order to collect carrots in, when to risk a robot to reach a
  flight-only carrot, and so on), not from level variety.

### 4.2 The bunny's movement — jumping, and gliding by flapping her ears

This is the game's signature mechanic:

- The bunny accelerates left/right up to a fixed maximum ground speed
  while standing on a platform.
- Pressing the jump button while grounded launches her upward at a
  **fixed initial velocity** (`DIFFICULTY.jumpVelocity` in
  `src/engine/difficulty.ts`) — every ground-to-air takeoff rises to the
  same height and takes the same amount of time to reach its apex.
  **While airborne, horizontal input still fully steers her** at the
  same speed as on the ground; only gravity affects her vertical
  velocity between button presses.
- **Pressing the jump button again while she's already airborne makes
  her flap her ears instead of taking off again** — this resets her
  vertical velocity to a smaller upward value
  (`DIFFICULTY.flapVelocity`), weaker than the initial ground takeoff but
  still a genuine upward kick. A single flap alone only shaves a little
  height off the fall that would otherwise happen; but **pressing the
  button rapidly and repeatedly** — flapping again every time gravity has
  only just started to pull her back down — keeps resetting her upward
  velocity before she loses much altitude at all, letting her sustain a
  long, gentle glide across the screen while still moving horizontally
  at full speed.
- **Tuning target:** `DIFFICULTY.flapVelocity` and `DIFFICULTY.gravity`
  in `src/engine/difficulty.ts` are calibrated so that a player who taps
  the jump button roughly **6-7 times per second** while airborne can
  glide the bunny horizontally across the entire width of the screen
  while losing only **about two bunny-heights of altitude** in total —
  verified empirically by simulating that tap rate and measuring the net
  altitude change over a full-width horizontal traversal. Both constants
  (along with `moveSpeed`, which sets how fast that horizontal crossing
  happens) live in one small, clearly commented table specifically so
  this glide feel can be re-tuned without touching any other code — see
  CONTRIBUTING.md for the exact re-tuning workflow. Landing on any
  platform (or the floor) immediately resets her to grounded, ending the
  glide and re-arming a full-strength jump.

### 4.3 Carrots & scoring

- **20 carrots** are placed at fixed positions across the level,
  collected by touching them. **16 sit on top of a platform**, reachable
  by ordinary jumping and walking. **4 float in open air directly
  beneath a platform**, positioned higher above the nearest platform a
  player could jump from than a single unassisted jump can reach — these
  are reachable *only* by chaining at least one ear-flap (§4.2) to gain
  the extra height, whether by flapping straight up or by gliding in
  sideways from a nearby platform while airborne.
- Collecting carrots **scores an amount that escalates with how many
  ordinary carrots have already been collected this run**: each is worth
  `100 + 20 × (ordinary carrots already collected)`, capped at `500` —
  so the first few carrots are worth little and the value climbs as the
  level clears out, rewarding a full clear over cherry-picking easy ones.
- **2 of the 20 carrots are golden carrots**, at fixed positions (not
  randomized, and not tied to collection order) — rendered with a
  distinctly glowing gold look so a player can spot and route toward
  them. Collecting a golden carrot is worth a flat `1000`-point bonus and
  **stuns every robot currently on screen for 6 seconds**: each stunned
  robot holds still and switches to a dazed look; touching a stunned
  robot removes it and adds a further `300` bonus points instead of
  costing a life. Any robot not touched before the stun wears off simply
  resumes its normal patrol.
- **Win condition:** collect all 20 carrots. There is no timer and no
  "hurry up" mechanic — the pace of the game is about careful
  platforming and route-finding, not racing a clock.

### 4.4 Enemies & lives

- **3 lives.** Touching a robot that isn't currently stunned costs a
  life: the bunny respawns at the level's starting position on the floor
  with a brief (1.5-second) flicker of invulnerability, and play
  continues with every remaining carrot, every enemy's current position,
  and the current score untouched. Losing the third life ends the run.
- **Two enemy types**, giving a mix of ground and air threats:
  - **Ground robot** — a boxy little robot that patrols back and forth
    along one platform's width, reversing direction at that platform's
    edges.
  - **Robot drone** — a small flying robot aircraft that floats in a
    gentle side-to-side sine-wave path across the full height and width
    of the level, ignoring platform collision entirely (it visually
    passes over and through them) and wrapping at the screen edges just
    like the bunny does.
- **3 enemies to start** (2 ground robots, 1 drone) — one difficulty
  tier for v1, tuned via the constants in `src/engine/difficulty.ts`.

## 5. Game flow / screens

1. **Title screen:** the game's title, "Tap to Play" (which also
   triggers the Fullscreen API fallback, §2), a top-5 leaderboard, a
   brief control hint, and — if the game isn't already running
   standalone — a one-time dismissible "Add to Home Screen" hint.
2. **Countdown ("Ready?"):** a brief 3-2-1 freeze before enemies and
   physics start, so a run never begins the instant the screen appears.
3. **Gameplay screen:** the full-bleed canvas, with the HUD (score,
   lives, carrots remaining) drawn on the canvas itself; the joystick,
   jump button, and pause icon float on top of it (§2).
4. **Pause overlay:** Resume / Restart / Mute Toggle / Quit to Title.
5. **Win screen** (all carrots collected): the final score is shown.
6. **Game over screen** (all lives lost): the final score is shown.
7. **Initials entry** (shown only when the run's score makes the top 5)
   — §5.1.
8. **Leaderboard:** shown after initials entry, or reachable directly
   from the title screen — the top 5 scores with initials.

### 5.1 Initials entry — no name-entry screen, ever, and no letter sprites

There is **no name-entry screen anywhere in this app** — not on first
run, not ever. The game's state machine goes directly from the title
screen to the countdown; no player name is ever asked for or stored, and
the settings storage layer (§7) holds nothing but the mute preference.

Initials are captured **exactly once, after a run ends**, and only when
the run's score would make the top 5 — the same score-based gate used
for the leaderboard itself. The entry screen shows a **9×3 grid of every
letter A-Z plus a delete tile**, and **the bunny herself is the cursor**
— the same character the player was just controlling. The joystick/arrow
keys move her one grid cell at a time (wrapping at the grid's edges);
the jump button/Space "picks" whichever letter she's currently standing
on, appending it to a 3-letter display (or, on the delete tile, erasing
the last picked letter). The screen advances to the leaderboard
automatically once all 3 letters are chosen.

The letters themselves are set in the **Sixtyfour** Google Font (loaded
via `<link>` tags in `index.html`) rather than drawn as pixel-art letter
sprites — its blocky, geometric glyphs already read as retro/8-bit style
text on their own, so no image asset is needed for them at all. The same
font is used for every other piece of text in the game — headings,
buttons, the score tables, and the on-canvas HUD/countdown text — so the
whole game reads as one consistent visual style rather than mixing a
pixel font for some text and a system font for the rest.

Implementation: `src/ui/VirtualKeyboard.ts` owns the DOM grid (27 plain
text cells, one per letter) and animates the cursor `<img>` (the bunny's
idle sprite frame) to the selected cell's position with a short CSS
transition, so the cursor visibly hops from cell to cell rather than
snapping instantly. `GameEngine` owns the actual state (`keyboardCursor:
{row, col}`, `initialsBuffer: string[]`) — `VirtualKeyboard` is a pure
view over that state, refreshed every frame the initials screen is
active.

## 6. Visual & audio style

### 6.1 Visual — 32×32 pixel-art sprites, edge-to-edge, plus a real display font for text

- Every sprite sheet is one PNG strip of equal-size frames plus one JSON
  file describing the frame size and named animation clips, loaded at
  runtime by `src/render/SpriteSheet.ts`. Frames are **32×32px**, with
  the art filling the frame edge-to-edge (no padding or dead space) —
  chosen for a bold, readable look at the small on-screen sizes a phone
  screen renders tiles at.
- **Required animation clips:** the bunny needs `idle-{left,right}`,
  `walk-{left,right}`, `jump-{left,right}`, `flap-{left,right}` (the
  ear-flapping glide pose, §4.2), `dying`, and `win-pose`; each enemy
  kind needs a `<kind>-move` and a `<kind>-frozen` clip (used during the
  golden-carrot stun, §4.3); ordinary carrots need one `idle` clip,
  golden carrots a separate glowing `gold` clip; platforms need a static
  `idle` tile clip.
- **No text is ever drawn from a sprite sheet.** All text — titles,
  buttons, score tables, and the score/lives/carrots-remaining HUD drawn
  on the canvas — is set in the Sixtyfour Google Font (see §5.1); there
  is no letter/number sprite sheet anywhere in this project.
- **Original pixel art**, generated programmatically by
  `tools/generate_sprites.py` — not extracted from or modeled on any
  existing game's actual assets.
- **Juice, within a simple Canvas 2D renderer:** a brief screen shake on
  losing a life, small radiating particle bursts on carrot pickups and
  defeated robots, a screen-wide golden pulse when a golden carrot is
  grabbed, floating "+points" text on every pickup, and a brief
  invulnerability flicker after respawning from a life loss.

### 6.2 Audio

- **Sound effects, background music, and a mute toggle**, with the mute
  preference persisted via the settings storage layer (§7).
- **Placeholder audio:** every audio file is an **original synthesized
  placeholder sound** (`tools/generate_audio.py`, using `numpy` for
  waveform synthesis and `lameenc` for MP3 encoding — no `ffmpeg`
  dependency needed) — simple tones and noise bursts, meant as
  stand-ins until real audio is added. Swap any file under `public/
  audio/` for your own without touching any code.
- **Format:** MP3 (`.mp3`), chosen specifically because it's universally
  supported including on Safari/iPadOS, unlike Ogg Vorbis.
- **File list** (`public/audio/`): `carrot_pickup`, `gold_carrot`,
  `robot_frozen`, `robot_defeated`, `jump`, `flap`, `life_lost`,
  `round_clear`, `game_over`, `keyboard_move`, `keyboard_pick`,
  `background` (looping).

## 7. Persistence — ports & adapters

Leaderboard and settings persistence is built as a **port (interface) +
adapter** pair, plus an **offline-safe queueing decorator** — not a
direct `localStorage` call scattered through the game code — so that a
future move to a networked/remote leaderboard is a drop-in swap rather
than a rewrite:

- **Port** — `src/persistence/scoreRepository.ts`:
  ```ts
  interface ScoreEntry { initials: string; score: number; achievedAt: string; }

  interface ScoreRepository {
    getTopScores(limit: number): Promise<ScoreEntry[]>;
    submitScore(entry: ScoreEntry): Promise<void>;
  }
  ```
  (declared `async` from day one, even though the localStorage adapter is
  synchronous under the hood, so a future network adapter can slot in
  later without changing any call site).
- **Adapter (v1)** — `localStorageScoreRepository.ts`: reads/writes a
  JSON blob under one localStorage key, sorted descending by score and
  truncated to the top 5.
- **`QueuedScoreRepository` decorator** wraps whichever adapter is
  configured: `submitScore` first appends to a durable local queue, then
  attempts to flush it in order against the inner repository; the first
  failure during a flush stops that pass and leaves the remainder queued
  for the next attempt (next app start, next submit, or the browser's
  `online` event). Since the v1 inner adapter is localStorage and
  effectively never fails, this is invisible in practice today — but it
  means a future networked repository (same port, network calls instead
  of localStorage) could be introduced later with zero changes to game
  code, and a result earned while offline is never silently lost.
- **`SettingsRepository`** (same port/adapter shape) stores nothing but
  the mute preference — there is no player-name field anywhere, since
  there is no name-entry screen (§5.1).
- A small composition point in `main.ts` constructs the adapters, wraps
  the score adapter in `QueuedScoreRepository`, and injects both into
  `GameEngine` — the rest of the codebase only ever imports the
  `ScoreRepository`/`SettingsRepository` interfaces, never a concrete
  adapter directly.
- **Submitting a score and refreshing the leaderboard are sequenced
  carefully:** `GameEngine` awaits the score submission and the
  subsequent leaderboard refetch *before* switching to the "leaderboard"
  state, rather than firing the submission off and switching state
  immediately — otherwise the leaderboard screen could render from a
  stale (pre-submission) score list on the very first frame it appears,
  since the UI only re-reads the score list once per state transition.

## 8. Deployment

The build output (`vite build`) is a plain static bundle — any static
host works. `README.md` documents four deploy targets, automated via
this repo's `.github/workflows/bombjack-*.yml` files:

1. **GitHub Pages — primary, always-on target.** Needs only the
   built-in `GITHUB_TOKEN`; deploys on every push to the default branch
   that touches this game's folder.
2. **AWS (S3 + CloudFront).** Gated on `AWS_ACCESS_KEY_ID` /
   `AWS_SECRET_ACCESS_KEY` / `S3_BUCKET` (+ region/distribution id)
   being set as repository secrets — the workflow's deploy step is
   skipped, not failed, until they are.
3. **Cloudflare Pages.** Gated on `CLOUDFLARE_API_TOKEN` /
   `CLOUDFLARE_ACCOUNT_ID`.
4. **Codeberg Pages — a free, EU-based static host.** Gated on
   `CODEBERG_TOKEN`; a manual `git push` fallback is documented in
   README.md for anyone who'd rather not add that secret.

Every workflow runs on `ubuntu-24.04` with current action major versions
at time of writing: `actions/checkout@v7`, `actions/setup-node@v7` (Node
24), `actions/configure-pages@v6`, `actions/upload-pages-artifact@v5`,
`actions/deploy-pages@v5`, `aws-actions/configure-aws-credentials@v6`,
`cloudflare/wrangler-action@v4`.

## 9. Non-goals (explicitly out of scope for v1)

- Local or online multiplayer.
- Level progression, multiple platform layouts, or looping waves after a
  full clear (one fixed layout, one playthrough per run).
- A "hurry up" / timer mechanic — the game's pace is about careful
  platforming, not racing a clock.
- Any audio or art derived from or modeled on an existing game's actual
  assets (see §6.1, §6.2) — everything here is original.
- A name-entry screen of any kind, at any point (see §5.1).

## 10. Open implementation risks / things to validate during build

- Touch joystick/jump-button responsiveness on real phone/iPad Safari
  and Chrome — validated here via desktop browser touch emulation and
  pointer-event logic review; real-device testing isn't available in
  this environment.
- The flap-glide tuning (§4.2) is calibrated against a specific assumed
  tap rate (roughly 6-7 presses per second); a much slower or faster tap
  rate than that will glide noticeably worse or better than the "two
  bunny-heights across the full screen" target. This is expected — the
  mechanic rewards genuinely rapid pressing — but the exact numbers are
  approximate and meant to be re-tuned (see CONTRIBUTING.md) rather than
  treated as exact.
- The fixed platform layout needs the flight-only carrots (§4.3) to stay
  genuinely unreachable by a single unassisted jump as the physics
  constants are tuned — if `jumpVelocity`/`gravity` change, double-check
  those carrots (and the tier-to-tier platform gaps generally) are still
  reachable/unreachable as intended.
- Service worker cache-versioning needs to be bumped on every asset
  change during development, or a stale cache will mask new builds —
  documented in CONTRIBUTING.md.
- Balancing robot patrol speed and drone sine-wave amplitude against the
  bunny's jump/glide reach for actual played difficulty is approximate
  for v1 and tunable via `src/engine/difficulty.ts`'s constants rather
  than exhaustively playtested.
