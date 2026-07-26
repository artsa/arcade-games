import type { SettingsRepository } from "../persistence/settingsRepository";

export type SoundName =
  | "background"
  | "move_step"
  | "push_block"
  | "crush_block"
  | "enemy_destroyed"
  | "egg_hatch"
  | "wall_stun"
  | "diamond_bonus"
  | "life_lost"
  | "round_clear"
  | "game_over"
  | "extra_life"
  | "level_start_music"
  | "round_start_fanfare";

const FILES: Record<SoundName, string> = {
  background: "background.mp3",
  move_step: "move_step.mp3",
  push_block: "push_block.mp3",
  crush_block: "crush_block.mp3",
  enemy_destroyed: "enemy_destroyed.mp3",
  egg_hatch: "egg_hatch.mp3",
  wall_stun: "wall_stun.mp3",
  diamond_bonus: "diamond_bonus.mp3",
  life_lost: "life_lost.mp3",
  round_clear: "round_clear.mp3",
  game_over: "game_over.mp3",
  extra_life: "extra_life.mp3",
  level_start_music: "level_start_music.mp3",
  round_start_fanfare: "round_start_fanfare.mp3",
};

/** Thin wrapper over HTMLAudioElement pools, one per sound, so overlapping
 * plays (e.g. rapid move steps) don't cut each other off. Placeholder
 * files live in public/audio/ — see DESIGN.md §6.2 for the copyright note
 * on why these are original/placeholder rather than the arcade's audio. */
export class AudioManager {
  private pools = new Map<SoundName, HTMLAudioElement[]>();
  private muted = false;
  private backgroundEl: HTMLAudioElement | null = null;

  constructor(private readonly settings: SettingsRepository) {}

  async init(): Promise<void> {
    const saved = await this.settings.getSettings();
    this.muted = saved.muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  async setMuted(muted: boolean): Promise<void> {
    this.muted = muted;
    if (this.backgroundEl) this.backgroundEl.muted = muted;
    await this.settings.saveSettings({ muted });
  }

  play(name: SoundName): void {
    if (this.muted) return;
    const pool = this.getPool(name);
    const el = pool.find((a) => a.paused || a.ended) ?? pool[0];
    if (!el) return;
    el.currentTime = 0;
    void el.play().catch(() => {
      // Autoplay/decoding failures (e.g. placeholder stub files) are
      // non-fatal — gameplay continues silently.
    });
  }

  startBackgroundLoop(): void {
    if (this.backgroundEl) return;
    const el = new Audio(`${import.meta.env.BASE_URL}audio/${FILES.background}`);
    el.loop = true;
    el.volume = 0.5;
    el.muted = this.muted;
    this.backgroundEl = el;
    void el.play().catch(() => {
      // Requires a user gesture on iPadOS Safari — retried from the title
      // screen's "Tap to Play" handler, which is itself a user gesture.
    });
  }

  private getPool(name: SoundName): HTMLAudioElement[] {
    let pool = this.pools.get(name);
    if (!pool) {
      pool = Array.from({ length: 3 }, () => new Audio(`${import.meta.env.BASE_URL}audio/${FILES[name]}`));
      this.pools.set(name, pool);
    }
    return pool;
  }
}
