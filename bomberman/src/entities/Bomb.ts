import type { GridPos } from "../maze/types";

export const BOMB_FUSE_MS = 2500;

export class Bomb {
  fuseRemainingMs = BOMB_FUSE_MS;
  exploded = false;

  constructor(
    readonly pos: GridPos,
    readonly range: number,
  ) {}
}
