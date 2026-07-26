/** Interior playable field size — the wall border is implicit, drawn one tile
 * deep around this and never part of map data. See DESIGN.md §3.1. */
export const COLS = 13;
export const ROWS = 15;

export const PLAYER_START = { x: 7, y: 7 } as const;

/** Tile codes used in the round-NN.json matrices (interior tiles only). */
export const TileCode = {
  FLOOR: 0,
  ICE: 1,
  EGG_ICE: 2,
  DIAMOND: 3,
} as const;
export type TileCode = (typeof TileCode)[keyof typeof TileCode];

export interface Vec2 {
  x: number;
  y: number;
}

export interface EggSpec extends Vec2 {
  hatchesImmediately: boolean;
}

/** On-disk shape of public/maps/round-NN.json — hand-editable. */
export interface RoundMapData {
  round: number;
  cols: typeof COLS;
  rows: typeof ROWS;
  playerStart: Vec2;
  /** rows[y][x], each cell a TileCode. */
  tiles: TileCode[][];
  eggs: EggSpec[];
  diamonds: Vec2[];
}
