/** v1 ships one difficulty tier — this is just a small constants table,
 * not a tier system. Tune these directly to rebalance. All speeds/
 * accelerations are in world px (a 200×300 virtual resolution) per
 * second.
 *
 * The ear-flap glide mechanic (flapVelocity) is tuned so that a player
 * who taps the jump button rapidly and steadily (roughly 6-7 taps per
 * second) while airborne can glide the bunny horizontally across the
 * entire screen width while losing only about two bunny-heights of
 * altitude — see GameEngine.updateBunny() for how flapVelocity and
 * gravity combine to produce that glide, and CONTRIBUTING.md for how to
 * re-tune it. */
export const DIFFICULTY = {
  gravity: 520,
  /** Upward velocity applied the moment the bunny leaves the ground. */
  jumpVelocity: -190,
  /** Upward velocity applied on every subsequent jump-button press while
   * already airborne (an ear flap) — weaker than the ground takeoff, but
   * repeated rapidly it counteracts gravity enough to glide a long way
   * sideways while barely losing height. */
  flapVelocity: -30,
  moveSpeed: 70,
  robotSpeed: 40,
  droneSpeed: 50,
  droneAmplitude: 40,
  droneFrequencyHz: 0.33,
  lives: 3,
  respawnInvulnerableMs: 1500,
  ordinaryCarrotBaseScore: 100,
  ordinaryCarrotScoreStep: 20,
  ordinaryCarrotScoreCap: 500,
  goldCarrotScore: 1000,
  frozenRobotScore: 300,
  freezeDurationMs: 6000,
  countdownMs: 3000,
};
