import type { Direction } from "../input/types";
import { Mover } from "./Mover";

export type EnemyKind = "snobee" | "blob";
export type EnemyAiState = "wander" | "chase";

/** Shared data model for Sno-Bees and Blobs — AI decisions and physics
 * live in the engine (DESIGN.md §3.4/§3.5); this class just holds state
 * and animates motion between tiles. */
export class Enemy {
  readonly mover: Mover;
  kind: EnemyKind;
  alive = true;
  stunnedMs = 0;
  aiState: EnemyAiState = "wander";
  /** Countdown to the next AI re-decision (wander direction / chase check). */
  decisionCooldownMs = 0;
  /** Throttles how often an enemy may crush an adjacent ice block. */
  crushCooldownMs = 0;
  /** Set once the lone-survivor 12s Blob-conversion timer is running. */
  blobConversionMs: number | null = null;
  /** A Blob's fixed target wall side, chosen once on transformation. */
  blobTargetWall: Direction | null = null;
  blobReachedWall = false;
  /** True while being carried along by a sliding block (DESIGN.md §3.2) —
   * still `alive` (so the round doesn't clear mid-ride) but excluded from
   * normal collision lookups until the block stops and it's squashed. */
  beingCrushed = false;

  constructor(kind: EnemyKind, x: number, y: number, facing: Direction, stepDurationMs: number) {
    this.kind = kind;
    this.mover = new Mover(x, y, facing, stepDurationMs);
  }

  get x(): number {
    return this.mover.x;
  }
  get y(): number {
    return this.mover.y;
  }

  get isStunned(): boolean {
    return this.stunnedMs > 0;
  }

  update(dtMs: number): void {
    this.mover.update(dtMs);
    if (this.stunnedMs > 0) this.stunnedMs = Math.max(0, this.stunnedMs - dtMs);
    if (this.decisionCooldownMs > 0) this.decisionCooldownMs -= dtMs;
    if (this.crushCooldownMs > 0) this.crushCooldownMs -= dtMs;
    if (this.blobConversionMs !== null) {
      this.blobConversionMs -= dtMs;
    }
  }

  stun(durationMs: number): void {
    this.stunnedMs = Math.max(this.stunnedMs, durationMs);
  }
}
