import { getDb } from '@/db';
import { listMarkedDays } from '@/db/repositories/markedDays';
import { cached, useQuery } from '@/lib/store/dataVersion';

/** Days marked with "Tag markieren", read once per data version for the calendar and the day view. */
export function readMarkedDays(): ReadonlySet<string> {
  return cached('markedDays', () => new Set(listMarkedDays(getDb())));
}

export function useDayMarked(date: string): boolean {
  return useQuery(() => readMarkedDays().has(date), [date]);
}
