#!/usr/bin/env node
// One-off authoring tool: writes the initial 16 public/maps/round-NN.json
// files. This is NOT part of the shipped app (maps are fixed data once
// written — see DESIGN.md §3.7) — it's just a faster starting point than
// hand-typing 16 grids, meant to be edited by hand afterward.
//
// Usage: node tools/generate-maps.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "..", "public", "maps");

const COLS = 13;
const ROWS = 15;
const START = { x: 7, y: 7 };

const FLOOR = 0;
const ICE = 1;
const EGG_ICE = 2;
const DIAMOND = 3;

// Simple deterministic PRNG (mulberry32) so re-running reproduces the same
// output until someone deliberately changes SEED or ROUND count.
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function inBounds(x, y) {
  return x >= 0 && x < COLS && y >= 0 && y < ROWS;
}

/** Lattice base layout: floor corridors every 3rd row/col, ice fills the
 * 2x2-ish blocks between them, offset varies per round for visual variety. */
function buildBaseGrid(round, rng) {
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(ICE));
  const rowOffset = round % 3;
  const colOffset = Math.floor(round / 3) % 3;

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const corridorRow = (y + rowOffset) % 3 === 0;
      const corridorCol = (x + colOffset) % 3 === 0;
      if (corridorRow || corridorCol) grid[y][x] = FLOOR;
    }
  }

  // Punch a few extra random floor cells into solid ice blocks for variety.
  const extraPunches = 4 + Math.floor(rng() * 4);
  for (let i = 0; i < extraPunches; i++) {
    const x = 1 + Math.floor(rng() * (COLS - 2));
    const y = 1 + Math.floor(rng() * (ROWS - 2));
    grid[y][x] = FLOOR;
  }

  // Guarantee the player start tile and a small clearing around it are open.
  grid[START.y][START.x] = FLOOR;
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const nx = START.x + dx;
    const ny = START.y + dy;
    if (inBounds(nx, ny)) grid[ny][nx] = FLOOR;
  }

  return grid;
}

function placeDiamonds(grid, rng) {
  const iceCells = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (grid[y][x] === ICE) iceCells.push({ x, y });
    }
  }

  function isAlignedTriple(a, b, c) {
    const sameRow = a.y === b.y && b.y === c.y;
    const sameCol = a.x === b.x && b.x === c.x;
    if (!sameRow && !sameCol) return false;
    // "Aligned" (already forming the bonus line) only if contiguous with no
    // gaps — that's the case we want to AVOID at round start (DESIGN.md §3.3).
    const coords = sameRow ? [a.x, b.x, c.x] : [a.y, b.y, c.y];
    coords.sort((p, q) => p - q);
    return coords[1] === coords[0] + 1 && coords[2] === coords[1] + 1;
  }

  let picked = [];
  for (let attempt = 0; attempt < 200; attempt++) {
    picked = [];
    const pool = [...iceCells];
    for (let i = 0; i < 3 && pool.length > 0; i++) {
      const idx = Math.floor(rng() * pool.length);
      picked.push(pool.splice(idx, 1)[0]);
    }
    if (picked.length === 3 && !isAlignedTriple(picked[0], picked[1], picked[2])) {
      break;
    }
  }

  for (const { x, y } of picked) grid[y][x] = DIAMOND;
  return picked;
}

function placeEggs(grid, count, rng) {
  const iceCells = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (grid[y][x] === ICE) iceCells.push({ x, y });
    }
  }
  const eggs = [];
  for (let i = 0; i < count && iceCells.length > 0; i++) {
    const idx = Math.floor(rng() * iceCells.length);
    const { x, y } = iceCells.splice(idx, 1)[0];
    grid[y][x] = EGG_ICE;
    eggs.push({ x, y, hatchesImmediately: i < Math.ceil(count / 2) });
  }
  return eggs;
}

function eggCountForRound(round) {
  if (round <= 4) return 4;
  if (round <= 8) return 6;
  if (round <= 12) return 8;
  return 10;
}

mkdirSync(OUT_DIR, { recursive: true });

for (let round = 1; round <= 16; round++) {
  const rng = mulberry32(round * 7919 + 13);
  const grid = buildBaseGrid(round, rng);
  const diamonds = placeDiamonds(grid, rng);
  const eggs = placeEggs(grid, eggCountForRound(round), rng);

  const data = {
    round,
    cols: COLS,
    rows: ROWS,
    playerStart: { ...START },
    tiles: grid,
    eggs,
    diamonds,
  };

  const fileName = `round-${String(round).padStart(2, "0")}.json`;
  writeFileSync(join(OUT_DIR, fileName), JSON.stringify(data, null, 2) + "\n");
  console.log(`wrote ${fileName} (eggs=${eggs.length}, diamonds=${diamonds.length})`);
}
