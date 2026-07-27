export interface ScoreEntry {
  initials: string;
  timeMs: number;
  achievedAt: string;
}

/** Async from day one, even though the v1 adapter is synchronous
 * localStorage under the hood — so a future networked adapter can slot
 * in later without changing any call site. */
export interface ScoreRepository {
  getTopScores(limit: number): Promise<ScoreEntry[]>;
  submitScore(entry: ScoreEntry): Promise<void>;
}
