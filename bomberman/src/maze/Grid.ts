import { COLS, ROWS, TileType, type GridPos } from "./types";

/** The 13x11 tile grid: border + alternating pillars are fixed, the rest
 * of the tiles are seeded as floor/breakable by maze/arena.ts. */
export class Grid {
  private readonly tiles: TileType[];

  constructor(tiles: TileType[]) {
    if (tiles.length !== COLS * ROWS) {
      throw new Error(`Grid expects ${COLS * ROWS} tiles, got ${tiles.length}`);
    }
    this.tiles = tiles;
  }

  inBounds(pos: GridPos): boolean {
    return pos.col >= 0 && pos.col < COLS && pos.row >= 0 && pos.row < ROWS;
  }

  tileAt(pos: GridPos): TileType {
    if (!this.inBounds(pos)) return TileType.Indestructible;
    return this.tiles[pos.row * COLS + pos.col]!;
  }

  isWalkable(pos: GridPos): boolean {
    return this.tileAt(pos) === TileType.Floor;
  }

  /** Breaks a breakable wall into floor. No-op if the tile isn't breakable. */
  breakWall(pos: GridPos): boolean {
    if (!this.inBounds(pos)) return false;
    const idx = pos.row * COLS + pos.col;
    if (this.tiles[idx] !== TileType.Breakable) return false;
    this.tiles[idx] = TileType.Floor;
    return true;
  }

  /** Blocks movement/blast propagation: pillars, border, and breakable walls. */
  isSolid(pos: GridPos): boolean {
    return this.tileAt(pos) !== TileType.Floor;
  }
}
