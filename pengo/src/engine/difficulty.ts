import { loopIndexForRound } from "../maze/mapLoader";

export interface DifficultyConfig {
  /** How many Sno-Bees are ever active on the board simultaneously. */
  maxActiveSnoBees: number;
  /** Tile-steps per second for an active Sno-Bee. */
  snoBeeSpeed: number;
  /** Tile-steps per second for a transformed Blob (always faster). */
  blobSpeed: number;
  /** 0..1 chance per AI decision tick that a bordering Sno-Bee crushes ice
   * to chase Pengo, instead of just wandering. */
  aggressiveCrushChance: number;
}

const TIERS: DifficultyConfig[] = [
  { maxActiveSnoBees: 3, snoBeeSpeed: 2.2, blobSpeed: 3.4, aggressiveCrushChance: 0.05 },
  { maxActiveSnoBees: 4, snoBeeSpeed: 2.6, blobSpeed: 3.8, aggressiveCrushChance: 0.09 },
  { maxActiveSnoBees: 5, snoBeeSpeed: 3.0, blobSpeed: 4.2, aggressiveCrushChance: 0.14 },
  { maxActiveSnoBees: 6, snoBeeSpeed: 3.4, blobSpeed: 4.6, aggressiveCrushChance: 0.2 },
];

/** Rounds 1-4/5-8/9-12/13-16 map to tiers 0-3 (DESIGN.md §3.7); beyond
 * round 16 ("endless mode") the last tier keeps scaling slightly further
 * per loop so the game never plateaus. */
export function difficultyForRound(round: number): DifficultyConfig {
  const tierIndex = Math.min(3, Math.floor((round - 1) / 4));
  const base = TIERS[tierIndex]!;
  const loop = loopIndexForRound(round);
  if (loop === 0) return base;

  const growth = 1 + loop * 0.08;
  return {
    maxActiveSnoBees: Math.min(8, base.maxActiveSnoBees + loop),
    snoBeeSpeed: base.snoBeeSpeed * growth,
    blobSpeed: base.blobSpeed * growth,
    aggressiveCrushChance: Math.min(0.6, base.aggressiveCrushChance * growth),
  };
}
