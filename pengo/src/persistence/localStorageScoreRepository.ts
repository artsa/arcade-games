import type { ScoreEntry, ScoreRepository } from "./scoreRepository";

const STORAGE_KEY = "pengo.scores.v1";
const MAX_STORED = 20;

/** v1 adapter — implements the ScoreRepository port on top of
 * localStorage. Swappable later for e.g. a RestScoreRepository without
 * changing any caller (DESIGN.md §7). */
export class LocalStorageScoreRepository implements ScoreRepository {
  constructor(private readonly storage: Storage = window.localStorage) {}

  async getTopScores(limit: number): Promise<ScoreEntry[]> {
    return this.readAll()
      .slice()
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  async submitScore(entry: ScoreEntry): Promise<void> {
    const all = this.readAll();
    all.push(entry);
    all.sort((a, b) => b.score - a.score);
    this.writeAll(all.slice(0, MAX_STORED));
  }

  private readAll(): ScoreEntry[] {
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (e): e is ScoreEntry =>
          typeof e?.score === "number" &&
          typeof e?.roundReached === "number" &&
          typeof e?.achievedAt === "string",
      );
    } catch {
      return [];
    }
  }

  private writeAll(entries: ScoreEntry[]): void {
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // localStorage can throw (quota, private mode) — losing high scores
      // isn't fatal to gameplay, so we swallow it rather than crash.
    }
  }
}
