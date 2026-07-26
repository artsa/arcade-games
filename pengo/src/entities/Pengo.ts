import type { Direction } from "../input/types";
import { Mover } from "./Mover";

export const PENGO_STEP_MS = 160;

export class Pengo {
  readonly mover: Mover;
  alive = true;
  /** Brief invulnerability window after respawning mid-round. */
  invulnerableMs = 0;

  constructor(x: number, y: number) {
    this.mover = new Mover(x, y, "down", PENGO_STEP_MS);
  }

  get x(): number {
    return this.mover.x;
  }
  get y(): number {
    return this.mover.y;
  }
  get facing(): Direction {
    return this.mover.facing;
  }

  update(dtMs: number): void {
    this.mover.update(dtMs);
    if (this.invulnerableMs > 0) this.invulnerableMs = Math.max(0, this.invulnerableMs - dtMs);
  }

  respawn(x: number, y: number): void {
    this.mover.snapTo(x, y);
    this.invulnerableMs = 1500;
  }
}
