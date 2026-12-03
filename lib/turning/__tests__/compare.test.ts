import { NO_SLEEP_DETAILS } from '@/db/repositories/health';
import type { HealthDay } from '@/db/schema';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { buildDays, type EntryFacts } from '@/lib/insights';

import { usualRanges } from '@/lib/insights/usual';

import type { ScaleFacts } from '@/lib/insights/scales';

import { belowUsual, compareTurningPoint, MIN_SIDE_DAYS, seasonOf } from '../compare';
import { roomInYear } from '../rules';

const d = (value: string) => value as DateString;
const turn = d('2026-06-01');

/** One entry a day from `from` for `count` days, with the level and activities `pick` gives. */
function diary(from: DateString, count: number, pick: (date: DateString) => { level: number; activities?: number[] }): EntryFacts[] {
  return Array.from({ length: count }, (_, i) => {
    const date = addDaysToDateString(from, i);
    const { level, activities = [] } = pick(date);
    return { date, time: '20:00', level, activity_ids: activities };
  });
}

/** Level 2 and "work" before the turning point, level 4 and "walk" after, the day itself level 1. */
const entries = diary(d('2026-01-01'), 240, (date) =>
  date < turn ? { level: 2, activities: [1] } : date > turn ? { level: 4, activities: [2] } : { level: 1 },
);
const days = buildDays(entries);

describe('compareTurningPoint', () => {
  it('compares sides of the same length and leaves the day itself out', () => {
    const result = compareTurningPoint({ days, health: [], date: turn, span: '30', today: d('2026-09-01') });
    expect(result.length).toBe(30);
    expect(result.before).toEqual({ from: d('2026-05-02'), to: d('2026-05-31') });
    expect(result.after).toEqual({ from: d('2026-06-02'), to: d('2026-07-01') });
    expect([result.beforeMean, result.afterMean]).toEqual([2, 4]);
    expect(result.enough).toBe(true);
  });

  it('shortens both sides to what the shorter one can give', () => {
    const result = compareTurningPoint({ days, health: [], date: turn, span: '90', today: d('2026-06-21') });
    expect(result.length).toBe(20);
    expect(result.beforeDays).toBe(20);
    const all = compareTurningPoint({ days, health: [], date: turn, span: 'all', today: d('2027-01-01') });
    // Back to the first entry on 1 January.
    expect(all.length).toBe(151);
  });

  it('says nothing with too few days on a side', () => {
    const result = compareTurningPoint({ days, health: [], date: turn, span: '90', today: addDaysToDateString(turn, MIN_SIDE_DAYS - 1) });
    expect(result.enough).toBe(false);
    expect(result.activities).toEqual([]);
    expect(compareTurningPoint({ days, health: [], date: turn, span: '90', today: turn }).length).toBe(0);
  });

  it('names the activities whose share of days moved', () => {
    const result = compareTurningPoint({ days, health: [], date: turn, span: '30', today: d('2026-09-01') });
    expect(result.activities.map((row) => [row.activityId, row.beforeShare, row.afterShare])).toEqual([
      [1, 1, 0],
      [2, 0, 1],
    ]);
  });

  it('compares health values once both sides have enough of them', () => {
    const health: HealthDay[] = diary(d('2026-05-01'), 60, () => ({ level: 0 })).map((entry) => ({
      date: entry.date,
      steps: entry.date < turn ? 4000 : 8000,
      sleep_minutes: null,
      resting_hr: null,
      exercise_minutes: null,
      synced_at: 'X',
      restored: false, ...NO_SLEEP_DETAILS,
    }));
    const result = compareTurningPoint({ days, health, date: turn, span: '30', today: d('2026-09-01') });
    expect(result.health.find((row) => row.metric === 'steps')).toMatchObject({ metric: 'steps', before: 4000, after: 8000 });
    expect(result.health.find((row) => row.metric === 'sleep')).toBeUndefined();
  });

  it('leaves today’s unfinished steps out of the side after', () => {
    const today = addDaysToDateString(turn, 10);
    const health: HealthDay[] = diary(addDaysToDateString(turn, -10), 21, () => ({ level: 0 })).map((entry) => ({
      date: entry.date,
      steps: entry.date === today ? 800 : 8000,
      sleep_minutes: null,
      resting_hr: null,
      exercise_minutes: null,
      synced_at: 'X',
      restored: false, ...NO_SLEEP_DETAILS,
    }));
    const result = compareTurningPoint({ days, health, date: turn, span: '30', today });
    expect(result.health.find((row) => row.metric === 'steps')).toEqual({ metric: 'steps', before: 8000, after: 8000, verdict: null });
  });

  it('flags windows in different seasons', () => {
    expect(seasonOf(d('2026-01-15'))).toBe(0);
    expect(seasonOf(d('2026-12-01'))).toBe(0);
    expect(seasonOf(d('2026-07-01'))).toBe(2);
    expect(compareTurningPoint({ days, health: [], date: turn, span: '90', today: d('2026-12-01') }).seasons).toBe(true);
    expect(compareTurningPoint({ days, health: [], date: d('2026-07-15'), span: '30', today: d('2026-12-01') }).seasons).toBe(false);
  });
});

describe('verdict on a turning point', () => {
  const energy: ScaleFacts = { id: 1, name: 'Energie', min: 1, max: 5, kind: 'rating' };
  // Wavy around 3 for well over a year, clearly higher (and more energy) in the 30 days after the turning point.
  const long = buildDays(
    Array.from({ length: 700 }, (_, i) => {
      const date = addDaysToDateString(d('2025-01-01'), i);
      const wave = (Number(date.slice(8, 10)) % 5) / 4 - 0.5;
      const after = date > turn && date <= addDaysToDateString(turn, 30);
      return { date, time: '20:00', level: after ? 4.5 + wave / 2 : 3 + wave, activity_ids: [], scales: [{ scale_id: 1, value: after ? 5 : 2 + (i % 2) }] };
    }),
  );

  it('judges mood and scales like a self-experiment once "Danach" fills the span', () => {
    const result = compareTurningPoint({ days: long, health: [], date: turn, span: '30', today: d('2026-09-01'), scales: [energy] });
    expect(result).toMatchObject({ verdictState: 'final', verdictOn: null, judged: 2 });
    expect(result.verdict).toMatchObject({ kind: 'larger', preliminary: false });
    expect(result.scales).toEqual([expect.objectContaining({ scaleId: 1, after: 5, verdict: expect.objectContaining({ kind: 'larger' }) })]);
  });

  it('shows an interim state without a verdict while "Danach" still grows, and says when it is full', () => {
    const result = compareTurningPoint({ days: long, health: [], date: turn, span: '90', today: d('2026-07-10'), scales: [energy] });
    expect(result).toMatchObject({ verdictState: 'interim', verdict: null, judged: 0, length: 39 });
    expect(result.verdictOn).toBe('2026-08-31');
    expect(result.scales[0]!.verdict).toBeNull();
    // On the last day of "Danach" it is still today, so still interim; the day after it is final.
    expect(compareTurningPoint({ days: long, health: [], date: turn, span: '30', today: d('2026-07-01') }).verdictState).toBe('interim');
    expect(compareTurningPoint({ days: long, health: [], date: turn, span: '30', today: d('2026-07-02') }).verdictState).toBe('final');
  });

  it('gives no verdict for "Alle" and none without enough days', () => {
    expect(compareTurningPoint({ days: long, health: [], date: turn, span: 'all', today: d('2027-12-01') })).toMatchObject({ verdictState: 'none', verdict: null, verdictOn: null });
    expect(compareTurningPoint({ days: long, health: [], date: turn, span: '30', today: d('2026-06-04') }).verdictState).toBe('none');
  });

  it('is final when "Davor" is shortened by the start of the diary and "Danach" reached that length, but cannot be judged', () => {
    const result = compareTurningPoint({ days, health: [], date: d('2026-01-20'), span: '30', today: d('2026-09-01') });
    expect(result).toMatchObject({ length: 19, verdictState: 'final', verdict: { kind: 'unjudgeable' }, judged: 0 });
  });

  it('works out whether "Davor" lay below the usual', () => {
    const dip = buildDays(diary(d('2026-01-01'), 240, (date) => ({ level: date >= '2026-05-02' && date < turn ? 2 : date > turn ? 3.5 : 3.5 })));
    expect(compareTurningPoint({ days: dip, health: [], date: turn, span: '30', today: d('2026-09-01') }).regression).toBe(true);
    const flat = buildDays(diary(d('2026-01-01'), 240, (date) => ({ level: date > turn ? 4 : 3 })));
    expect(compareTurningPoint({ days: flat, health: [], date: turn, span: '30', today: d('2026-09-01') }).regression).toBe(false);
    // Nothing before "Davor": cannot tell.
    expect(compareTurningPoint({ days: flat, health: [], date: turn, span: 'all', today: d('2027-09-01') }).regression).toBeNull();
    // A fall afterwards is no return to the usual.
    const fall = buildDays(diary(d('2026-01-01'), 240, (date) => ({ level: date > turn ? 1 : date >= '2026-05-02' ? 2 : 3.5 })));
    expect(compareTurningPoint({ days: fall, health: [], date: turn, span: '30', today: d('2026-09-01') }).regression).toBeNull();
    expect(belowUsual(flat.slice(0, 10), { from: d('2026-01-05'), to: d('2026-01-10') }, 3)).toBeNull();
  });
});

describe('roomInYear', () => {
  it('counts the year of the date', () => {
    expect(roomInYear(['2025-01-01', '2025-02-01', '2026-01-01'], '2025-12-31')).toBe(2);
    expect(roomInYear(['2025-01-01', '2025-02-01', '2025-03-01', '2025-04-01'], '2025-12-31')).toBe(0);
  });
});

describe('days above and below the usual range', () => {
  // "Ok" for months; before the turning point three days at "Gut", after it five at "Gut" and five at "Mies":
  // the same mean on both sides, very different stretches.
  const plain = buildDays(
    diary(d('2026-01-01'), 240, (date) => {
      const before = ['2026-05-10', '2026-05-15', '2026-05-20'];
      const above = ['2026-06-05', '2026-06-08', '2026-06-11', '2026-06-14', '2026-06-17'];
      const below = ['2026-06-06', '2026-06-09', '2026-06-12', '2026-06-15', '2026-06-18'];
      return { level: before.includes(date) || above.includes(date) ? 4 : below.includes(date) ? 2 : 3 };
    }),
  );

  it('counts them on each side, worked out over the whole diary', () => {
    const result = compareTurningPoint({ days: plain, health: [], date: turn, span: '30', today: d('2026-09-01') });
    expect(result.usual).toEqual({ before: { above: 3, below: 0, days: 30 }, after: { above: 5, below: 5, days: 30 } });
    expect(result.afterMean).toBeCloseTo(3);
    const handed = compareTurningPoint({ days: plain, health: [], date: turn, span: '30', today: d('2026-09-01'), ranges: usualRanges(plain) });
    expect(handed.usual).toEqual(result.usual);
  });

  it('counts nothing without enough days or without a usual range', () => {
    expect(compareTurningPoint({ days: plain, health: [], date: turn, span: '30', today: addDaysToDateString(turn, 3) }).usual).toBeNull();
    const short = buildDays(diary(d('2026-05-27'), 12, () => ({ level: 3 })));
    expect(short.length).toBeLessThan(14);
    expect(compareTurningPoint({ days: short, health: [], date: turn, span: '30', today: d('2026-06-07') }).usual).toBeNull();
  });
});
