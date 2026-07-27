/** v1 ships one difficulty tier — this is just a small constants table
 * (per the "no abstraction beyond what's needed" design priority), not a
 * tier system. Tune these directly to rebalance. */
export const DIFFICULTY = {
  timeLimitMs: 150_000,
  enemyCount: 3,
  /** Chance per enemy tick that it re-evaluates its wander direction even
   * when not blocked. */
  wanderChangeChance: 0.15,
  /** Chance per enemy tick that it steps toward the player instead of
   * wandering. */
  chaseChance: 0.12,
  countdownMs: 3_000,
};
