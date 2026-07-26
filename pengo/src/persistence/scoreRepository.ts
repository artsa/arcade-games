/** Port: the abstraction the rest of the app depends on for score
 * persistence. Methods are async even though the v1 adapter is synchronous
 * under the hood — that's what lets a future REST-backed adapter (or any
 * other store) slot in later without touching a single call site.
 * See DESIGN.md §7. */

export interface ScoreEntry {
  score: number;
  roundReached: number;
  achievedAt: string;
}

export interface ScoreRepository {
  getTopScores(limit: number): Promise<ScoreEntry[]>;
  submitScore(entry: ScoreEntry): Promise<void>;
}
