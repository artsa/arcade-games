/** Port for small persisted user preferences (currently just mute).
 * Same ports-and-adapters treatment as ScoreRepository (DESIGN.md §7). */

export interface Settings {
  muted: boolean;
}

export interface SettingsRepository {
  getSettings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;
}
