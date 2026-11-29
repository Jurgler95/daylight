import { useSettingsStore } from '@/lib/store/settingsStore';

/**
 * "Serien und Auszeichnungen" under "Mehr", on unless turned off (`settings.streaks_enabled`).
 * Off hides the streak, its celebrations, the achievements tab and the star messages; the data
 * behind them stays and keeps moving.
 */
export function useStreaksEnabled(): boolean {
  return useSettingsStore((s) => s.settings?.streaks_enabled ?? true);
}

/** The same outside React, for a save that may celebrate. */
export function streaksEnabled(): boolean {
  return useSettingsStore.getState().settings?.streaks_enabled ?? true;
}
