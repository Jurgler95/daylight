import { getDb } from '@/db';
import { hideSummaryDay, listSummaryHiddenDays, showSummaryDay } from '@/db/repositories/summaryHiddenDays';
import { cached, mutate } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';

/**
 * What the summaries keep besides the entries (E2): the days taken out of them and the summary last
 * seen on "Heute". Everything else is worked out when a summary opens.
 */

/** Days taken out of every summary (E6), once per data version. */
export function readSummaryHiddenDays(): ReadonlySet<string> {
  return cached('summaryHiddenDays', () => new Set(listSummaryHiddenDays(getDb())));
}

/** "Nicht in Zusammenfassungen zeigen": the day leaves month and year alike, every summary works itself out again. */
export function hideFromSummaries(date: string): void {
  mutate(() => hideSummaryDay(getDb(), date));
}

/** Brings a hidden day back. */
export function showInSummaries(date: string): void {
  mutate(() => showSummaryDay(getDb(), date));
}

/** `settings.summary_seen`: the key of the summary last opened or put away on "Heute". */
export function useSummarySeen(): string | null {
  return useSettingsStore((s) => s.settings?.summary_seen ?? null);
}

/** Opening a summary or putting its card away: the card does not come back for it. */
export function markSummarySeen(key: string): void {
  if (useSettingsStore.getState().settings?.summary_seen === key) return;
  useSettingsStore.getState().update({ summary_seen: key });
}
