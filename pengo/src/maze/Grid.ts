import { COLS, ROWS, TileCode, type RoundMapData } from "./types";

export type BlockKind = "ice" | "diamond";

export interface EggState {
  hatchesImmediately: boolean;
}

export interface Block {
  kind: BlockKind;
  egg: EggState | null;
}

/** Mutable runtime board built from a RoundMapData. Cells hold movable
 * Block objects (or null = open floor); the outer wall is implicit — any
 * coordinate outside [0,COLS)x[0,ROWS) is treated as solid wall. See
 * DESIGN.md §3.1. */
export class Grid {
  readonly cols = COLS;
  readonly rows = ROWS;
  private cells: (Block | null)[][];

  constructor(map: RoundMapData) {
    this.cells = Array.from({ length: ROWS }, () => Array<Block | null>(COLS).fill(null));
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const code = map.tiles[y]?.[x] ?? TileCode.FLOOR;
        this.setCellAt(x, y, this.blockForCode(code));
      }
    }
    for (const egg of map.eggs) {
      const block = this.cellAt(egg.x, egg.y);
      if (block && block.kind === "ice") {
        block.egg = { hatchesImmediately: egg.hatchesImmediately };
      }
    }
  }

  /** Cells are always fully populated (constructor fills every row/col),
   * so indexing here is safe — this centralizes the non-null assertion
   * that `noUncheckedIndexedAccess` otherwise requires at every call. */
  private cellAt(x: number, y: number): Block | null {
    return this.cells[y]![x]!;
  }

  private setCellAt(x: number, y: number, value: Block | null): void {
    this.cells[y]![x] = value;
  }

  private blockForCode(code: TileCode): Block | null {
    switch (code) {
      case TileCode.ICE:
      case TileCode.EGG_ICE:
        return { kind: "ice", egg: null };
      case TileCode.DIAMOND:
        return { kind: "diamond", egg: null };
      case TileCode.FLOOR:
      default:
        return null;
    }
  }

  isInBounds(x: number, y: number): boolean {
    return x >= 0 && x < this.cols && y >= 0 && y < this.rows;
  }

  /** True for the implicit border wall (out of bounds) — never for cells
   * inside the interior, since there is no other permanent wall tile. */
  isWall(x: number, y: number): boolean {
    return !this.isInBounds(x, y);
  }

  isFloor(x: number, y: number): boolean {
    return this.isInBounds(x, y) && this.cellAt(x, y) === null;
  }

  blockAt(x: number, y: number): Block | null {
    if (!this.isInBounds(x, y)) return null;
    return this.cellAt(x, y);
  }

  /** Moves a block from (fromX,fromY) to an adjacent empty (toX,toY). */
  moveBlock(fromX: number, fromY: number, toX: number, toY: number): void {
    const block = this.cellAt(fromX, fromY);
    this.setCellAt(fromX, fromY, null);
    this.setCellAt(toX, toY, block);
  }

  /** Destroys (crushes) the ice block at (x,y). No-op for diamonds/floor —
   * callers should check blockAt(...).kind === "ice" first. */
  removeBlock(x: number, y: number): Block | null {
    const block = this.cellAt(x, y);
    this.setCellAt(x, y, null);
    return block;
  }

  /** All currently-placed diamond positions, for the bonus-line check. */
  diamondPositions(): { x: number; y: number }[] {
    const result: { x: number; y: number }[] = [];
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (this.cellAt(x, y)?.kind === "diamond") result.push({ x, y });
      }
    }
    return result;
  }

  /** Ice blocks still holding an egg (existence of `.egg` means "not yet
   * hatched" — a hatched egg's block is removed the same instant it
   * hatches, see GameEngine.processPendingHatches). */
  latentEggPositions(): { x: number; y: number; block: Block }[] {
    const result: { x: number; y: number; block: Block }[] = [];
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const block = this.cellAt(x, y);
        if (block?.egg) result.push({ x, y, block });
      }
    }
    return result;
  }

  forEachCell(fn: (x: number, y: number, block: Block | null) => void): void {
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        fn(x, y, this.cellAt(x, y));
      }
    }
  }
}
