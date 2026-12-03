import { NO_SLEEP_DETAILS } from '@/db/repositories/health';
import type { HealthDay } from '@/db/schema';

import { pulseNorms, quantile, sleepInsights, usualBand } from '../sleep';
import { d, days, run } from './fixtures';

function health(date: string, values: Partial<HealthDay>): HealthDay {
  return { date, steps: null, sleep_minutes: null, resting_hr: null, exercise_minutes: null, synced_at: '2026-09-27T10:00:00.000Z', restored: false, ...NO_SLEEP_DETAILS, ...values };
}

function dateAt(start: string, offset: number): string {
  const base = Date.UTC(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, Number(start.slice(8, 10)));
  return new Date(base + offset * 86_400_000).toISOString().slice(0, 10);
}

describe('quantile', () => {
  it('interpolates between neighbours', () => {
    expect(quantile([1, 2, 3, 4, 5], 0.25)).toBe(2);
    expect(quantile([10, 20], 0.5)).toBe(15);
    expect(quantile([], 0.5)).toBeNull();
  });
});

describe('usualBand', () => {
  it('is the middle half of the last year, and needs two weeks of nights', () => {
    const rows = Array.from({ length: 20 }, (_, i) => health(dateAt('2026-09-01', i), { deep_minutes: 40 + i * 2 }));
    expect(usualBand(rows.slice(0, 13), 'deep', d('2026-09-30'))).toBeNull();
    // 40..78 in steps of 2: quarters at 49.5 and 68.5.
    expect(usualBand(rows, 'deep', d('2026-09-30'))).toEqual({ low: 50, high: 69 });
  });
});

describe('sleepInsights', () => {
  const window = { from: d('2026-09-01'), to: d('2026-09-28') };

  it('averages the stages and sorts mood by the usual band', () => {
    // 28 nights: deep sleep 60 minutes, every fourth night only 20 and those days are hard.
    const rows = Array.from({ length: 28 }, (_, i) =>
      health(dateAt('2026-09-01', i), {
        sleep_minutes: 420,
        light_minutes: 240,
        deep_minutes: i % 4 === 0 ? 20 : 60,
        rem_minutes: 90,
        awake_minutes: 30,
        sleep_start: i % 7 === 4 || i % 7 === 5 ? 0 : -60,
        sleep_end: i % 7 === 4 || i % 7 === 5 ? 480 : 390,
      }),
    );
    const levels = Array.from({ length: 28 }, (_, i) => (i % 4 === 0 ? 2 : 4));
    const result = sleepInsights({ health: rows, allDays: days(run('2026-09-01', levels)), window, previous: null });

    expect(result.stages!.current).toEqual({ nights: 28, light: 240, deep: 50, rem: 90, awake: 30 });

    const deep = result.mood.find((section) => section.detail === 'deep')!;
    expect(deep.bands.map((band) => [band.key, band.mean, band.days])).toEqual([
      ['below', 2, 7],
      ['usual', 4, 21],
      ['above', null, 0],
    ]);

    // 2026-09-05 and 06 are Saturday and Sunday: in this test the late nights.
    expect(result.timing!.weekend).toEqual({ nights: 8, bedtime: 0, wake: 480 });
    expect(result.timing!.workdays).toEqual({ nights: 20, bedtime: -60, wake: 390 });
  });

  it('marks a resting pulse 3 bpm over the norm of the weeks before', () => {
    const rows = Array.from({ length: 40 }, (_, i) => health(dateAt('2026-08-20', i), { resting_hr: i === 30 || i === 35 ? 62 : 56 }));
    const norms = pulseNorms(rows);
    // The first days have no norm until ten days with a pulse came before them.
    expect(norms.has('2026-08-29')).toBe(false);
    expect(norms.get('2026-08-30')).toEqual({ value: 56, norm: 56 });

    const levels = Array.from({ length: 28 }, (_, i) => (i === 18 || i === 23 ? 2 : 4));
    const pulse = sleepInsights({ health: rows, allDays: days(run('2026-09-01', levels)), window, previous: null }).pulse!;
    expect(pulse.days).toBe(28);
    expect(pulse.raised).toBe(2);
    expect(pulse.latest.map((day) => day.date)).toEqual(['2026-09-24', '2026-09-19']);
    expect(pulse.mood.raised.days).toBe(2);
    expect(pulse.mood.raised.mean).toBeNull();
    expect(pulse.mood.other.mean).toBe(4);
  });

  it('has nothing without sleep details or pulse', () => {
    const rows = [health('2026-09-02', { steps: 5000 })];
    expect(sleepInsights({ health: rows, allDays: days(run('2026-09-01', [4, 4])), window, previous: null })).toEqual({ stages: null, timing: null, mood: [], pulse: null });
  });
});
