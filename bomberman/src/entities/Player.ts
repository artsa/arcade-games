import { Direction } from "../input/types";
import type { GridPos } from "../maze/types";
import { Mover } from "./Mover";

export type PlayerAnimState = "idle" | "walk" | "shoot" | "jump" | "dying" | "extra-move";

const BASE_MOVE_MS = 220;
const SPEED_STEP_MS = 28; // each speed-up tier shaves this off the move duration
const MAX_BOMB_CAPACITY = 8;
const MAX_FIRE_RANGE = 8;
const MAX_SPEED_TIER = 4;
const MAX_JUMP_CHARGES = 3;

export class Player {
  readonly mover: Mover;
  facing: Direction = Direction.Down;
  animState: PlayerAnimState = "idle";
  animElapsedMs = 0;

  alive = true;
  bombCapacity = 1;
  fireRange = 1;
  speedTier = 0;
  jumpCharges = 0;
  /** Milliseconds remaining to hold a one-shot anim (shoot/jump) before
   * movement code is allowed to overwrite animState again. */
  actionTimerMs = 0;

  constructor(spawn: GridPos) {
    this.mover = new Mover(spawn, BASE_MOVE_MS);
  }

  get moveDurationMs(): number {
    return Math.max(90, BASE_MOVE_MS - this.speedTier * SPEED_STEP_MS);
  }

  get pos(): GridPos {
    return this.mover.pos;
  }

  setAnim(state: PlayerAnimState): void {
    if (this.animState !== state) {
      this.animState = state;
      this.animElapsedMs = 0;
    }
  }

  clipName(): string {
    if (this.animState === "idle" || this.animState === "walk") {
      return `${this.animState}-${this.facing}`;
    }
    return this.animState;
  }

  addBombUp(): void {
    this.bombCapacity = Math.min(MAX_BOMB_CAPACITY, this.bombCapacity + 1);
  }

  addFireUp(): void {
    this.fireRange = Math.min(MAX_FIRE_RANGE, this.fireRange + 1);
  }

  addSpeedUp(): void {
    this.speedTier = Math.min(MAX_SPEED_TIER, this.speedTier + 1);
  }

  addJump(): void {
    this.jumpCharges = Math.min(MAX_JUMP_CHARGES, this.jumpCharges + 1);
  }
}
