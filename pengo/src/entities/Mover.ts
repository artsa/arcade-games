import type { Direction } from "../input/types";
import { DIRECTION_VECTORS } from "../input/types";

/** Shared tile-to-tile motion + facing, reused by Pengo, Sno-Bees, Blobs,
 * and sliding blocks. Logical grid position updates the instant a step
 * begins (so collision/game logic is always exact); renderX/renderY
 * interpolate for smooth animation between cells. */
export class Mover {
  x: number;
  y: number;
  facing: Direction;
  private fromX: number;
  private fromY: number;
  private t = 1;

  constructor(x: number, y: number, facing: Direction, private stepDurationMs: number) {
    this.x = x;
    this.y = y;
    this.fromX = x;
    this.fromY = y;
    this.facing = facing;
  }

  get isMoving(): boolean {
    return this.t < 1;
  }

  setStepDuration(ms: number): void {
    this.stepDurationMs = ms;
  }

  /** Instantly moves the logical position one tile in `dir` and starts the
   * visual interpolation from the previous cell. Caller is responsible for
   * validating the destination beforehand. */
  beginStep(dir: Direction): void {
    this.fromX = this.x;
    this.fromY = this.y;
    const { dx, dy } = DIRECTION_VECTORS[dir];
    this.x += dx;
    this.y += dy;
    this.facing = dir;
    this.t = 0;
  }

  /** Snaps to a position with no slide animation (e.g. on spawn/teleport). */
  snapTo(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.fromX = x;
    this.fromY = y;
    this.t = 1;
  }

  /** Starts one continuous animated slide covering (possibly) several
   * tiles at once, over `durationMs` total — used for pushed ice/diamond
   * blocks, whose logical position already jumped straight to the
   * resting tile (DESIGN.md §3.2 collision resolves instantly). */
  slideTo(toX: number, toY: number, dir: Direction, durationMs: number): void {
    this.fromX = this.x;
    this.fromY = this.y;
    this.x = toX;
    this.y = toY;
    this.facing = dir;
    this.stepDurationMs = durationMs;
    this.t = 0;
  }

  update(dtMs: number): void {
    if (this.t >= 1) return;
    this.t = Math.min(1, this.t + dtMs / this.stepDurationMs);
  }

  get renderX(): number {
    return this.isMoving ? this.fromX + (this.x - this.fromX) * this.t : this.x;
  }

  get renderY(): number {
    return this.isMoving ? this.fromY + (this.y - this.fromY) * this.t : this.y;
  }
}
