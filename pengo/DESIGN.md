# Pengo — Design Document

Status: **Implemented** (v1 — see [README.md](./README.md) for how to
play/run/deploy, [CONTRIBUTING.md](./CONTRIBUTING.md) for the dev
workflow). This document is kept as a record of the design decisions
behind the implementation; it may drift from the code over time —
the code is the source of truth for exact behavior.

A single-page web reimplementation of the 1982 Sega arcade game *Pengo*, built
to be played with touch controls on an iPad (also playable on desktop with a
keyboard, for development/testing).

This document reflects the decisions made in the clarification Q&A and is the
basis for implementation. Once approved, no further scope questions should be
needed to build the first playable version.

## 1. Tech stack & project layout

- **Stack:** Vite + TypeScript, rendering via HTML5 Canvas 2D.
- **"No UI framework" clarified:** this means no React/Vue/Svelte/Angular
  *and* no component library on top of one (MUI, Chakra, Ant Design, etc.).
  The HUD, joystick, and buttons are plain DOM elements styled with plain
  CSS, wired up with vanilla TypeScript/DOM APIs — no virtual DOM, no
  component framework, no CSS-in-JS library. The game world itself is drawn
  on canvas. This keeps the dependency footprint tiny (Vite + TypeScript
  only) and easy for future games in this repo to copy without adopting a
  framework opinion.
- **No backend.** Fully static SPA — plain HTML/CSS/JS/image/audio assets
  after build — deployable to any static host.
- **Repo layout** (this repo hosts multiple arcade games):
  ```
  /                       repo root
    README.md             index of games in this repo
    LICENSE
    /pengo/
      README.md            how to play, how to run, how to deploy this game
      CONTRIBUTING.md       dev workflow for this game
      DESIGN.md             this document
      package.json
      vite.config.ts
      tsconfig.json
      index.html
      src/
        main.ts
        engine/            game loop, state machine
        maze/              fixed maze data model + loader (see §3.7)
        entities/           Pengo, Sno-Bee, Blob, Egg, Ice/Diamond blocks
        input/              keyboard + virtual joystick/button handling
        audio/              audio loading/playback (placeholder + real files)
        ui/                 HUD, title/pause/game-over overlays, intermissions
        persistence/        ports + localStorage adapters + offline queue (§7)
      public/
        maps/              one JSON file per round, the 13×15 tile matrix
        sprites/           8-bit sprite sheets (PNG) + animation metadata
        audio/             compressed sound files (see §6)
        manifest.webmanifest   standalone "game mode" (see §2.1)
  ```
- Future games added to this repo would follow the same
  `/<game-name>/{README,CONTRIBUTING,package.json,src}` pattern; the root
  README becomes an index linking to each game's folder.

## 2. Target platform & layout

- **Primary target:** iPad, Safari, touch input.
- **Secondary target:** Desktop browser with keyboard (arrow keys / WASD to
  move, Space to push/crush) — for development convenience, not the primary
  UX.
- **Orientation: Portrait (decided).** Matches the original cabinet, and
  the 13×15 maze grid (§3.1) is itself taller than it is wide, so it fills
  a portrait screen with no letterboxing. No rotate-prompt is needed —
  portrait is an iPad's resting orientation. The HUD bar (score / round /
  lives / pause button) sits at the very top; the maze fills the full
  width beneath it with nothing overlaid on top of the canvas; the
  joystick/action-button control strip sits in its own band below the
  maze (see the portrait wireframe delivered earlier — the pause
  button's move into the HUD bar post-dates that wireframe).
- **Layout:** Fixed arcade-style aspect ratio play field. Canvas scales via
  CSS to fit the viewport while preserving aspect ratio (letterboxed
  top/bottom only if the device's aspect ratio is unusually wide/narrow).
- **On-screen controls (touch), in the bottom control band:**
  - **Back to a virtual analog joystick** (bottom-left) — a 4-button D-pad
    was tried and reverted; the joystick reads better in practice. The
    drag vector still snaps to the dominant of up/down/left/right (dead
    zone near center = no input), same as originally designed.
  - Bottom-right: one primary action button ("PUSH/CRUSH").
  - **Both controls are sized at half their original dimensions** — they
    were oversized on every viewport, most visibly on a desktop browser
    window (where the joystick's `vw`-based sizing is computed against
    the full, much-wider-than-an-iPad viewport rather than the
    letterboxed `#screen` container it actually sits in) but noticeably
    large on iPad too. Sizing intentionally stays `vw`/`vh`-based rather
    than switching to fixed px (an explicit call, not an oversight — see
    `src/style.css`'s `.joystick-base`/`.action-button` rules) — just
    halved: joystick base `min(15vw, 17vh)` (was `min(30vw, 34vh)`),
    action button `min(12vw, 14vh)` (was `min(24vw, 28vh)`). The control
    band's own height shrank to match (`min-height: 12vh`, was `22vh`)
    so it doesn't leave a lot of dead space around the now-smaller
    controls.
  - The **pause button lives in the HUD bar, not over the canvas** — this
    was moved off the stage so the maze can use the full stage width
    with nothing overlaid on top of it.
  - Controls are implemented with pointer events (`pointerdown/move/up`),
    so they work with touch, mouse, and Pencil alike.

### 2.1 "Game mode" — hiding the browser chrome

iOS/iPadOS Safari has no dedicated "kiosk mode" API, but two real
mechanisms combine to get as close as the web platform allows:

- **Standalone home-screen app (the actual "game mode"):** a Web App
  Manifest (`display: "standalone"`) plus the `apple-mobile-web-app-capable`
  meta tag lets the player use Safari's share sheet → **Add to Home
  Screen**. Launching from that icon afterward opens with **zero** browser
  UI — no tab bar, no address bar, no Safari chrome at all, indistinguishable
  from a native app. This is a one-time action by the player; we can't
  trigger "Add to Home Screen" programmatically (no web API for that), so
  the title screen shows a one-time dismissible hint prompting it when the
  page detects it is *not* already running standalone
  (`navigator.standalone` on iOS / `matchMedia('(display-mode: standalone)')`).
  **This hint is only shown while the title screen is up** — it hides as
  soon as a game starts (and reappears if the player returns to the title
  screen, unless already dismissed) rather than following the player into
  every other screen, since it's only actionable/relevant pre-game.
- **Fullscreen API fallback:** for players who just open the URL in a
  regular Safari tab without installing it, calling
  `element.requestFullscreen()` on the game container (from a user
  gesture, e.g. the "Tap to Play" button) hides Safari's toolbar for that
  session. Unprefixed `requestFullscreen` has been supported on iPadOS
  Safari since Safari 16.4, so no vendor-prefix fallback is needed for
  current iPads.
- Both are wired up; standalone mode is preferred when present, fullscreen
  is the automatic fallback otherwise.

## 3. Core mechanics

### 3.1 Grid & movement
- The maze is a fixed **13 columns × 15 rows grid of playable interior
  tiles**. The indestructible outer wall is **not part of that 13×15
  area, and not sized in tile units at all** — it's a thin, fixed-pixel
  border (`WALL_BORDER_PX = 8`, independent of tile size) the renderer
  always draws around whatever the map file defines. It used to be a
  full tile deep, wasting a lot of canvas space on border rather than
  play tiles; shrinking it to a slim fixed strip means more of the
  canvas is spent on the actual 13×15 field. Map files therefore only
  ever describe the 13×15 interior (ice, floor, egg, diamond, start
  position); the wall ring is implicit and identical for every round.
  Pushing against it still visibly vibrates (a brief flash slightly
  thicker than the border itself, so it stays legible even though the
  border is thin) and plays a stun sound, same as before (§3.2).
- Pengo's start tile is `(7, 7)` within that 13×15 interior, with `(0, 0)`
  at its top-left corner, for every round (baked into the per-round map
  data — see §3.7).
- Pengo moves one tile at a time in 4 directions, animated as a smooth
  slide between tiles (not instant teleport) at a constant speed. Only one
  directional input is honored at a time (last pressed / joystick
  direction wins).
- Diagonal movement is not possible (matches original).

### 3.2 Ice blocks, diamond blocks & the action button
- Every block tile (ice or diamond) reacts to the action button the same
  way for the **sliding** half of the rule, but differently for the
  **crushing** half — this is the key distinction, and it's what makes the
  diamond bonus in §3.3 achievable:
  - If the tile beyond the block (in the facing direction) is **empty**,
    the block **slides** away from Pengo until it hits a wall, another
    block, an egg block, or an enemy, then stops. This applies to **both
    ice and diamond blocks** — diamonds are perfectly free to be pushed
    around the maze, they just can't be destroyed (next bullet). It slides
    at a fast but visible speed (a few tiles per second) so collisions are
    readable.
  - If the tile beyond the block is **occupied** (wall, another block, the
    maze border):
    - An **ice block** is **crushed instead** (destroyed in place).
    - A **diamond block** simply **does not move and is not destroyed** —
      pressing the action button against an immovable diamond has no
      effect at all. Diamonds cannot be crushed, only relocated by sliding
      them into open space.
  - If the space directly in front of Pengo is empty (no block), pressing
    the button does nothing (per the original, the button only acts on a
    block directly ahead).
- **A sliding block that reaches a Sno-Bee/Blob's tile carries it along**
  rather than destroying it on contact — the enemy visibly rides the
  block until the block hits something and stops, and *only then* is it
  squashed (see §3.4 for the full mechanic, including why this needed a
  small collision-lookup change).
  Sliding block chains: only the single block directly adjacent to Pengo is
  affected — the "block physics" is single-cell slide/crush only, no
  multi-block chain pushing.
- Pushing against the **outer wall** (Pengo facing the wall and pressing
  the action button with no block between): the wall vibrates briefly and
  stuns any Sno-Bee/Blob currently touching that wall segment for a few
  seconds (visually flashing). Stunned enemies can then be destroyed by
  crushing them with a block or simply walking into them.

### 3.3 Diamond blocks & bonus line
- Each round's map places exactly 3 diamond blocks (see §3.7 — positions
  come from the fixed per-round map data, not a generator). As established
  in §3.2, the player **can slide diamonds around like ice blocks, but
  never crush or otherwise destroy them** — this is what "cannot be
  crushed" in the source material means, and it's also the mechanism that
  makes the line bonus a player skill, not a fixed map property: maps are
  authored with the 3 diamonds *not* already in a line, so the player must
  maneuver them into alignment by pushing.
- Whenever the 3 diamonds become contiguous in one straight row or column
  (no ice, wall, or gap between them) for the first time in the round, a
  bonus fires once:
  - **10,000 points** if none of the 3 diamonds are adjacent to the outer
    wall.
  - **5,000 points** if at least one is adjacent to the outer wall.
  - All currently active Sno-Bees/Blobs are stunned for a few seconds.
- The scoring bonus can fire at most once per round (matching the
  original); re-forming the line later in the round has no further
  scoring effect but still triggers the enemy stun, which remains useful
  defensively.
- Since Sno-Bees/Blobs can crush *ice* (never diamonds) to chase Pengo,
  they can incidentally help or hinder line formation by clearing/blocking
  tiles adjacent to a diamond, but they never move the diamonds
  themselves.

### 3.4 Sno-Bees, eggs, and destruction
- Each round starts with some ice blocks marked as **egg blocks** (flash
  briefly during the `hatching` round-start phase, §3.8, to reveal which
  ones hold an egg). A subset of eggs hatch immediately into active
  Sno-Bees; the rest go back to looking like ordinary ice once the blink
  ends — **latent egg blocks are visually indistinguishable from plain
  ice for the rest of the round** (they only ever look different during
  that initial blink), matching the original arcade's "you can't tell
  which blocks have eggs until they start flashing."
- Destroying a Sno-Bee:
  - **Push a block into it.** Changed from an instant kill-on-contact: the
    Sno-Bee is now **carried along by the block** (visibly riding it,
    same slide speed) until the block reaches its final resting tile —
    only then is it squashed. If multiple Sno-Bees are lined up in the
    same push, all of them ride along and are squashed together at the
    end, still scored via the multi-kill table below. Implementation-wise,
    a carried enemy is flagged `beingCrushed` (still "alive" — so the
    round doesn't clear mid-ride — but excluded from all collision
    lookups until the squash resolves) and its own `Mover` is given a
    `slideTo` matching the remaining distance/duration of the block's
    slide, so it visually travels at the same speed the block does.
  - Crush an egg block before it hatches (destroys the egg outright) — 500
    points.
  - Stun it against a vibrating wall, then either crush it with a block
    (multi-kill table below applies) or simply walk into it while it's
    stunned — 100 points. (Same death animation as a block-crush — a
    deliberate simplification rather than two distinct visuals.)
  - Running into a **non-stunned** Sno-Bee/Blob costs Pengo a life instead.
- When an active Sno-Bee is destroyed, one latent egg (if any remain)
  hatches to replace it after a short delay, keeping enemy pressure
  roughly constant until eggs run out.
- **Multi-kill table** — crushing multiple Sno-Bees with a single sliding
  block (when they're lined up) scores exponentially rather than linearly:

  | Sno-Bees crushed in one hit | Points |
  |---|---|
  | 1 | 400 |
  | 2 | 1,600 |
  | 3 | 3,200 |
  | 4+ | 6,400 (doubling continues if ever reachable) |

  This table lives as a small array/lookup in `src/engine/` (indexed by
  kill count), not inline logic, so the values are easy to retune later.
  Scoring for a block-crush kill is now awarded when the squash actually
  resolves (block stops), not the instant the block first touches the
  enemy — matching the visible moment of death.
- Sno-Bee AI: wander/patrol the maze; occasionally attempt to path toward
  Pengo (chance controlled by the round's difficulty tier, §3.7); can
  crush ice blocks adjacent to them to clear a path (limited rate, so the
  board doesn't get destroyed instantly).
- **Proximity homing:** regardless of the difficulty tier's random chase
  chance, a Sno-Bee **always** paths toward Pengo whenever it's within a
  Chebyshev distance of 2 tiles (`max(|dx|, |dy|) ≤ 2` — roughly a 5×5
  square centered on Pengo), reverting to normal tier-based
  wander/chase-probability behavior once it drifts back out past that
  radius. This layers on top of the existing per-tier probability rather
  than replacing it — a Sno-Bee can still randomly decide to chase from
  farther away; within 2 tiles it's no longer random.
- **Round-clear condition, stated explicitly:** a round only ends once
  *every* Sno-Bee/Blob is dead **and** *every* egg has been resolved —
  either hatched-then-killed, or crushed outright before it hatched.
  Concretely: zero alive enemies, zero ice blocks still holding an
  unhatched egg, no hatch scheduled-but-not-yet-fired, and no squash
  scheduled-but-not-yet-resolved. A latent egg sitting unhatched is
  enough to hold the round open even with zero active enemies on the
  board — it will get its scheduled replacement hatch (below) and the
  player must deal with what emerges, or the player can pre-empt that
  entirely by crushing the egg block directly.
- **1-second pause before the round-clear banner shows:** once every one
  of the conditions above is satisfied *and* every death animation
  currently playing has finished, the engine waits an additional second
  before transitioning to the round-clear banner — so the last kill's
  animation has a moment to land before the score breakdown interrupts
  it, rather than the banner popping up the instant the last enemy's
  logical death registers.

### 3.5 Blob transformation
- A 2-minute round timer starts at round start. If the player hasn't
  cleared the round (destroyed all Sno-Bees/eggs) when it expires, all
  currently active Sno-Bees instantly become **Blobs**.
- Additionally: if destroying an enemy leaves exactly one active Sno-Bee
  remaining, that survivor becomes a Blob after a 12-second delay unless
  destroyed first. If a single action reduces the active count to zero
  (kills the last one directly) that's simply a round clear. If multiple
  Sno-Bees are destroyed at once and it leaves only one alive, it becomes a
  Blob immediately (no 12s delay) per the source material.
- Blobs move faster than Sno-Bees, ignore normal wander behavior, and
  drive in a straight line toward the nearest wall, crushing every ice
  block in their path. On reaching the outer wall they turn and move along
  it toward the nearest corner, then despawn on arrival.
- Blobs can still be destroyed the same ways as Sno-Bees (crushed by a
  sliding block, or run over while stunned — though Blobs are not
  stunnable by the wall-vibrate trick in this implementation, matching the
  original where Blobs are a late-round escape mechanism rather than a
  normal threat). Colliding with a live Blob still costs a life.
- The round ends once every Blob has despawned or been destroyed (or, if
  cleared earlier by destroying all eggs/Sno-Bees the normal way, the round
  ends immediately).

### 3.6 Round timing & scoring bonus
- If the player clears a round (all Sno-Bees, Blobs, and eggs gone) in
  **under 60 seconds**, they get a time bonus based on time remaining
  (e.g. proportional, up to a cap), matching the original's speed-bonus
  incentive.
- Score sources recap: crushing Sno-Bees (multi-kill table, §3.4), walking
  over a stunned Sno-Bee (100 pts, §3.4), crushing an egg (500 pts, §3.4),
  the diamond-line bonus (5,000/10,000 pts, §3.3), and the round-clear time
  bonus above.
- **Extra life bonus — changed to repeat every 30,000 points:** rather
  than a single one-time award, the player gains an extra life every time
  their cumulative score crosses another multiple of 30,000 (30,000;
  60,000; 90,000; …), for as long as the game continues. Implemented as a
  running "next threshold" counter that advances by 30,000 each time it's
  crossed, checked with a loop (not a single `if`) so a score jump that
  happened to cross more than one multiple at once still awards every
  life it passed, not just one.
- **Score gained must be visible at the moment it's earned** — when a
  Sno-Bee (or several at once) is crushed, a floating "+400"-style number
  appears at the kill location and rises/fades over about a second,
  rather than the player having to infer it from the HUD ticking up.
  Implemented as a small transient list of `{ x, y, text, elapsedMs }`
  popups in `GameEngine`, drawn by the renderer and discarded once their
  lifetime elapses. Applied to every point-scoring kill (multi-kill
  crushes and stunned walk-overs) as well as egg crushes and the diamond
  bonus, since it's the same mechanism throughout.

### 3.7 Rounds & maze data (fixed maps, not procedural)
- **Changed from the original plan:** 16 rounds, each using a **fixed,
  hand-authored maze** instead of a procedural generator. A 13×15 grid of
  interior tiles with only a handful of tile types (floor, ice,
  egg-bearing ice, diamond, Pengo's start) is small enough to author and
  eyeball directly, and it sidesteps the need to build and verify a
  reachability-checking generator — simpler and more predictable to build
  and test. The wall border itself is never part of the data (§3.1) — it's
  drawn by the engine around whatever the 13×15 matrix contains.
- **Data format:** one JSON file per round at `public/maps/round-01.json`
  … `round-16.json`, each a 13×15 matrix of interior tile codes plus
  metadata (Pengo start — always `(7, 7)` — diamond positions, egg
  positions, which eggs hatch immediately vs. stay latent). A short loader
  in `src/maze/` reads the matrix into the runtime tile model; no
  generation or solvability validation step is needed since every map is
  authored (and can be visually/manually verified) up front.
- **Initial content:** I'll author an initial set of 16 playable maps now
  (13×15 interior, start at (7,7), 3 diamonds placed off-line per §3.3,
  a scaled egg count per difficulty tier) as a first draft. You'll edit
  these to taste afterward — the JSON format is simple enough to hand-edit
  directly, and nothing else in the codebase needs to change when the map
  content changes.
- Rounds are grouped into **difficulty tiers** (e.g. rounds 1–4, 5–8, 9–12,
  13–16). Each tier's maps increase ice/egg density somewhat and each
  tier's *behavior config* increases: number of simultaneous Sno-Bees,
  Sno-Bee base speed, and how aggressively they crush ice to chase Pengo.
  Round 16 is the final round; after clearing it, the game shows a "loop
  complete" celebration and restarts the round cycle from round 1's maps
  with the difficulty tier continuing to scale slightly further
  indefinitely (endless mode) rather than hard-stopping, since arcade Pengo
  repeats indefinitely.
- **Intermissions:** after every second round (i.e. after rounds 2, 4, 6…),
  a short placeholder intermission animation plays (a simple canvas
  animation — e.g. Pengo and a Sno-Bee character doing a short scripted
  skit with a few frames of movement) before the next round loads. One of
  a small set (e.g. 3) of these animations is picked in rotation.

### 3.8 Round-start sequence

Each round now opens with a short scripted intro instead of dropping the
player straight into "playing" — four sub-phases, run in order as
distinct engine states:

1. **`curtain`** (~1.4s) — every tile initially renders as plain ice,
   regardless of what it actually is, as if the whole board were hidden
   behind a curtain. The curtain then "lifts" — implemented as a top-to-
   bottom wipe (a `curtainRevealProgress` 0→1 the renderer maps to "how
   many rows from the top are revealed") — and as each row is revealed,
   floor tiles show as open space and diamond tiles show their true
   sprite. Ice and egg-bearing-ice tiles look identical either side of
   the wipe (they already looked like plain ice), so nothing visibly
   changes for those cells. **Level-start music** plays through this
   phase. The game is fully frozen (no input processed) during `curtain`.
2. **`hatching`** (~1.3s) — once the curtain finishes, every egg-bearing
   ice block (both the ones about to hatch and the ones that will stay
   latent) blinks to reveal it holds an egg, matching the original's "a
   certain number of eggs hatch... while other blocks flash to indicate
   they contain eggs." **The player can move during this phase** (per
   your instruction) — Pengo's joystick/keyboard input is processed
   normally, but the push/crush button and enemy AI are not (there's
   nothing to push into yet — the Sno-Bees that will hatch don't exist
   as entities until the phase ends). At the end of `hatching`: eggs
   flagged to hatch immediately are removed and become active Sno-Bees;
   the rest just stop blinking and go back to looking like ordinary ice
   (still holding their latent egg internally for the later replacement-
   hatch mechanic, §3.4 — nothing about their data changes, only the
   blink stops).
3. **`fanfare`** (~1.8s) — a level-start fanfare jingle plays. **The game
   is fully frozen** (no input, no AI, no timers) for its duration — the
   traditional arcade "get ready" beat before real play begins.
4. **`playing`** — normal gameplay starts. This is also when the
   round-elapsed clock (§3.6's 60s time-bonus window and §3.5's 2-minute
   Blob timer) actually starts counting from zero — not at the top of
   `curtain` — so the intro sequence's fixed ~4.5s doesn't eat into the
   player's time budget.

## 4. Controls summary

| Input | Action |
|---|---|
| Joystick (touch, bottom-left) | Move Pengo (4-directional, snapped) |
| Action button (touch, bottom-right) | Push/slide or crush block ahead of Pengo |
| Arrow keys / WASD (keyboard) | Move Pengo |
| Space (keyboard) | Push/slide or crush block ahead |
| Pause button (HUD bar, top) | Opens pause overlay |

## 5. Game flow / screens

1. **Title screen:** Game title, "Tap to Play" (this tap also triggers the
   Fullscreen API request per §2.1), high-score table (top 5, from
   persistence port), brief control hint, and — if not already running as
   a standalone home-screen app — a one-time dismissible "Add to Home
   Screen for full-screen play" hint.
2. **Gameplay screen:** HUD (score, round number, pause button) at the
   very top; **lives shown as a row of small Pengo-icon glyphs** (one per
   remaining life) rather than a bare number — cropped from the same
   `pengo.png` idle-down frame via a CSS `background-position` offset, no
   separate asset needed; capped at a handful of visible icons with a
   `×N` fallback if the extra-life-every-30,000 bonus (§3.6) pushes the
   count past that so the HUD doesn't overflow. Maze fills the full stage
   width below the HUD, with nothing overlaid on top of the canvas
   (pause is in the HUD now, not floating over the stage). Joystick/
   action button control band below that (§2).
3. **Pause overlay:** Resume / Restart Round / Mute Toggle / Quit to Title.
4. **Intermission screen:** short animation, auto-advances to next round.
5. **Round-clear banner:** shows round score breakdown (kills, eggs, time
   bonus, diamond bonus) briefly before next round/intermission.
6. **Game over screen:** final score, updated high-score table, "Play
   Again" button back to title/gameplay.

## 6. Visual & audio style

### 6.1 Visual — animated 8-bit sprites
- **Changed from the original plan:** instead of flat vector shapes, all
  characters and interactive tiles are **animated pixel-art sprites** in an
  8-bit arcade style — Pengo, Sno-Bees, eggs (idle → crack → hatch), ice
  blocks (idle → crush-shatter), diamond blocks (idle → slide), and the
  wall-vibrate/stun effect.
- **Format:** hand-authored pixel-art sprite sheets as PNG files (indexed,
  small palette, nearest-neighbor scaling — no blur — to keep the 8-bit
  look crisp at any canvas zoom level), one sheet per entity, with a
  matching JSON metadata file describing frame rects, frame durations, and
  named animation clips (e.g. `pengo.png` + `pengo.json` with clips like
  `walk-down`, `walk-up`, `push`, `idle`). A small sprite-sheet
  loader/animator in `src/entities/` steps through frames on a timer and
  draws via `drawImage` with `image-rendering: pixelated` set on the
  canvas.
- Base tile size: 16×16px source art (matching classic 8-bit sprite scale),
  scaled up by an integer factor to fit the rendered tile size, keeping
  hard pixel edges.
- These sprite sheets are original pixel art created for this project
  (not extracted from the real ROM's graphics), styled to evoke the
  original's look and palette without copying its actual asset files.
- **Death animations:** Pengo, Sno-Bees/Blobs, and eggs each get a short
  `death` clip (a couple of frames — a "pop"/burst for enemies and eggs,
  a stumble for Pengo) that plays at the point of destruction instead of
  the sprite just vanishing outright. Implemented as a transient
  `deathEffects` list in `GameEngine` (`{ kind, x, y, elapsedMs }`,
  independent of the entity itself, since the entity is already removed
  from the active list at that point) — the renderer draws each one for
  its clip's duration, then it's dropped. Pengo's own death additionally
  holds the *actual* respawn (or game-over transition) back until the
  animation finishes, instead of respawning instantly.

### 6.2 Audio
- **Copyright note — important:** the original arcade's sound effects and
  music are © SEGA and still under copyright; the YouTube video you linked
  is someone else's recording of that copyrighted audio. I won't extract,
  transcribe, or closely recreate audio from that source — reproducing a
  distinctive copyrighted composition/sound design, even redrawn "by ear,"
  is still a copyright concern, and I have no license to use SEGA's audio.
- **Approach:** the game ships with **original placeholder audio files**
  — either silent/near-silent stub files or simple original chiptune-style
  effects I compose myself (not modeled on the specific SEGA recordings) —
  under clearly-named files you can freely replace with audio you have the
  rights to use (including the original ROM's audio, if you separately own
  a license/legal copy that permits your use of it).
- **Format:** compressed, browser-standard audio rather than raw `.wav`.
  Specifically **MP3** (`.mp3`) — universally supported including Safari/
  iPadOS, unlike Ogg Vorbis which Safari does not support. Files are small
  (short SFX, a few KB to low tens of KB each) so compression is mostly
  about using a standard, broadly-compatible container rather than saving
  bytes.
- **Placeholder file list** (`public/audio/`, `.mp3`, referenced by a
  constant map in `src/audio/` so swapping files needs no code changes):
  `background.mp3`, `move_step.mp3`, `push_block.mp3`, `crush_block.mp3`,
  `enemy_destroyed.mp3`, `egg_hatch.mp3`, `wall_stun.mp3`,
  `diamond_bonus.mp3`, `life_lost.mp3`, `round_clear.mp3`, `game_over.mp3`,
  `extra_life.mp3`, `level_start_music.mp3` (§3.8's `curtain` phase),
  `round_start_fanfare.mp3` (§3.8's `fanfare` phase).
- A mute toggle is available in the pause overlay and persisted to
  localStorage.

## 7. Persistence — ports & adapters

To keep a future move to a REST backend (or any other store) a drop-in
swap rather than a rewrite, score persistence is built as a **port
(interface) + adapter** pair, not a direct `localStorage` call scattered
through the UI/game code:

- **Port** — `src/persistence/scoreRepository.ts` defines the abstraction
  the rest of the app depends on, independent of storage mechanism:
  ```ts
  interface ScoreEntry { score: number; roundReached: number; achievedAt: string; }

  interface ScoreRepository {
    getTopScores(limit: number): Promise<ScoreEntry[]>;
    submitScore(entry: ScoreEntry): Promise<void>;
  }
  ```
  (Methods are `async` from day one even though the localStorage adapter
  is synchronous under the hood — this is what lets a future network
  adapter slot in without changing every call site.)
- **Adapter (v1)** — `src/persistence/localStorageScoreRepository.ts`
  implements `ScoreRepository` by reading/writing a JSON blob under a
  single localStorage key, sorting and truncating to the top 5.
- **Adapter (future, not built now)** — a `RestScoreRepository`
  implementing the same interface against a backend API would be the only
  new file needed; UI/game code that depends on `ScoreRepository` doesn't
  change at all.
- A tiny composition point (e.g. in `main.ts`) picks which adapter to
  construct and injects it into the UI/game code — the rest of the
  codebase only ever imports the `ScoreRepository` type, never
  `localStorage` or the concrete adapter directly.
- Same treatment for the mute preference — a small `SettingsRepository`
  port with a `localStorage`-backed adapter, for consistency.

### 7.1 Offline-safe score submission queue

A future `RestScoreRepository` can fail or be unreachable (offline,
backend down, flaky connection) at the exact moment a game ends — losing
a just-earned high score to a failed network call would be a bad
experience. Rather than bake retry logic into every future adapter, a
**queueing decorator** sits between the game and whichever repository is
actually configured:

- `src/persistence/QueuedScoreRepository.ts` implements the same
  `ScoreRepository` port and wraps an inner repository. `submitScore`
  never calls the inner repository directly — it first appends the entry
  to a durable **local queue** (its own small localStorage-backed list,
  independent of whatever the inner adapter uses for storage), then
  attempts to flush the queue in order.
- **Flushing** walks the queue from the front, calling the inner
  repository's `submitScore` for each entry; a successful call removes
  that entry and moves to the next, but the **first failure stops the
  flush** for this pass (assumed offline/unreachable) and leaves the
  remaining entries queued for the next attempt — a later `submitScore`
  call, an app-startup flush, or a `window online` event listener, all of
  which retry the same flush.
- `getTopScores` passes straight through to the inner repository — reading
  scores isn't something that needs offline queueing the same way.
- **For v1** the inner repository is the synchronous localStorage
  adapter, which never actually fails, so the queue flushes immediately
  every time and is invisible in practice — but the decorator is in place
  now specifically so that swapping in a `RestScoreRepository` later
  needs no new offline-handling code, only the adapter itself.
- `main.ts`'s composition point wraps whichever adapter it constructs in
  `QueuedScoreRepository` before handing it to the engine/UI, so the rest
  of the app only ever sees the `ScoreRepository` interface either way.

## 8. Deployment (documented in `pengo/README.md`)

The build output (`vite build`) is a plain static bundle, so any static
host works. The README will include step-by-step deploy instructions for:

1. **GitHub Pages** — build via a GitHub Actions workflow (or local `vite
   build` + `gh-pages` branch push), served from `artsa/arcade-games`'s
   Pages settings, base-path configured for the `/pengo/` subpath.
2. **Cloudflare Pages** — connect the repo, build command `npm run
   build`, output directory `dist`, free tier.
3. **UpCloud** — via Managed Object Storage's static-website feature
   (upload `dist/`, set `index.html` as the index document). Note:
   **UpCloud does not have a permanent free tier for this** — Object
   Storage is billed from the start (their static-hosting docs quote
   roughly €5/month for a small bucket); worth documenting anyway since
   you named it, but flagging the cost expectation up front.
4. **A genuinely free European provider — Codeberg Pages.** I looked for a
   purely-European-owned host with an actual permanent (not trial-credit)
   free tier for static/SPA sites. Most European PaaS/CDN options I found
   (UpCloud, Clever Cloud, Scaleway, Bunny.net) are inexpensive but
   paid-from-day-one, not free-forever. **Codeberg Pages** is the
   exception: Codeberg is a German non-profit (Codeberg e.V., Berlin),
   donation-funded, and Codeberg Pages hosts static sites (including SPAs
   — anything that's just HTML/CSS/JS) straight from a git repo for free,
   the same way GitHub Pages does. I'll document deploying `dist/` there
   as the 4th target.
   - Sources: [UpCloud static hosting](https://upcloud.com/solutions/object-storage-static-hosting/), [Codeberg Pages docs](https://docs.codeberg.org/codeberg-pages/), [Bunny.net review](https://www.bitdoze.com/bunny-net-review/), [Clever Cloud free tier discussion](https://www.clever.cloud/blog/company/2015/04/14/why-isnt-t-there-a-free-tier-in-clever-cloud/).

## 9. Non-goals (explicitly out of scope for v1)

- Multiplayer / two-player mode.
- Verified byte-for-byte reproduction of the original's exact 16 ROM maze
  layouts (see §3.7 — we author 16 original-in-spirit fixed maps unless
  you supply real matrix data).
- Exact frame-perfect timing/scoring parity with the original arcade ROM.
- Reproducing the original's actual copyrighted audio (see §6.2).
- Full 6 unique hand-animated intermission cartoons (we use a small set of
  simple placeholder animations instead).

## 10. Open implementation risks / things to validate during build

- Touch joystick responsiveness and snapping feel on real iPad Safari
  (will test via the dev server; iPad hardware testing not available in
  this environment, so behavior will be validated via desktop browser
  touch emulation and pointer-event logic review).
- Authoring 16 fixed maps by hand takes some care to keep every round
  fully reachable and winnable — each map gets a manual reachability
  eyeball-check (and ideally a quick flood-fill sanity script run once
  during authoring, even though there's no runtime generator to validate).
- Balancing difficulty tiers across 16+ endless rounds will be approximate
  and tunable via a small config table rather than exhaustively
  playtested.
- Producing 8-bit pixel-art sprite sheets and their frame metadata by hand
  for every entity/animation is more asset-authoring work than flat vector
  shapes — will scope an initial pass covering the required animation
  states in §6.1 and iterate.

