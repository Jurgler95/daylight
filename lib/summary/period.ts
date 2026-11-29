import { addDaysToDateString, dateOf, type DateString } from '@/lib/dates';

/**
 * Periods of the summaries and when they are there. Pure and cheap: it needs nothing but the dates
 * that have an entry (`readEntryDays` in `lib/streak/celebrate.ts`), so the list under "Mehr" and
 * the card on "Heute" never build a summary model (E13).
 */

/** A month needs this many days with an entry to get a summary. */
export const MIN_MONTH_DAYS = 5;
/** A year needs this many days with an entry to get a summary. */
export const MIN_YEAR_DAYS = 30;
/** The year summary shows from this day of December on, with "bisher" until the year is over (E12). */
export const YEAR_PREVIEW_DAY = 20;
/** The card on "Heute" shows until this day of the month after the period. */
export const CARD_LAST_DAY = 14;

export type SummaryKind = 'month' | 'year';

export interface SummaryPeriod {
  /** "2026-11" for a month, "2026" for a year. */
  key: string;
  kind: SummaryKind;
  year: number;
  /** 1 to 12 for a month, null for a year. */
  month: number | null;
  /** First and last day, both included. */
  from: DateString;
  to: DateString;
}

const MONTH_KEY = /^(\d{4})-(0[1-9]|1[0-2])$/;
const YEAR_KEY = /^\d{4}$/;

function lastDayOfMonth(year: number, month: number): DateString {
  return addDaysToDateString(month === 12 ? dateOf(year + 1, 1, 1) : dateOf(year, month + 1, 1), -1);
}

export function monthPeriod(year: number, month: number): SummaryPeriod {
  return { key: `${year}-${String(month).padStart(2, '0')}`, kind: 'month', year, month, from: dateOf(year, month, 1), to: lastDayOfMonth(year, month) };
}

export function yearPeriod(year: number): SummaryPeriod {
  return { key: String(year), kind: 'year', year, month: null, from: dateOf(year, 1, 1), to: dateOf(year, 12, 31) };
}

/** The period of a key, or null for anything that is not "YYYY-MM" or "YYYY". */
export function parseSummaryKey(key: string): SummaryPeriod | null {
  const month = MONTH_KEY.exec(key);
  if (month) return monthPeriod(Number(month[1]), Number(month[2]));
  if (YEAR_KEY.test(key)) return yearPeriod(Number(key));
  return null;
}

/** The first day the summary can be opened (if it has enough days by then). */
export function availableFrom(period: SummaryPeriod): DateString {
  return period.kind === 'year' ? dateOf(period.year, 12, YEAR_PREVIEW_DAY) : addDaysToDateString(period.to, 1);
}

/** A year opened before it is over: "Dein 2026 bisher". Months are only ever opened once they are over. */
export function isSoFar(period: SummaryPeriod, today: DateString): boolean {
  return period.kind === 'year' && today <= period.to;
}

/** The last day the summary looks at: the end of the period, or today for a year "bisher". */
export function periodEnd(period: SummaryPeriod, today: DateString): DateString {
  return today < period.to ? today : period.to;
}

export function minDays(period: SummaryPeriod): number {
  return period.kind === 'year' ? MIN_YEAR_DAYS : MIN_MONTH_DAYS;
}

/** Days with an entry per month ("YYYY-MM") and per year ("YYYY"), up to and including today. */
export function countEntryDays(entryDates: Iterable<string>, today: DateString): Map<string, number> {
  const counts = new Map<string, number>();
  const seen = new Set<string>();
  for (const date of entryDates) {
    // Days after today only come from an import; they do not belong to any summary yet.
    if (date > today || seen.has(date)) continue;
    seen.add(date);
    const month = date.slice(0, 7);
    const year = date.slice(0, 4);
    counts.set(month, (counts.get(month) ?? 0) + 1);
    counts.set(year, (counts.get(year) ?? 0) + 1);
  }
  return counts;
}

export function isAvailable(period: SummaryPeriod, entryDays: number, today: DateString): boolean {
  return today >= availableFrom(period) && entryDays >= minDays(period);
}

/** A summary in the list, with the days that have an entry. */
export interface AvailableSummary extends SummaryPeriod {
  days: number;
}

/** Every summary that can be opened today: years first, then months, newest first in each (E1). */
export function availableSummaries(entryDates: Iterable<string>, today: DateString): AvailableSummary[] {
  const counts = countEntryDays(entryDates, today);
  const years: AvailableSummary[] = [];
  const months: AvailableSummary[] = [];
  for (const [key, days] of counts) {
    const period = parseSummaryKey(key)!;
    if (!isAvailable(period, days, today)) continue;
    (period.kind === 'year' ? years : months).push({ ...period, days });
  }
  const newestFirst = (a: SummaryPeriod, b: SummaryPeriod) => (a.key < b.key ? 1 : -1);
  return [...years.sort(newestFirst), ...months.sort(newestFirst)];
}

/**
 * What `settings.summary_seen` keeps for a period: its key, or "2026~" for a year seen "bisher" in
 * December (E15). So the finished year still gets its card in January, even when "2026 bisher"
 * was opened or put away before.
 */
export function seenKeyOf(period: SummaryPeriod, today: DateString): string {
  return isSoFar(period, today) ? `${period.key}~` : period.key;
}

/**
 * The summary the card on "Heute" points to, or null. A month from the 1st to the 14th of the
 * month after it, a year from 20 December to 14 January; when both are due the year wins. Only the
 * newest such period is ever offered, so one stored key (`seenKey`, opened or put away, see
 * `seenKeyOf`) is enough.
 */
export function summaryForCard(entryDates: Iterable<string>, today: DateString, seenKey: string | null): SummaryPeriod | null {
  const counts = countEntryDays(entryDates, today);
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const day = Number(today.slice(8, 10));
  const candidates: SummaryPeriod[] = [];
  if (month === 12 && day >= YEAR_PREVIEW_DAY) candidates.push(yearPeriod(year));
  if (month === 1 && day <= CARD_LAST_DAY) candidates.push(yearPeriod(year - 1));
  if (day <= CARD_LAST_DAY) candidates.push(month === 1 ? monthPeriod(year - 1, 12) : monthPeriod(year, month - 1));
  for (const period of candidates) {
    if (!isAvailable(period, counts.get(period.key) ?? 0, today)) continue;
    return seenKeyOf(period, today) === seenKey ? null : period;
  }
  return null;
}
