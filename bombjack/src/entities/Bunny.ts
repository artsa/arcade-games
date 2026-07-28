import { LEVEL_WIDTH, type Vec2 } from "../level/types";

export type BunnyAnimState = "idle" | "walk" | "jump" | "flap" | "dying" | "win-pose";
export type Facing = "left" | "right";

export const BUNNY_HALF_WIDTH = 7;
export const BUNNY_HEIGHT = 16;

/** The player character — a fluffy bunny. Position is tracked at the
 * feet (bottom-center of the collision box), matching how platform
 * landings are checked in GameEngine. Movement/physics itself lives in
 * GameEngine — this class is just state + small helpers. */
export class Bunny {
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  facing: Facing = "right";
  onGround = true;
  alive = true;
  animState: BunnyAnimState = "idle";
  animElapsedMs = 0;
  /** Milliseconds of post-respawn invulnerability remaining (flicker,
   * no enemy-contact life loss). */
  invulnerableMs = 0;

  constructor(spawn: Vec2) {
    this.x = spawn.x;
    this.y = spawn.y;
  }

  setAnim(state: BunnyAnimState): void {
    if (this.animState !== state) {
      this.animState = state;
      this.animElapsedMs = 0;
    }
  }

  clipName(): string {
    if (this.animState === "dying" || this.animState === "win-pose") return this.animState;
    return `${this.animState}-${this.facing}`;
  }

  wrapHorizontal(): void {
    if (this.x < 0) this.x += LEVEL_WIDTH;
    else if (this.x > LEVEL_WIDTH) this.x -= LEVEL_WIDTH;
  }
}
