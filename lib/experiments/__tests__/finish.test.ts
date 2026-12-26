import { addDaysToDateString, type DateString } from '@/lib/dates';
import type { InsightDay } from '@/lib/insights';

import { compareExperiment } from '../compare';
import { announcedOn, celebrates, finishKind, hasEnoughDays } from '../finish';

const start = '2026-08-01' as DateString;
const today = '2026-08-29' as DateString;
const span = { start_date: start, end_date: '2026-08-28', ended_early: false, result_seen: false };
const at = (offset: number) => addDaysToDateString(start, offset);
/** The first `before` days of "Davor" and the last `during` days of the experiment have an entry. */
const days = (before: number, during: number) => [
  ...Array.from({ length: before }, (_, i) => at(-28 + i)),
  ...Array.from({ length: during }, (_, i) => at(27 - i)).reverse(),
];

describe('how an experiment came to its end', () => {
  it('is announced the day after the last one', () => {
    expect(announcedOn(span)).toBe('2026-08-29');
  });

  it.each([
    [7, 7, true],
    [6, 28, false],
    [28, 6, false],
    [28, 28, true],
    [0, 28, false],
  ])('with %i days before and %i during agrees with the comparison', (before, during, enough) => {
    const dates = days(before, during);
    const list = dates.map((date) => ({ date, mean: 3, level: 3, entries: 1, activities: new Set(), scales: new Map(), moods: [3] })) as unknown as InsightDay[];
    const experiment = { ...span, id: 1, title: 'A', note: null, check_in: false, created_at: '', updated_at: '' };
    expect(compareExperiment({ experiment, experiments: [experiment], days: list, health: [], scales: [], today }).enough).toBe(enough);
    // Days outside both sides count for neither.
    expect(hasEnoughDays(span, new Set([...dates, at(-29), at(28)]))).toBe(enough);
    expect(finishKind(span, new Set(dates))).toBe(enough ? 'result' : 'few');
  });

  it('ended early is only ever that, however many days there are', () => {
    expect(finishKind({ ...span, ended_early: true }, new Set(days(28, 28)))).toBe('early');
  });

  it('celebrates once, after the last day, and never an early end', () => {
    expect(celebrates(span, '2026-08-28' as DateString)).toBe(false);
    expect(celebrates(span, today)).toBe(true);
    expect(celebrates({ ...span, result_seen: true }, today)).toBe(false);
    expect(celebrates({ ...span, ended_early: true }, today)).toBe(false);
  });
});
