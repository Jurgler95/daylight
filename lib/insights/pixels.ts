import type { TFunction } from 'i18next';

import { MOOD_LEVELS, type MoodLevel } from '@/db/schema';
import { addDaysToDateString, formatMonthLong, type DateString } from '@/lib/dates';

import type { InsightDay } from './days';

export interface PixelMonth {
  /** "YYYY-MM-01". */
  month: DateString;
  /** One per day of the month, null for a day without entries. */
  levels: (MoodLevel | null)[];
}

/** Years that have at least one entry, newest first. */
export function pixelYears(days: readonly InsightDay[]): number[] {
  return [...new Set(days.map((day) => Number(day.date.slice(0, 4))))].sort((a, b) => b - a);
}

/** Twelve rows of one calendar year, a cell per day in the colour of its rounded mood. */
export function yearPixels(days: readonly InsightDay[], year: number): PixelMonth[] {
  const levels = new Map(days.map((day) => [day.date, day.level]));
  const months: PixelMonth[] = [];
  for (let day = `${year}-01-01` as DateString; day.startsWith(String(year)); day = addDaysToDateString(day, 1)) {
    const month = `${day.slice(0, 7)}-01` as DateString;
    const last = months[months.length - 1];
    const row = last && last.month === month ? last : { month, levels: [] };
    if (row !== last) months.push(row);
    row.levels.push(levels.get(day) ?? null);
  }
  return months;
}

/** How many days had each mood, best first, moods without a day left out. */
export function daysPerLevel(levels: readonly (MoodLevel | null)[]): { level: MoodLevel; days: number }[] {
  return [...MOOD_LEVELS].reverse().flatMap((level) => {
    const days = levels.filter((l) => l === level).length;
    return days ? [{ level, days }] : [];
  });
}

/** "3 Tage Super, 5 Tage Gut": the days per mood for a screen reader. */
export function levelsSpoken(t: TFunction, levels: readonly (MoodLevel | null)[], moodLabel: (level: MoodLevel) => string): string {
  return daysPerLevel(levels)
    .map(({ level, days }) => `${t('insights.days', { count: days })} ${moodLabel(level)}`)
    .join(', ');
}

/** The year in pixels for a screen reader, month by month. */
export function pixelsSpoken(t: TFunction, months: readonly PixelMonth[], moodLabel: (level: MoodLevel) => string): string {
  return months
    .map((month) => {
      const counts = levelsSpoken(t, month.levels, moodLabel);
      return counts
        ? t('insights.pixels.a11yMonth', { month: formatMonthLong(month.month), summary: counts })
        : t('insights.pixels.a11yEmpty', { month: formatMonthLong(month.month) });
    })
    .join('. ');
}
