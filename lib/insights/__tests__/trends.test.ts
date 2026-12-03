import { NO_SLEEP_DETAILS } from '@/db/repositories/health';
import type { HealthDay } from '@/db/schema';
import { addDaysToDateString } from '@/lib/dates';

import { buildDays, type EntryFacts } from '../days';
import { buildTrends, MOOD_MIN_CHANGE, seriesTrend, trendUsual, usualShift, type TrendPoint } from '../trends';
import { usualRanges } from '../usual';
import { d } from './fixtures';

const today = d('2026-11-23');

/** One value per day, `weeks` given newest first, seven equal days each, ending today. */
function weekly(weeks: number[]): TrendPoint[] {
  return weeks.flatMap((value, week) => Array.from({ length: 7 }, (_, i) => ({ date: addDaysToDateString(today, -7 * week - i), value })));
}

describe('seriesTrend', () => {
  it('finds a run of weekly means and where it began', () => {
    const { run } = seriesTrend(weekly([4.3, 4.1, 3.9, 3.7, 4.5, 4.5]), today, MOOD_MIN_CHANGE);
    expect(run).toMatchObject({ direction: 'up', weeks: 3, since: d('2026-10-27') });
    expect(run!.from).toBeCloseTo(3.7);
    expect(run!.to).toBeCloseTo(4.3);
  });

  it('keeps going through equal weeks and stops at the first week the other way', () => {
    const { run } = seriesTrend(weekly([3, 3.4, 3.4, 3.8, 3.6]), today, MOOD_MIN_CHANGE);
    expect(run).toMatchObject({ direction: 'down', weeks: 3 });
    expect(run!.from).toBeCloseTo(3.8);
  });

  it('ignores runs that are too short or too small', () => {
    expect(seriesTrend(weekly([4.3, 4.1, 3.9, 4.5]), today, MOOD_MIN_CHANGE).run).toBeNull();
    expect(seriesTrend(weekly([4.0, 3.95, 3.9, 3.85, 3.8]), today, MOOD_MIN_CHANGE).run).toBeNull();
  });

  it('does not count a day-to-day zigzag as a trend', () => {
    const points = Array.from({ length: 70 }, (_, i) => ({ date: addDaysToDateString(today, -i), value: i % 2 ? 3 : 5 }));
    expect(seriesTrend(points, today, MOOD_MIN_CHANGE)).toEqual({ run: null, shift: null });
  });

  it('needs four days in a week; a thin week ends the run', () => {
    const points = weekly([4.3, 4.1, 3.9, 3.7]).filter((point) => point.date > addDaysToDateString(today, -14) || point.date < addDaysToDateString(today, -18));
    expect(seriesTrend(points, today, MOOD_MIN_CHANGE).run).toBeNull();
  });

  it('compares the last four weeks with the quarter before', () => {
    const { shift } = seriesTrend(weekly([3.5, 3.5, 3.5, 3.5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]), today, MOOD_MIN_CHANGE);
    expect(shift).toEqual({ direction: 'down', recent: 3.5, before: 4 });
  });

  it('leaves the comparison out without enough values before', () => {
    expect(seriesTrend(weekly([3.5, 3.5, 3.5, 3.5, 4, 4, 4, 4, 4]), today, MOOD_MIN_CHANGE).shift).toBeNull();
  });
});

describe('buildTrends', () => {
  const levels = [5, 4, 4, 3];
  const entries: EntryFacts[] = weekly(levels).map((point) => ({ date: point.date, time: '20:00', level: point.value, activity_ids: [] }));
  const steps = weekly([6000, 5500, 5000, 4000]);
  const health: HealthDay[] = steps.map((point) => ({
    date: point.date,
    steps: point.value,
    sleep_minutes: null,
    resting_hr: null,
    exercise_minutes: null,
    synced_at: '',
    restored: false, ...NO_SLEEP_DETAILS,
  }));

  it('names mood and health values with a run, and a turning point near its start', () => {
    const trends = buildTrends({
      allDays: buildDays(entries),
      scales: [],
      health,
      turningPoints: [{ date: '2026-11-01', title: 'Umzug' }],
      today,
    });
    expect(trends.map((trend) => trend.subject)).toEqual([{ kind: 'mood' }, { kind: 'health', metric: 'steps' }]);
    expect(trends[0]!.turningPoint).toEqual({ date: '2026-11-01', title: 'Umzug' });
  });

  it("leaves today's steps out, they may still grow", () => {
    const short = health.map((row) => (row.date === today ? { ...row, steps: 100 } : row));
    const [, stepsTrend] = buildTrends({ allDays: buildDays(entries), scales: [], health: short, turningPoints: [], today });
    expect(stepsTrend!.run!.to).toBe(6000);
  });
});

describe('days above and below the usual range in a mood shift', () => {
  /**
   * Sixteen weeks ending today: the quarter before on "Gut" with "Super" every seventh day, the last
   * four weeks every other day "Schlecht". The usual range stays "Gut" throughout.
   */
  const entries: EntryFacts[] = Array.from({ length: 112 }, (_, age) => {
    const level = age < 28 ? (age % 2 ? 2 : 4) : age % 7 === 0 ? 5 : 4;
    return { date: addDaysToDateString(today, -age), time: '20:00', level, activity_ids: [] };
  }).reverse();
  const allDays = buildDays(entries);

  it('counts both stretches against ranges worked out over the whole diary', () => {
    const [mood] = buildTrends({ allDays, scales: [], health: [], turningPoints: [], today });
    expect(mood!.shift).toMatchObject({ direction: 'down' });
    expect(mood!.usual).toEqual({ recent: { above: 0, below: 14, days: 28 }, before: { above: 12, below: 0, days: 84 } });
  });

  it('takes the ranges at hand and gives the same counts', () => {
    const ranges = usualRanges(allDays);
    const [mood] = buildTrends({ allDays, scales: [], health: [], turningPoints: [], today, ranges });
    expect(mood!.usual).toEqual(trendUsual(allDays, ranges, today));
  });

  it('is left out without a usual range, without a shift and for health values', () => {
    expect(trendUsual(allDays, [], today)).toBeNull();
    const steady = buildTrends({ allDays: buildDays(weekly([5, 4, 4, 3]).map((point) => ({ date: point.date, time: '20:00', level: point.value, activity_ids: [] }))), scales: [], health: [], turningPoints: [], today });
    expect(steady[0]!.shift).toBeNull();
    expect(steady[0]!.usual).toBeNull();
  });
});

describe('the same mean with days outside the usual range that moved', () => {
  /** Sixteen weeks of "Gut"; in the last four weeks `extra(age)` may give another level. */
  function diary(extra: (age: number) => number | null) {
    const entries: EntryFacts[] = Array.from({ length: 112 }, (_, age) => ({
      date: addDaysToDateString(today, -age),
      time: '20:00',
      level: (age < 28 ? extra(age) : null) ?? 4,
      activity_ids: [],
    })).reverse();
    return buildDays(entries);
  }

  it('shows mood when the share outside moved although the mean did not', () => {
    // One "Super" and one "Ok" in each of the last four weeks: weekly means stay at 4.
    const allDays = diary((age) => (age % 7 === 1 ? 5 : age % 7 === 2 ? 3 : null));
    const [mood] = buildTrends({ allDays, scales: [], health: [], turningPoints: [], today });
    expect(mood).toMatchObject({ subject: { kind: 'mood' }, run: null, shift: null, usualShift: 'more' });
    expect(mood!.usual).toEqual({ recent: { above: 4, below: 4, days: 28 }, before: { above: 0, below: 0, days: 84 } });
  });

  it('shows nothing when neither the mean nor the days outside moved', () => {
    expect(buildTrends({ allDays: diary(() => null), scales: [], health: [], turningPoints: [], today })).toEqual([]);
  });

  it('needs 10 percentage points on one side and the days of the mean comparison', () => {
    const counts = (above: number, below: number, days: number) => ({ above, below, days });
    expect(usualShift({ recent: counts(2, 0, 20), before: counts(0, 0, 50) })).toBe('more');
    expect(usualShift({ recent: counts(2, 0, 21), before: counts(0, 0, 50) })).toBeNull();
    expect(usualShift({ recent: counts(0, 0, 20), before: counts(5, 3, 50) })).toBe('less');
    expect(usualShift({ recent: counts(4, 0, 20), before: counts(0, 5, 50) })).toBe('mixed');
    // 25 % above instead of 10 %, below 0 % instead of 2 %: a small counter-move, still "more".
    expect(usualShift({ recent: counts(5, 0, 20), before: counts(5, 1, 50) })).toBe('more');
    expect(usualShift({ recent: counts(4, 0, 13), before: counts(0, 0, 50) })).toBeNull();
    expect(usualShift({ recent: counts(4, 0, 20), before: counts(0, 0, 41) })).toBeNull();
    expect(usualShift(null)).toBeNull();
  });
});
