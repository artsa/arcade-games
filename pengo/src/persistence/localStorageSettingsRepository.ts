import type { Settings, SettingsRepository } from "./settingsRepository";

const STORAGE_KEY = "pengo.settings.v1";
const DEFAULTS: Settings = { muted: false };

export class LocalStorageSettingsRepository implements SettingsRepository {
  constructor(private readonly storage: Storage = window.localStorage) {}

  async getSettings(): Promise<Settings> {
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULTS };
      const parsed = JSON.parse(raw);
      return { ...DEFAULTS, ...parsed };
    } catch {
      return { ...DEFAULTS };
    }
  }

  async saveSettings(settings: Settings): Promise<void> {
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Non-fatal — see LocalStorageScoreRepository.
    }
  }
}
