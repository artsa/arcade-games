/** Unlike bomberman/'s Settings, there is no `playerName` field here —
 * this game has no name-entry screen anywhere (DESIGN.md §5.1), so the
 * only preference worth persisting is mute. */
export interface Settings {
  muted: boolean;
}

export interface SettingsRepository {
  getSettings(): Promise<Settings>;
  setMuted(muted: boolean): Promise<void>;
}
