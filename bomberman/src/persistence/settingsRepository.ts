export interface Settings {
  muted: boolean;
  playerName: string | null;
}

export interface SettingsRepository {
  getSettings(): Promise<Settings>;
  setMuted(muted: boolean): Promise<void>;
  setPlayerName(name: string): Promise<void>;
}
