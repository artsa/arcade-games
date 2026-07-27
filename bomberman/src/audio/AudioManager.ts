import type { GameEvent } from "../engine/GameEngine";

const SFX_FILES = [
  "bomb_place",
  "explosion",
  "wall_break",
  "powerup_pickup",
  "jump",
  "enemy_destroyed",
  "player_death",
  "round_clear",
  "game_over",
  "initials_move",
  "initials_confirm",
] as const;

type SfxName = (typeof SFX_FILES)[number];

const EVENT_SFX: Partial<Record<GameEvent["type"], SfxName>> = {
  "bomb-placed": "bomb_place",
  explosion: "explosion",
  "wall-broken": "wall_break",
  "powerup-collected": "powerup_pickup",
  "player-jumped": "jump",
  "enemy-killed": "enemy_destroyed",
  "player-died": "player_death",
  "round-won": "round_clear",
  "round-lost": "game_over",
};

/** Preloads all SFX + the background music loop, plays them on demand,
 * and honors the mute toggle. */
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

  handleEvents(events: GameEvent[]): void {
    for (const event of events) {
      const sfx = EVENT_SFX[event.type];
      if (sfx) this.playSfx(sfx);
    }
  }
}
