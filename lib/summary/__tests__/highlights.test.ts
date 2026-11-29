import { addDaysToDateString, daysBetween, type DateString } from '@/lib/dates';
import { buildDays } from '@/lib/insights/days';

import { entry, run } from '@/lib/insights/__tests__/fixtures';

import {
  DISTANCE_POINTS,
  MIN_GAP_DAYS,
  MONTH_HIGHLIGHTS,
  monthHighlights,
  NOTE_POINTS,
  scoreDays,
  YEAR_TOP_HIGHLIGHTS,
  yearHighlights,
  type DayExtras,
} from '../highlights';

const d = (value: string) => value as DateString;
const extras = (patch: Partial<DayExtras> = {}): DayExtras => ({
  noteLength: new Map(),
  photoDays: new Set(),
  turningDays: new Set(),
  experimentDays: new Set(),
  hidden: new Set(),
  ...patch,
});
const times = (n: number, level: number) => Array.from({ length: n }, () => level);
/** Sixty "Ok" days before November, so the usual range is just "Ok". */
const history = run('2026-09-01', times(61, 3));
const scoreOf = (scored: ReturnType<typeof scoreDays>, date: string) => scored.find((day) => day.date === date);

describe('scoreDays', () => {
  it('weighs a day above and a day below the usual range the same', () => {
    const november = run('2026-11-01', [3, 3, 5, 3, 3, 3, 1, 3, 3, 3]);
    const scored = scoreDays(buildDays([...history, ...november]), d('2026-11-01'), d('2026-11-30'), extras());
    const high = scoreOf(scored, '2026-11-03')!;
    const low = scoreOf(scored, '2026-11-07')!;
    expect(high.position).toBe('above');
    expect(low.position).toBe('below');
    expect(high.distance).toBe(2);
    expect(low.distance).toBe(2);
    expect(high.score).toBe(2 * DISTANCE_POINTS);
    expect(low.score).toBe(high.score);
    expect(scoreOf(scored, '2026-11-01')!.score).toBe(0);
    // Both stand in the timeline, the hard day as well (E5).
    expect(monthHighlights(scored).map((day) => day.date)).toEqual(['2026-11-03', '2026-11-07']);
  });

  it('adds points for a note, more for a long one but capped, a photo, a turning point and an experiment', () => {
    const november = run('2026-11-01', times(5, 3));
    const scored = scoreDays(buildDays([...history, ...november]), d('2026-11-01'), d('2026-11-30'), extras({
      noteLength: new Map([['2026-11-01', 10], ['2026-11-02', 4000], ['2026-11-03', 400]]),
      photoDays: new Set(['2026-11-04']),
      turningDays: new Set(['2026-11-05']),
    }));
    const short = scoreOf(scored, '2026-11-01')!.score;
    expect(short).toBeGreaterThan(NOTE_POINTS);
    expect(scoreOf(scored, '2026-11-02')!.score).toBeGreaterThan(short);
    expect(scoreOf(scored, '2026-11-02')!.score).toBe(scoreOf(scored, '2026-11-03')!.score);
    expect(scoreOf(scored, '2026-11-04')!.score).toBeGreaterThan(0);
    expect(scoreOf(scored, '2026-11-05')!.score).toBeGreaterThan(scoreOf(scored, '2026-11-04')!.score);
  });

  it('gives no distance points to a day whose mean lies just past the range while its level is in it', () => {
    const november = [entry('2026-11-01', 3, [], null, '09:00'), entry('2026-11-01', 3, [], null, '12:00'), entry('2026-11-01', 4)];
    const day = scoreOf(scoreDays(buildDays([...history, ...november]), d('2026-11-01'), d('2026-11-30'), extras()), '2026-11-01')!;
    expect(day.position).toBe('usual');
    expect(day.distance).toBe(0);
    expect(day.score).toBe(0);
  });

  it('leaves hidden days out', () => {
    const november = run('2026-11-01', [5, 3, 3, 3, 1]);
    const scored = scoreDays(buildDays([...history, ...november]), d('2026-11-01'), d('2026-11-30'), extras({ hidden: new Set(['2026-11-05']) }));
    expect(scoreOf(scored, '2026-11-05')).toBeUndefined();
    expect(monthHighlights(scored).map((day) => day.date)).toEqual(['2026-11-01']);
  });

  it('notes the return to the usual range within 14 days after a day below it', () => {
    const november = [...run('2026-11-01', [1, 2, 2, 3]), ...run('2026-11-10', [1]), ...run('2026-11-26', [3])];
    const scored = scoreDays(buildDays([...history, ...november]), d('2026-11-01'), d('2026-11-30'), extras());
    expect(scoreOf(scored, '2026-11-01')!.recoveredOn).toBe('2026-11-04');
    expect(scoreOf(scored, '2026-11-10')!.recoveredOn).toBeNull();
    expect(scoreOf(scored, '2026-11-04')!.recoveredOn).toBeNull();
  });

  it('measures against the median of the diary while there is no usual range yet', () => {
    const scored = scoreDays(buildDays(run('2026-11-01', [4, 4, 4, 4, 1])), d('2026-11-01'), d('2026-11-30'), extras());
    expect(scoreOf(scored, '2026-11-05')).toMatchObject({ position: 'below', distance: 3 });
  });
});

describe('monthHighlights', () => {
  it('takes at most one out of three consecutive days and at most five', () => {
    // Every day of November far above the usual range, the strength rising day by day.
    const november = Array.from({ length: 30 }, (_, i) => entry(addDaysToDateString(d('2026-11-01'), i), 5));
    const noteLength = new Map(november.map((day, i) => [day.date, i * 10]));
    const picked = monthHighlights(scoreDays(buildDays([...history, ...november]), d('2026-11-01'), d('2026-11-30'), extras({ noteLength })));
    expect(picked).toHaveLength(MONTH_HIGHLIGHTS);
    for (let i = 1; i < picked.length; i++) expect(daysBetween(picked[i - 1]!.date, picked[i]!.date)).toBeGreaterThanOrEqual(MIN_GAP_DAYS);
    // The strongest days come last in the month and the list is by date.
    expect(picked.map((day) => day.date)).toEqual(['2026-11-18', '2026-11-21', '2026-11-24', '2026-11-27', '2026-11-30']);
  });

  it('keeps out days with too little to show', () => {
    const november = run('2026-11-01', times(10, 3));
    expect(monthHighlights(scoreDays(buildDays([...history, ...november]), d('2026-11-01'), d('2026-11-30'), extras()))).toEqual([]);
  });
});

describe('yearHighlights', () => {
  it('takes the strongest day of each month, then the five strongest of the year, without doubles, spread out', () => {
    const year = run('2026-01-01', Array.from({ length: 365 }, (_, i) => (i % 9 === 0 ? 5 : i % 13 === 0 ? 1 : 3)));
    // March has no day that stands out at all.
    const flat = year.map((e) => (e.date.startsWith('2026-03') ? { ...e, level: 3 } : e));
    const noteLength = new Map(flat.filter((e) => e.date.startsWith('2026-06')).map((e, i) => [e.date, 50 + i * 20]));
    const scored = scoreDays(buildDays([...run('2025-11-01', times(61, 3)), ...flat]), d('2026-01-01'), d('2026-12-31'), extras({ noteLength }));
    const picked = yearHighlights(scored);
    const chapters = picked.filter((day) => day.chapter !== null);
    expect(chapters.map((day) => day.chapter)).toEqual(['2026-01', '2026-02', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    for (const day of chapters) expect(day.date.slice(0, 7)).toBe(day.chapter);
    expect(picked.length - chapters.length).toBe(YEAR_TOP_HIGHLIGHTS);
    expect(new Set(picked.map((day) => day.date)).size).toBe(picked.length);
    const dates = picked.map((day) => day.date);
    expect([...dates].sort()).toEqual(dates);
    for (let i = 1; i < dates.length; i++) expect(daysBetween(dates[i - 1]!, dates[i]!)).toBeGreaterThanOrEqual(MIN_GAP_DAYS);
  });
});
