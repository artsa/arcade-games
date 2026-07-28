export interface ScoreEntry {
  initials: string;
  score: number;
  achievedAt: string;
}

/** Async from day one, even though the v1 adapter is synchronous
 * localStorage under the hood — so a future networked adapter can slot
 * in later without changing any call site (same reasoning as bomberman/). */
export interface ScoreRepository {
  getTopScores(limit: number): Promise<ScoreEntry[]>;
  submitScore(entry: ScoreEntry): Promise<void>;
}
