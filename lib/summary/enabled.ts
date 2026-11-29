import { useSettingsStore } from '@/lib/store/settingsStore';

/**
 * "Zusammenfassungen" under "Mehr", on unless turned off (`settings.summaries_enabled`, E10).
 * Off hides the card on "Heute" and the row under "Mehr"; the hidden days stay.
 */
export function useSummariesEnabled(): boolean {
  return useSettingsStore((s) => s.settings?.summaries_enabled ?? true);
}

/** The same outside React. */
export function summariesEnabled(): boolean {
  return useSettingsStore.getState().settings?.summaries_enabled ?? true;
}
