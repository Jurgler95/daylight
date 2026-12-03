import { and, asc, count, eq, gte, lte, min } from 'drizzle-orm';

import type { DateString } from '@/lib/dates';

import { healthDays, type HealthDay } from '../schema';
import type { Database } from '../types';
import { assertDate, now } from '../validate';

/** Columns of the main sleep, see `sleepDetailsByDay`; optional on input, null when left out. */
export type SleepDetailKey = 'deep_minutes' | 'rem_minutes' | 'light_minutes' | 'awake_minutes' | 'sleep_start' | 'sleep_end';

/** Every sleep detail empty, for a row without a main sleep (and for test rows). */
export const NO_SLEEP_DETAILS: Pick<HealthDay, SleepDetailKey> = {
  deep_minutes: null,
  rem_minutes: null,
  light_minutes: null,
  awake_minutes: null,
  sleep_start: null,
  sleep_end: null,
};

export type HealthValues = Omit<HealthDay, 'date' | 'synced_at' | 'restored' | SleepDetailKey> & Partial<Pick<HealthDay, SleepDetailKey>>;

export interface HealthDayInput extends HealthValues {
  date: string;
}

function hasAnyValue(day: HealthValues): boolean {
  return day.steps !== null || day.sleep_minutes !== null || day.resting_hr !== null || day.exercise_minutes !== null;
}

/**
 * Writes what one sync read for the days `from`..`to`: every day in the range is replaced, and a day
 * Health Connect has nothing for any more is removed. So a sync can be repeated as often as needed.
 * Days restored from a backup are the exception: Health Connect often no longer has them after a
 * reinstall, so they stay unless the sync brings values for that day.
 */
export function replaceHealthDays(db: Database, from: string, to: string, days: readonly HealthDayInput[]): void {
  const start = assertDate(from, 'from');
  const end = assertDate(to, 'to');
  const syncedAt = now();
  db.transaction((tx) => {
    tx.delete(healthDays).where(and(gte(healthDays.date, start), lte(healthDays.date, end), eq(healthDays.restored, false))).run();
    const rows = days
      .filter((day) => day.date >= start && day.date <= end && hasAnyValue(day))
      .map((day) => ({ ...day, date: assertDate(day.date, 'date'), synced_at: syncedAt, restored: false }));
    for (const row of rows) tx.delete(healthDays).where(and(eq(healthDays.date, row.date), eq(healthDays.restored, true))).run();
    // SQLite caps the variables of one statement, and a backfill writes a month at a time.
    for (let i = 0; i < rows.length; i += 100) tx.insert(healthDays).values(rows.slice(i, i + 100)).run();
  });
}

export function listHealthDays(db: Database, from?: string, to?: string): HealthDay[] {
  return db
    .select()
    .from(healthDays)
    .where(and(from ? gte(healthDays.date, from) : undefined, to ? lte(healthDays.date, to) : undefined))
    .orderBy(asc(healthDays.date))
    .all();
}

export function firstHealthDate(db: Database): DateString | null {
  const row = db.select({ value: min(healthDays.date) }).from(healthDays).get();
  return (row?.value as DateString | null | undefined) ?? null;
}

export function countHealthDays(db: Database): number {
  return db.select({ n: count() }).from(healthDays).get()?.n ?? 0;
}

export function clearHealthDays(db: Database): void {
  db.delete(healthDays).run();
}

/**
 * Days from a backup, marked as restored. Only fills days this device has nothing for: what a sync
 * read here is at least as fresh as the backup. Returns how many days were added.
 */
export function restoreHealthDays(db: Database, days: readonly (HealthValues & Pick<HealthDay, 'date' | 'synced_at'>)[]): number {
  const stored = new Set(db.select({ date: healthDays.date }).from(healthDays).all().map((row) => row.date));
  const rows = days.filter((day) => !stored.has(day.date)).map((day) => ({ ...day, date: assertDate(day.date, 'date'), restored: true }));
  for (let i = 0; i < rows.length; i += 100) db.insert(healthDays).values(rows.slice(i, i + 100)).run();
  return rows.length;
}
