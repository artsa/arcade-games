import type { Platform, Vec2 } from "./types";

/** The fixed "wedding cake" platform layout (DESIGN.md §4.1) — one wide
 * floor plus progressively narrower platforms stepping up on alternating
 * sides. Not randomized: replay value comes from enemy/bomb positioning
 * and player skill, not maze variety. */
export const PLATFORMS: Platform[] = [
  { x: 0, y: 172, width: 320 }, // floor
  { x: 16, y: 146, width: 64 },
  { x: 240, y: 146, width: 64 },
  { x: 88, y: 120, width: 56 },
  { x: 176, y: 120, width: 56 },
  { x: 8, y: 94, width: 48 },
  { x: 264, y: 94, width: 48 },
  { x: 112, y: 68, width: 96 },
  { x: 32, y: 40, width: 44 },
  { x: 244, y: 40, width: 44 },
];

export const JACK_SPAWN: Vec2 = { x: 160, y: 172 };

export interface BombSpot extends Vec2 {
  gold: boolean;
}

/** 20 fixed bomb positions across the platforms, 2 of which are gold
 * (DESIGN.md §4.3) — spread across a low and a high platform so both are
 * reachable early but the second requires more of the level cleared first. */
export const BOMB_SPOTS: BombSpot[] = [
  { x: 80, y: 166, gold: false },
  { x: 240, y: 166, gold: true },
  { x: 32, y: 140, gold: false },
  { x: 64, y: 140, gold: false },
  { x: 256, y: 140, gold: false },
  { x: 288, y: 140, gold: false },
  { x: 100, y: 114, gold: false },
  { x: 132, y: 114, gold: false },
  { x: 188, y: 114, gold: false },
  { x: 220, y: 114, gold: false },
  { x: 18, y: 88, gold: false },
  { x: 42, y: 88, gold: false },
  { x: 274, y: 88, gold: false },
  { x: 298, y: 88, gold: false },
  { x: 130, y: 62, gold: false },
  { x: 178, y: 62, gold: false },
  { x: 44, y: 34, gold: true },
  { x: 64, y: 34, gold: false },
  { x: 256, y: 34, gold: false },
  { x: 276, y: 34, gold: false },
];

export type EnemyKind = "strider" | "flyer";

export interface EnemySpawn {
  kind: EnemyKind;
  x: number;
  y: number;
  /** Patrol bounds (striders only) or unused placeholder (flyers). */
  patrolMin: number;
  patrolMax: number;
  /** Sine-wave phase offset (flyers only) so multiple flyers wouldn't
   * move in lockstep — unused by striders. */
  wavePhase: number;
}

export const ENEMY_SPAWNS: EnemySpawn[] = [
  { kind: "strider", x: 100, y: 120, patrolMin: 94, patrolMax: 138, wavePhase: 0 },
  { kind: "strider", x: 190, y: 120, patrolMin: 182, patrolMax: 224, wavePhase: 0 },
  { kind: "flyer", x: 20, y: 100, patrolMin: 0, patrolMax: 0, wavePhase: 0 },
];
