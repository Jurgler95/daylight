import { getDb } from '@/db';
import { countEntryDays } from '@/db/repositories/entries';
import { getCapsule, listCapsuleHeads, type Capsule, type CapsuleHead } from '@/db/repositories/capsules';
import type { CapsuleMark } from '@/lib/calendar/dayLabel';
import type { DateString } from '@/lib/dates';
import { INSIGHT_MINIMUMS } from '@/lib/insights/readiness';
import { cached, useQuery } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';

import { capsuleMarks } from './marks';
import { isWaiting, newYearCardDue } from './rules';

/** Every letter by the day it opens, read once per data version. Never with content, that is for `useCapsule`. */
export function readCapsules(): CapsuleHead[] {
  return cached('capsules', () => listCapsuleHeads(getDb()));
}

export function useCapsules(): CapsuleHead[] {
  return useQuery(readCapsules, []);
}

/** One letter, with its content once it was opened. */
export function useCapsule(id: number): Capsule | undefined {
  return useQuery(() => getCapsule(getDb(), id), [id]);
}

/** The letters "Post von dir" on "Heute" announces, earliest first. */
export function useWaitingCapsules(today: DateString): CapsuleHead[] {
  return useQuery(() => readCapsules().filter((capsule) => isWaiting(capsule, today)), [today]);
}

/** The letters that open on `date`. On today itself without those "Post von dir" already shows. */
export function useCapsulesOn(date: DateString, today: DateString): CapsuleHead[] {
  return useQuery(() => readCapsules().filter((capsule) => capsule.open_on === date && !(date === today && isWaiting(capsule, today))), [date, today]);
}

/** The last marks handed out: an unchanged day keeps its object, so the calendar redraws only the weeks that changed. */
let lastMarks: ReadonlyMap<string, CapsuleMark> = new Map();

function readCapsuleMarks(): ReadonlyMap<string, CapsuleMark> {
  return cached('capsuleMarks', () => (lastMarks = capsuleMarks(readCapsules(), lastMarks)));
}

/** The days letters open on, for the calendar alone (not the day strip). */
export function useCapsuleMarks(): ReadonlyMap<string, CapsuleMark> {
  return useQuery(readCapsuleMarks, []);
}

/** Whether the app may suggest writing a letter: not in the diary's first week, like turning points and self-experiments. */
export function useOffersCapsule(): boolean {
  return useQuery(() => countEntryDays(getDb()), []) >= INSIGHT_MINIMUMS.diaryDays;
}

/** Whether "Ein Brief ins neue Jahr?" stands on "Heute" (`newYearCardDue`). */
export function useNewYearCardDue(today: DateString): boolean {
  const settings = useSettingsStore((s) => s.settings);
  const offers = useOffersCapsule();
  return offers && settings !== null && newYearCardDue(today, settings.capsule_new_year_done);
}
