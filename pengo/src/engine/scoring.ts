/** All point values in one place, per DESIGN.md §3.3/§3.4/§3.6 — tune here,
 * nowhere else. */

/** Points for crushing N Sno-Bees with a single sliding block in one hit.
 * Exponential, not linear (matches the user's spec: 400 / 1,600 / 3,200);
 * anything beyond 3 keeps doubling. */
export const MULTI_KILL_POINTS: readonly number[] = [400, 1600, 3200, 6400];

export function multiKillPoints(count: number): number {
  if (count <= 0) return 0;
  const idx = Math.min(count, MULTI_KILL_POINTS.length) - 1;
  const base = MULTI_KILL_POINTS[idx]!;
  const overflow = count - MULTI_KILL_POINTS.length;
  return overflow > 0 ? base * 2 ** overflow : base;
}

export const EGG_CRUSH_POINTS = 500;
export const STUNNED_WALKOVER_POINTS = 100;

export const DIAMOND_BONUS_NO_WALL = 10_000;
export const DIAMOND_BONUS_WITH_WALL = 5_000;

/** An extra life is awarded every time cumulative score crosses another
 * multiple of this (30,000; 60,000; 90,000; ...) — repeatable, not a
 * one-time bonus. */
export const EXTRA_LIFE_SCORE_INTERVAL = 30_000;

export const ROUND_CLEAR_TIME_LIMIT_MS = 60_000;
/** Max time-bonus points, scaled linearly down to 0 as time-to-clear
 * approaches the 60s limit (DESIGN.md §3.6). */
export const MAX_TIME_BONUS = 3000;

export function timeBonusFor(clearDurationMs: number): number {
  if (clearDurationMs >= ROUND_CLEAR_TIME_LIMIT_MS) return 0;
  const remainingRatio = 1 - clearDurationMs / ROUND_CLEAR_TIME_LIMIT_MS;
  return Math.round(MAX_TIME_BONUS * remainingRatio);
}
