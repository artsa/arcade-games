import { Direction } from "../input/types";
import type { GridPos } from "../maze/types";
import { Mover } from "./Mover";

export type EnemyAnimState = "walk" | "dying";

const MOVE_MS = 320;

export class Enemy {
  readonly mover: Mover;
  facing: Direction = Direction.Down;
  animState: EnemyAnimState = "walk";
  animElapsedMs = 0;
  alive = true;
  currentDirection: Direction | null = null;
  /** Milliseconds left to keep playing the dying clip before this enemy
   * is removed from the active list. */
  deathTimerMs = 0;

  constructor(spawn: GridPos) {
    this.mover = new Mover(spawn, MOVE_MS);
  }

  get pos(): GridPos {
    return this.mover.pos;
  }

  setAnim(state: EnemyAnimState): void {
    if (this.animState !== state) {
      this.animState = state;
      this.animElapsedMs = 0;
    }
  }

  clipName(): string {
    return this.animState;
  }
}
