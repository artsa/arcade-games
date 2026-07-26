# Pengo — Design Document

Status: **Draft for approval**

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
        persistence/        localStorage high scores
      public/
        maps/              one JSON file per round, the 13×15 tile matrix
        sprites/           8-bit sprite sheets (PNG) + animation metadata
        audio/             compressed sound files (see §6)
  ```
- Future games added to this repo would follow the same
  `/<game-name>/{README,CONTRIBUTING,package.json,src}` pattern; the root
  README becomes an index linking to each game's folder.

## 2. Target platform & layout

- **Primary target:** iPad, Safari, touch input.
- **Secondary target:** Desktop browser with keyboard (arrow keys / WASD to
  move, Space to push/crush) — for development convenience, not the primary
  UX.
- **Orientation: pending your decision.** The original arcade cabinet ran
  portrait, and the 13×15 maze grid (see §3.1) is itself taller than it is
  wide, which fits a portrait screen closely. Landscape keeps the joystick
  and button fully off the play field (in the side margins) at the cost of
  pillarboxing the maze smaller and requiring a rotate-prompt, since iPads
  rest in portrait by default. See the wireframe comparison delivered
  alongside this document for both layouts side by side — **please pick
  one before implementation starts**; §5 and the control layout below
  assume whichever is chosen.
  - If **landscape** is chosen: viewport taller than wide (portrait) shows
    a full-screen "please rotate to landscape" prompt with a rotate icon,
    resuming automatically once landscape is detected.
  - If **portrait** is chosen: no rotate-prompt is needed; the control
    strip sits below the maze instead of beside it.
- **Layout:** Fixed arcade-style aspect ratio play field. Canvas scales via
  CSS to fit the viewport while preserving aspect ratio (letterboxed if
  needed).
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
- The maze is a fixed **13 columns × 15 rows** tile grid, bordered by an
  indestructible outer wall, matching the original arcade's field size.
  Pengo's start tile is `(7, 7)` with `(0, 0)` at the top-left corner, for
  every round (this is baked into the per-round map data — see §3.7).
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

### 3.7 Rounds & maze data (fixed maps, not procedural)
- **Changed from the original plan:** 16 rounds, each using a **fixed,
  hand-authored maze** instead of a procedural generator. A 13×15 grid with
  only a handful of tile types (wall border, floor, ice, egg-bearing ice,
  diamond, Pengo's start) is small enough to author and eyeball directly,
  and it sidesteps the need to build and verify a reachability-checking
  generator — simpler and more predictable to build and test.
- **Data format:** one JSON file per round at `public/maps/round-01.json`
  … `round-16.json`, each a 13×15 matrix of tile codes plus metadata
  (Pengo start — always `(7, 7)` — diamond positions, egg positions, which
  eggs hatch immediately vs. stay latent). A short loader in `src/maze/`
  reads the matrix into the runtime tile model; no generation or
  solvability validation step is needed since every map is authored
  (and can be visually/manually verified) up front.
- **Where the map content comes from:** I don't have a verified, exact
  tile-for-tile record of Sega's 16 original ROM layouts to reproduce
  byte-perfect, so I'd author 16 original-in-spirit layouts (following the
  13×15 size, border wall, start position, and general density/diamond
  placement conventions described in this doc) rather than claim an exact
  reproduction. If you have (or want to hand-produce) the real matrices —
  in CSV, JSON, or any format — I can write the loader against that format
  instead and swap them in directly; that'd give an authentically accurate
  set rather than my approximation. **Let me know which you'd prefer.**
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
2. **Rotate prompt:** only applies if landscape is the chosen orientation
   (§2) — overlays everything while the device is held the "wrong" way.
3. **Gameplay screen:** canvas maze + HUD (score, lives, round number,
   round timer) + joystick/button overlay.
4. **Pause overlay:** Resume / Restart Round / Mute Toggle / Quit to Title.
5. **Intermission screen:** short animation, auto-advances to next round.
6. **Round-clear banner:** shows round score breakdown (kills, eggs, time
   bonus, diamond bonus) briefly before next round/intermission.
7. **Game over screen:** final score, updated high-score table, "Play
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
  `extra_life.mp3`.
- A mute toggle is available in the pause overlay and persisted to
  localStorage.

## 7. Persistence

- `localStorage` key storing top 5 high scores (name optional / just score
  + round reached + date), read on title screen, written on game over.
- Mute preference also persisted.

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

---

**Please review and confirm this design (or request changes) before I
begin implementation.**
