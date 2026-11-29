import { asc, eq } from 'drizzle-orm';

import { summaryHiddenDays } from '../schema';
import type { Database } from '../types';
import { assertDate } from '../validate';

/** Days taken out of every summary (E6), oldest first. */
export function listSummaryHiddenDays(db: Database): string[] {
  return db
    .select({ date: summaryHiddenDays.date })
    .from(summaryHiddenDays)
    .orderBy(asc(summaryHiddenDays.date))
    .all()
    .map((row) => row.date);
}

/** "Nicht in Zusammenfassungen zeigen": month and year alike. Hiding a hidden day again changes nothing. */
export function hideSummaryDay(db: Database, date: string): void {
  db.insert(summaryHiddenDays).values({ date: assertDate(date) }).onConflictDoNothing().run();
}

/** Brings a hidden day back into the summaries. */
export function showSummaryDay(db: Database, date: string): void {
  db.delete(summaryHiddenDays).where(eq(summaryHiddenDays.date, assertDate(date))).run();
}
