import type { ScoreEntry, ScoreRepository } from "./scoreRepository";

const QUEUE_KEY = "pengo.scoreQueue.v1";

/** Decorator around a ScoreRepository that makes submission offline-safe
 * (DESIGN.md §7.1). Every submitScore() call is first durably queued in
 * localStorage, then the queue is flushed in order against the inner
 * repository; the first failure (e.g. a future REST adapter offline)
 * stops that flush pass and leaves the rest queued for the next attempt
 * (next submission, app startup, or the browser coming back online). */
export class QueuedScoreRepository implements ScoreRepository {
  constructor(
    private readonly inner: ScoreRepository,
    private readonly storage: Storage = window.localStorage,
  ) {
    window.addEventListener("online", () => {
      void this.flush();
    });
    void this.flush();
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
        // Assume offline/unreachable — stop this pass, retry later rather
        // than dropping the remaining queued scores.
        break;
      }
    }
  }

  private readQueue(): ScoreEntry[] {
    try {
      const raw = this.storage.getItem(QUEUE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as ScoreEntry[]) : [];
    } catch {
      return [];
    }
  }

  private writeQueue(queue: ScoreEntry[]): void {
    try {
      this.storage.setItem(QUEUE_KEY, JSON.stringify(queue));
    } catch {
      // Non-fatal — see LocalStorageScoreRepository.
    }
  }
}
