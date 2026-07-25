# Pengo — Design Document

Status: **Draft for approval**

A single-page web reimplementation of the 1982 Sega arcade game *Pengo*, built
to be played with touch controls on an iPad (also playable on desktop with a
keyboard, for development/testing).

This document reflects the decisions made in the clarification Q&A and is the
basis for implementation. Once approved, no further scope questions should be
needed to build the first playable version.

## 1. Tech stack & project layout

- **Stack:** Vite + TypeScript, rendering via HTML5 Canvas 2D. No UI
  framework — the HUD, joystick, and buttons are DOM/CSS elements layered
  over the canvas; the game world itself is drawn on canvas.
- **No backend.** Fully static SPA, deployable to any static host (GitHub
  Pages, Netlify, etc.).
- **Repo layout** (this repo hosts multiple arcade games):
  ```
  /                       repo root
    README.md             index of games in this repo
    LICENSE
    /pengo/
      README.md            how to play + how to run this game
      CONTRIBUTING.md       dev workflow for this game
      DESIGN.md             this document
      package.json
      vite.config.ts
      tsconfig.json
      index.html
      src/
        main.ts
        engine/            game loop, state machine
        maze/              maze generation & tile model
        entities/           Pengo, Sno-Bee, Blob, Egg, Ice/Diamond blocks
        input/              keyboard + virtual joystick/button handling
        audio/              Web Audio synth effects
        ui/                 HUD, title/pause/game-over overlays, intermissions
        persistence/        localStorage high scores
      public/
  ```
- Future games added to this repo would follow the same
  `/<game-name>/{README,CONTRIBUTING,package.json,src}` pattern; the root
  README becomes an index linking to each game's folder.

## 2. Target platform & layout

- **Primary target:** iPad, Safari, landscape orientation, touch input.
- **Secondary target:** Desktop browser with keyboard (arrow keys / WASD to
  move, Space to push/crush) — for development convenience, not the primary
  UX.
- **Orientation:** Landscape only. If the viewport is taller than it is wide
  (portrait), the game pauses and shows a full-screen "Please rotate your
  iPad to landscape" prompt with a rotate icon, resuming automatically once
  landscape is detected.
- **Layout:** Fixed arcade-style aspect ratio (4:3-ish play field, similar to
  the original's vertical-feeling grid but placed in a landscape frame with
  the maze centered and HUD/controls around it). Canvas scales via CSS to
  fit the viewport while preserving aspect ratio (letterboxed if needed).
- **On-screen controls (touch):**
  - Bottom-left: a virtual analog joystick (a base circle + draggable
    thumbstick). Because the game grid only needs 4-directional input, the
    joystick's drag vector is snapped to the dominant of up/down/left/right
    (dead zone near center = no input).
  - Bottom-right: one primary action button ("PUSH/CRUSH"). A second small
    button may be added for pause, but the core action is a single button
    as specified.
  - Controls are implemented with pointer events (`pointerdown/move/up`),
    so they work with touch, mouse, and Pencil alike.

## 3. Core mechanics

### 3.1 Grid & movement
- The maze is a fixed-size tile grid (e.g. 15 columns × 11 rows of playable
  tiles, bordered by an indestructible outer wall — matching the original's
  proportions).
- Pengo moves one tile at a time in 4 directions, animated as a smooth
  slide between tiles (not instant teleport) at a constant speed. Only one
  directional input is honored at a time (last pressed / joystick
  direction wins).
- Diagonal movement is not possible (matches original).

### 3.2 Ice blocks & action button
- Holding/pressing the action button while facing a block:
  - If the tile beyond the block (in the facing direction) is **empty**,
    the block **slides** away from Pengo until it hits a wall, another
    block, an egg block, or an enemy, then stops. It slides at a fast but
    visible speed (a few tiles per second) so collisions are readable.
  - If the tile beyond the block is **occupied** (wall, block, or the
    block is against the maze border), the block is **crushed instead**
    (destroyed in place) rather than sliding.
  - If the space directly in front of Pengo is empty (no block), pressing
    the button does nothing (per the original, the button only acts on a
    block directly ahead).
- A sliding block that hits a Sno-Bee/Blob/egg-block destroys it (see 3.4).
  Sliding block chains: only the single block directly adjacent to Pengo is
  affected — the "block physics" is single-cell slide/crush only, no
  multi-block chain pushing.
- Pushing against the **outer wall** (Pengo facing the wall and pressing
  the action button with no block between): the wall vibrates briefly and
  stuns any Sno-Bee/Blob currently touching that wall segment for a few
  seconds (visually flashing). Stunned enemies can then be destroyed by
  crushing them with a block or simply walking into them.

### 3.3 Diamond blocks & bonus line
- Each round places exactly 3 indestructible diamond blocks in the maze.
  They cannot be crushed or slid — the action button has no effect on
  them, and they never move once placed.
- To keep the bonus achievable through player skill (not just luck of
  generation), the maze generator places the 3 diamonds **one straight
  line-slot apart with ice blocks filling the gaps between/around them**
  (never already fully aligned with an open line at round start). The
  player must slide those intervening ice blocks out of the row/column
  (crushing or sliding them elsewhere) so that all 3 diamonds end up
  contiguous in one straight line with no ice or wall gaps between them.
- The game checks for line formation every time an ice block adjacent to
  the diamonds' row/column is removed. When the 3 diamonds are contiguous
  in a straight line for the first time in the round, the bonus fires
  once:
  - **10,000 points** if none of the 3 diamonds are adjacent to the outer
    wall.
  - **5,000 points** if at least one is adjacent to the outer wall.
  - All currently active Sno-Bees/Blobs are stunned for a few seconds.
- The bonus can fire at most once per round (matching the original);
  forming the line again afterward has no additional scoring effect but
  still stuns enemies, which remains useful defensively.

### 3.4 Sno-Bees, eggs, and destruction
- Each round starts with some ice blocks marked as **egg blocks** (flash
  briefly at round start to reveal). A subset of eggs hatch immediately
  into active Sno-Bees; the rest remain latent.
- Destroying a Sno-Bee:
  - Crush it with a sliding ice block (block must hit the tile it occupies).
  - Crush an egg block before it hatches (destroys the egg outright).
  - Stun it against a vibrating wall, then walk into it (or crush it) to
    destroy it.
  - Running into a **non-stunned** Sno-Bee/Blob costs Pengo a life instead.
- When an active Sno-Bee is destroyed, one latent egg (if any remain)
  hatches to replace it after a short delay, keeping enemy pressure
  roughly constant until eggs run out.
- Crushing multiple Sno-Bees with a single sliding block (if they're lined
  up) awards an escalating bonus (e.g. 400/800/1600/3200 for 1/2/3/4 in one
  hit, matching the original's doubling bonus pattern).
- Sno-Bee AI: wander/patrol the maze; occasionally attempt to path toward
  Pengo; can crush ice blocks adjacent to them to clear a path (limited
  rate, so the board doesn't get destroyed instantly).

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
- Score sources: crushing enemies (with multi-kill bonus), crushing eggs,
  diamond-line bonus, round-clear time bonus.
- **Extra life bonus:** one extra life is awarded the first time the
  player's score crosses a fixed threshold (e.g. 20,000 points) — one-time
  per game.

### 3.7 Rounds & difficulty scaling
- 16 total rounds. Each round's maze is **procedurally generated** (random
  wall/ice layout within constraints: guaranteed reachability, a fixed
  budget of ice blocks vs. open floor, 3 diamond placements, a set number
  of egg blocks).
- Rounds are grouped into **difficulty tiers** (e.g. rounds 1–4, 5–8, 9–12,
  13–16). Each tier increases: number of simultaneous Sno-Bees, Sno-Bee
  base speed, and how aggressively they crush ice to chase Pengo. Round 16
  is the final round; after clearing it, the game shows a "loop complete"
  celebration and restarts the round cycle at round 1's difficulty tier
  progression continuing to scale slightly further indefinitely (endless
  mode) rather than hard-stopping, since arcade Pengo repeats indefinitely.
- **Intermissions:** after every second round (i.e. after rounds 2, 4, 6…),
  a short placeholder intermission animation plays (a simple canvas
  animation — e.g. Pengo and a Sno-Bee character doing a short scripted
  skit with a few frames of movement) before the next round loads. One of
  a small set (e.g. 3) of these animations is picked in rotation.

## 4. Controls summary

| Input | Action |
|---|---|
| Virtual joystick (touch, bottom-left) | Move Pengo (4-directional, snapped) |
| Action button (touch, bottom-right) | Push/slide or crush block ahead of Pengo |
| Arrow keys / WASD (keyboard) | Move Pengo |
| Space (keyboard) | Push/slide or crush block ahead |
| Pause button (small, top corner or near action button) | Opens pause overlay |

## 5. Game flow / screens

1. **Title screen:** Game title, "Tap to Play", high-score table (top 5,
   from localStorage), brief control hint.
2. **Rotate prompt:** overlays everything if in portrait orientation.
3. **Gameplay screen:** canvas maze + HUD (score, lives, round number,
   round timer) + joystick/button overlay.
4. **Pause overlay:** Resume / Restart Round / Mute Toggle / Quit to Title.
5. **Intermission screen:** short animation, auto-advances to next round.
6. **Round-clear banner:** shows round score breakdown (kills, eggs, time
   bonus, diamond bonus) briefly before next round/intermission.
7. **Game over screen:** final score, updated high-score table, "Play
   Again" button back to title/gameplay.

## 6. Visual & audio style

- **Visual:** flat-color geometric/vector shapes drawn on canvas (no image
  assets) — e.g. Pengo as a rounded blue/white penguin shape, Sno-Bees as
  yellow/black rounded bee shapes, ice blocks as light-blue rounded
  squares, diamond blocks as white blocks with a diamond glyph, walls as
  dark blue beveled tiles — evoking the original's palette without needing
  external art files.
- **Audio:** synthesized via Web Audio `OscillatorNode`/`GainNode` (no
  audio files) for: move-step tick, block push, block crush, enemy
  destroyed, egg hatch, wall-stun vibrate, diamond bonus jingle, life-lost
  sound, round-clear jingle, game-over jingle. A mute toggle is available
  in the pause overlay and persisted to localStorage.

## 7. Persistence

- `localStorage` key storing top 5 high scores (name optional / just score
  + round reached + date), read on title screen, written on game over.
- Mute preference also persisted.

## 8. Non-goals (explicitly out of scope for v1)

- Multiplayer / two-player mode.
- Authentic reproduction of the original's exact 16 fixed maze layouts
  (we procedurally generate instead).
- Exact frame-perfect timing/scoring parity with the original arcade ROM.
- Full 6 unique hand-animated intermission cartoons (we use a small set of
  simple placeholder animations instead).

## 9. Open implementation risks / things to validate during build

- Touch joystick responsiveness and snapping feel on real iPad Safari
  (will test via the dev server; iPad hardware testing not available in
  this environment, so behavior will be validated via desktop browser
  touch emulation and pointer-event logic review).
- Maze generator must guarantee solvability (no fully sealed-off enemy or
  softlock states) — will include a validation pass (flood-fill
  reachability check) when generating each round.
- Balancing difficulty tiers across 16+ endless rounds will be approximate
  and tunable via a small config table rather than exhaustively
  playtested.

---

**Please review and confirm this design (or request changes) before I
begin implementation.**
