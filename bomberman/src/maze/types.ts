export const COLS = 13;
export const ROWS = 11;

export enum TileType {
  Floor = "floor",
  Indestructible = "indestructible",
  Breakable = "breakable",
}

export interface GridPos {
  col: number;
  row: number;
}

export function samePos(a: GridPos, b: GridPos): boolean {
  return a.col === b.col && a.row === b.row;
}

export function key(pos: GridPos): string {
  return `${pos.col},${pos.row}`;
}
