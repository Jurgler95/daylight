import { getDb } from '@/db';
import { hideSummaryDay, listSummaryHiddenDays, showSummaryDay } from '@/db/repositories/summaryHiddenDays';
import { cached, mutate } from '@/lib/store/dataVersion';
import type { DateString } from '@/lib/dates';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { readEntryDays } from '@/lib/streak/celebrate';

import { seenKeyOf, summaryForCard } from './period';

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

/** `settings.summary_seen`: the key of the summary last opened or put away on "Heute" (`seenKeyOf`). */
export function useSummarySeen(): string | null {
  return useSettingsStore((s) => s.settings?.summary_seen ?? null);
}

/**
 * Opening a summary or putting its card away: the card does not come back for it. Only the period
 * the card offers today is kept; opening an older one from the list leaves the value alone, or the
 * card of the newer period would come back.
 */
export function markSummarySeen(key: string, today: DateString): void {
  const offered = summaryForCard(readEntryDays(), today, null);
  if (offered?.key !== key) return;
  const seen = seenKeyOf(offered, today);
  if (useSettingsStore.getState().settings?.summary_seen === seen) return;
  useSettingsStore.getState().update({ summary_seen: seen });
}
