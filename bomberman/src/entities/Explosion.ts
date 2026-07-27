import type { GridPos } from "../maze/types";

export const EXPLOSION_DURATION_MS = 380;

/** A resolved blast: every tile it covers, for both collision (kills
 * anything standing on one of these tiles while active) and rendering. */
export class Explosion {
  remainingMs = EXPLOSION_DURATION_MS;

  constructor(readonly tiles: GridPos[]) {}

  get expired(): boolean {
    return this.remainingMs <= 0;
  }

  covers(pos: GridPos): boolean {
    return this.tiles.some((t) => t.col === pos.col && t.row === pos.row);
  }
}
