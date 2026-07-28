import type { EnemyKind, EnemySpawn } from "../level/level";

export type EnemyAnimState = "move" | "frozen";

/** Both enemy archetypes — cute evil ground robots and flying robot
 * drones — share this shape; GameEngine's updateEnemy() branches on
 * `kind` for the actual movement rule: robots patrol
 * `[patrolMin, patrolMax]` on one platform, drones ignore platforms and
 * sine-wave across the whole level using `baseY`/`wavePhase`. */
export class Enemy {
  x: number;
  y: number;
  direction: 1 | -1 = 1;
  alive = true;
  animState: EnemyAnimState = "move";
  animElapsedMs = 0;
  /** > 0 while stunned by a golden-carrot pickup: the enemy holds still
   * and can be touched for a bonus instead of costing a life. */
  freezeRemainingMs = 0;

  readonly kind: EnemyKind;
  readonly patrolMin: number;
  readonly patrolMax: number;
  readonly baseY: number;
  readonly wavePhase: number;

  constructor(spawn: EnemySpawn) {
    this.kind = spawn.kind;
    this.x = spawn.x;
    this.y = spawn.y;
    this.baseY = spawn.y;
    this.patrolMin = spawn.patrolMin;
    this.patrolMax = spawn.patrolMax;
    this.wavePhase = spawn.wavePhase;
  }

  get frozen(): boolean {
    return this.freezeRemainingMs > 0;
  }

  setAnim(state: EnemyAnimState): void {
    if (this.animState !== state) {
      this.animState = state;
      this.animElapsedMs = 0;
    }
  }

  clipName(): string {
    return `${this.kind}-${this.animState}`;
  }
}
