import type { Platform, Vec2 } from "./types";

/** The fixed "wedding cake" platform layout — one wide floor plus
 * progressively narrower platforms stepping up on alternating sides,
 * arranged in a tall portrait tower (matching the vertical arcade-monitor
 * layout this game is inspired by). Not randomized: replay value comes
 * from enemy/carrot positioning and player skill, not maze variety. */
export const PLATFORMS: Platform[] = [
  { x: 0, y: 286, width: 200 }, // floor
  { x: 8, y: 254, width: 54 }, // tier 1, left
  { x: 138, y: 254, width: 54 }, // tier 1, right
  { x: 64, y: 224, width: 72 }, // tier 2, center
  { x: 4, y: 194, width: 46 }, // tier 3, left
  { x: 150, y: 194, width: 46 }, // tier 3, right
  { x: 72, y: 164, width: 56 }, // tier 4, center
  { x: 16, y: 134, width: 40 }, // tier 5, left
  { x: 144, y: 134, width: 40 }, // tier 5, right
  { x: 82, y: 104, width: 36 }, // tier 6, center (top)
];

export const BUNNY_SPAWN: Vec2 = { x: 100, y: 286 };

export interface CarrotSpot extends Vec2 {
  gold: boolean;
}

/** 20 fixed carrot positions, 2 of which are golden carrots (see
 * DESIGN.md). 16 sit on top of a platform; the last 4 float in open air
 * directly beneath a platform, positioned higher above the nearest
 * standable surface than a single unassisted jump can reach — reachable
 * only by chaining an ear-flap (or gliding in from the side) to gain the
 * extra height, per the "some carrots only reachable by flying" brief. */
export const CARROT_SPOTS: CarrotSpot[] = [
  // On platforms.
  { x: 40, y: 280, gold: false }, // floor
  { x: 100, y: 280, gold: false }, // floor
  { x: 160, y: 280, gold: true }, // floor — golden carrot
  { x: 20, y: 248, gold: false }, // tier 1, left
  { x: 170, y: 248, gold: false }, // tier 1, right
  { x: 74, y: 218, gold: false }, // tier 2, center
  { x: 100, y: 218, gold: false }, // tier 2, center
  { x: 126, y: 218, gold: false }, // tier 2, center
  { x: 16, y: 188, gold: false }, // tier 3, left
  { x: 172, y: 188, gold: false }, // tier 3, right
  { x: 88, y: 158, gold: false }, // tier 4, center
  { x: 100, y: 158, gold: false }, // tier 4, center
  { x: 112, y: 158, gold: false }, // tier 4, center
  { x: 26, y: 128, gold: false }, // tier 5, left
  { x: 154, y: 128, gold: false }, // tier 5, right
  { x: 100, y: 98, gold: true }, // tier 6, top — golden carrot
  // Flight-only: floating under a platform, out of single-jump reach.
  { x: 100, y: 238, gold: false }, // under tier 2 center
  { x: 30, y: 204, gold: false }, // under tier 3 left
  { x: 170, y: 204, gold: false }, // under tier 3 right
  { x: 100, y: 176, gold: false }, // under tier 4 center
];

export type EnemyKind = "robot" | "drone";

export interface EnemySpawn {
  kind: EnemyKind;
  x: number;
  y: number;
  /** Patrol bounds (ground robots only) or unused placeholder (drones). */
  patrolMin: number;
  patrolMax: number;
  /** Sine-wave phase offset (drones only) so multiple drones wouldn't
   * move in lockstep — unused by ground robots. */
  wavePhase: number;
}

export const ENEMY_SPAWNS: EnemySpawn[] = [
  { kind: "robot", x: 100, y: 224, patrolMin: 70, patrolMax: 130, wavePhase: 0 },
  { kind: "robot", x: 100, y: 164, patrolMin: 78, patrolMax: 122, wavePhase: 0 },
  { kind: "drone", x: 20, y: 150, patrolMin: 0, patrolMax: 0, wavePhase: 0 },
];
