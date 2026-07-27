import type { ScoreEntry, ScoreRepository } from "./scoreRepository";

const QUEUE_KEY = "bombboy.scoreQueue.v1";

/** Offline-safe decorator: `submitScore` always appends to a durable
 * local queue first, then tries to flush it against the inner
 * repository. The first failure during a flush stops that pass and
 * leaves the remainder queued for the next attempt (app start, next
 * submit, or an `online` event) — so a result earned while offline (or
 * while a future networked repository is unreachable) is never silently
 * lost. The v1 inner adapter is localStorage, which never actually
 * fails, so this is invisible in practice today; it exists so a future
 * `RestScoreRepository` needs no new offline-handling code of its own. */
export class QueuedScoreRepository implements ScoreRepository {
  constructor(private readonly inner: ScoreRepository) {
    void this.flush();
    if (typeof window !== "undefined") {
      window.addEventListener("online", () => void this.flush());
    }
  }

  async getTopScores(limit: number): Promise<ScoreEntry[]> {
    return this.inner.getTopScores(limit);
  }

  async submitScore(entry: ScoreEntry): Promise<void> {
    const queue = this.readQueue();
    queue.push(entry);
    this.writeQueue(queue);
    await this.flush();
  }

  private async flush(): Promise<void> {
    const queue = this.readQueue();
    while (queue.length > 0) {
      const next = queue[0]!;
      try {
        await this.inner.submitScore(next);
        queue.shift();
        this.writeQueue(queue);
      } catch {
        break; // assume offline/unreachable — retry on the next flush
      }
    }
  }

  private readQueue(): ScoreEntry[] {
    try {
      const raw = localStorage.getItem(QUEUE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as ScoreEntry[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private writeQueue(queue: ScoreEntry[]): void {
    try {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    } catch {
      // best effort only
    }
  }
}
