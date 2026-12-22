import type { CapsuleMark } from '@/lib/calendar/dayLabel';

/**
 * Which days have a letter opening on them, and whether it is still closed. An opened letter stays
 * on the day it was meant for, whenever it was opened. Days that did not change keep their object
 * from `previous`.
 */
export function capsuleMarks(
  capsules: readonly { open_on: string; opened_at: string | null }[],
  previous: ReadonlyMap<string, CapsuleMark> = new Map(),
): Map<string, CapsuleMark> {
  const marks = new Map<string, CapsuleMark>();
  for (const { open_on, opened_at } of capsules) {
    const mark = marks.get(open_on) ?? { closed: false, opened: false };
    if (opened_at === null) mark.closed = true;
    else mark.opened = true;
    marks.set(open_on, mark);
  }
  for (const [date, mark] of marks) {
    const before = previous.get(date);
    if (before && before.closed === mark.closed && before.opened === mark.opened) marks.set(date, before);
  }
  return marks;
}
