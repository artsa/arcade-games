import type { Settings, SettingsRepository } from "./settingsRepository";

const STORAGE_KEY = "bombboy.settings.v1";

const DEFAULT_SETTINGS: Settings = { muted: false, playerName: null };

export class LocalStorageSettingsRepository implements SettingsRepository {
  async getSettings(): Promise<Settings> {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  async setMuted(muted: boolean): Promise<void> {
    const current = await this.getSettings();
    this.write({ ...current, muted });
  }

  async setPlayerName(name: string): Promise<void> {
    const current = await this.getSettings();
    this.write({ ...current, playerName: name });
  }

  private write(settings: Settings): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // best effort only
    }
  }
}
