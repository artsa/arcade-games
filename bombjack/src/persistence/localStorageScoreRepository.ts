import type { ScoreEntry, ScoreRepository } from "./scoreRepository";

const STORAGE_KEY = "carrothunter.leaderboard.v1";
const TOP_N = 5;

export class LocalStorageScoreRepository implements ScoreRepository {
  async getTopScores(limit: number): Promise<ScoreEntry[]> {
    return this.readAll().slice(0, limit);
  }

  async submitScore(entry: ScoreEntry): Promise<void> {
    const scores = this.readAll();
    scores.push(entry);
    scores.sort((a, b) => b.score - a.score);
    this.writeAll(scores.slice(0, TOP_N));
  }

  private readAll(): ScoreEntry[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as ScoreEntry[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private writeAll(scores: ScoreEntry[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(scores));
    } catch {
      // localStorage unavailable (e.g. private browsing quota) — best effort only.
    }
  }
}
