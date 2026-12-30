import { create } from 'zustand';

import { today as currentDay, type DateString } from '@/lib/dates';

interface SelectedDayState {
  /** The day "Heute" shows; null means today, whichever day that currently is. */
  picked: DateString | null;
  /** The day it was picked on. Once another day has begun the pick no longer counts. */
  pickedOn: DateString | null;
  /** `on` is today as the caller shows it. */
  pick: (date: DateString | null, on?: DateString) => void;
}

/**
 * Shared between the calendar (which opens a day) and "Heute" (which shows it). Today is stored
 * as null rather than as a date, so the tab moves on by itself at midnight instead of staying
 * on yesterday (the lesson from Zyklus 1.0.10). A day picked before midnight is given up then too:
 * who opens the app the next day finds today, not the day looked at last.
 */
export const useSelectedDayStore = create<SelectedDayState>((set) => ({
  picked: null,
  pickedOn: null,
  pick: (picked, on = currentDay()) => set({ picked, pickedOn: picked === null ? null : on }),
}));

/** The day "Heute" shows, given today's date. Picking today stores null. */
export function useSelectedDay(today: DateString): [DateString, (date: DateString) => void] {
  const picked = useSelectedDayStore((s) => (s.pickedOn === today ? s.picked : null));
  const pick = useSelectedDayStore((s) => s.pick);
  return [picked ?? today, (date) => pick(date === today ? null : date, today)];
}
