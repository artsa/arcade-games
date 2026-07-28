import type { GameEvent } from "../engine/GameEngine";

const SFX_FILES = [
  "bomb_pickup",
  "gold_bomb",
  "enemy_frozen",
  "enemy_defeated",
  "jump",
  "life_lost",
  "round_clear",
  "game_over",
  "keyboard_move",
  "keyboard_pick",
] as const;

type SfxName = (typeof SFX_FILES)[number];

const EVENT_SFX: Partial<Record<GameEvent["type"], SfxName>> = {
  "jack-jumped": "jump",
  "enemy-frozen": "enemy_frozen",
  "enemy-defeated": "enemy_defeated",
  "life-lost": "life_lost",
  "round-won": "round_clear",
  "round-lost": "game_over",
};

/** Preloads all SFX + the background music loop, plays them on demand,
 * and honors the mute toggle. Structurally identical to bomberman/'s
 * AudioManager. */
export class AudioManager {
  private muted = false;
  private readonly sfx: Record<SfxName, HTMLAudioElement>;
  private readonly music: HTMLAudioElement;

  constructor(basePath = "audio") {
    const entries = SFX_FILES.map((name) => [name, new Audio(`${basePath}/${name}.mp3`)] as const);
    this.sfx = Object.fromEntries(entries) as Record<SfxName, HTMLAudioElement>;
    this.music = new Audio(`${basePath}/background.mp3`);
    this.music.loop = true;
    this.music.volume = 0.4;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.music.muted = muted;
    if (muted) this.music.pause();
    else void this.music.play().catch(() => undefined);
  }

  startMusic(): void {
    if (this.muted) return;
    void this.music.play().catch(() => undefined);
  }

  playSfx(name: SfxName): void {
    if (this.muted) return;
    const base = this.sfx[name];
    const instance = base.cloneNode(true) as HTMLAudioElement;
    void instance.play().catch(() => undefined);
  }

  /** bomb-collected fires the "bomb_pickup" or "gold_bomb" sfx depending
   * on its `gold` flag — handled separately from the simple event->sfx
   * table above since one event type maps to two different sounds. */
  handleEvents(events: GameEvent[]): void {
    for (const event of events) {
      if (event.type === "bomb-collected") {
        this.playSfx(event.gold ? "gold_bomb" : "bomb_pickup");
        continue;
      }
      const sfx = EVENT_SFX[event.type];
      if (sfx) this.playSfx(sfx);
    }
  }
}
