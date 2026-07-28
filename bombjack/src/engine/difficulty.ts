/** v1 ships one difficulty tier — this is just a small constants table
 * (per the "no abstraction beyond what's needed" design priority, same
 * choice bomberman/ made), not a tier system. Tune these directly to
 * rebalance. All speeds/accelerations are in world px (DESIGN.md §4.1,
 * a 320×180 virtual resolution) per second. */
export const DIFFICULTY = {
  gravity: 520,
  jumpVelocity: -190,
  moveSpeed: 70,
  striderSpeed: 40,
  flyerSpeed: 50,
  flyerAmplitude: 40,
  flyerFrequencyHz: 0.33,
  lives: 3,
  respawnInvulnerableMs: 1500,
  ordinaryBombBaseScore: 100,
  ordinaryBombScoreStep: 20,
  ordinaryBombScoreCap: 500,
  goldBombScore: 1000,
  frozenEnemyScore: 300,
  freezeDurationMs: 6000,
  countdownMs: 3000,
};
