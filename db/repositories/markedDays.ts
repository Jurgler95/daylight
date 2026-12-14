import { asc, eq } from 'drizzle-orm';

import { markedDays } from '../schema';
import type { Database } from '../types';
import { assertDate } from '../validate';

/** Days marked with "Tag markieren", oldest first. */
export function listMarkedDays(db: Database): string[] {
  return db
    .select({ date: markedDays.date })
    .from(markedDays)
    .orderBy(asc(markedDays.date))
    .all()
    .map((row) => row.date);
}

export function isDayMarked(db: Database, date: string): boolean {
  return db.select({ date: markedDays.date }).from(markedDays).where(eq(markedDays.date, date)).get() !== undefined;
}

/**
 * Marks a day or takes the mark off. Marking a marked day again keeps its first `created_at`. The
 * editor calls this with the save of an entry, so the day has an entry; the mark goes with the last
 * one (`deleteEntry`, `updateEntry`).
 */
export function setDayMarked(db: Database, date: string, marked: boolean): void {
  const day = assertDate(date);
  if (marked) db.insert(markedDays).values({ date: day }).onConflictDoNothing().run();
  else db.delete(markedDays).where(eq(markedDays.date, day)).run();
}
