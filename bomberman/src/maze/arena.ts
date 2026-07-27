import { Grid } from "./Grid";
import { COLS, ROWS, TileType, type GridPos } from "./types";

const BREAKABLE_DENSITY = 0.75;

/** Interior corner spawn points and the two tiles kept clear next to each,
 * so no player/enemy spawns boxed in by chance. */
const PLAYER_SPAWN: GridPos = { col: 1, row: 1 };
const ENEMY_SPAWNS: GridPos[] = [
  { col: COLS - 2, row: 1 },
  { col: 1, row: ROWS - 2 },
  { col: COLS - 2, row: ROWS - 2 },
];

/** Clear tiles directly adjacent (in-bounds, cardinal) to each spawn point. */
function safeZoneNeighbors(): GridPos[] {
  const zones: GridPos[] = [];
  for (const spawn of [PLAYER_SPAWN, ...ENEMY_SPAWNS]) {
    zones.push(spawn);
    zones.push({ col: spawn.col + (spawn.col === 1 ? 1 : -1), row: spawn.row });
    zones.push({ col: spawn.col, row: spawn.row + (spawn.row === 1 ? 1 : -1) });
  }
  return zones;
}

export interface Arena {
  grid: Grid;
  playerSpawn: GridPos;
  enemySpawns: GridPos[];
}

export function generateArena(random: () => number = Math.random): Arena {
  const tiles: TileType[] = new Array(COLS * ROWS).fill(TileType.Floor);

  const set = (pos: GridPos, type: TileType) => {
    tiles[pos.row * COLS + pos.col] = type;
  };

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const isBorder = row === 0 || row === ROWS - 1 || col === 0 || col === COLS - 1;
      const isPillar = row % 2 === 0 && col % 2 === 0;
      if (isBorder || isPillar) {
        set({ col, row }, TileType.Indestructible);
      }
    }
  }

  const clear = new Set(safeZoneNeighbors().map((p) => `${p.col},${p.row}`));

  for (let row = 1; row < ROWS - 1; row++) {
    for (let col = 1; col < COLS - 1; col++) {
      const pos = { col, row };
      if (tiles[row * COLS + col] !== TileType.Floor) continue; // already a pillar
      if (clear.has(`${col},${row}`)) continue;
      if (random() < BREAKABLE_DENSITY) set(pos, TileType.Breakable);
    }
  }

  return {
    grid: new Grid(tiles),
    playerSpawn: PLAYER_SPAWN,
    enemySpawns: ENEMY_SPAWNS,
  };
}
