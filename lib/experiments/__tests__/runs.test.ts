import type { HealthDay } from '@/db/schema';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { buildDays } from '@/lib/insights';

import type { ExperimentFacts } from '../compare';
import { otherRuns } from '../runs';

const d = (value: string) => value as DateString;

/** Wavy around 3 for over a year and a half, 4.5 in each run of "Kein Kaffee". */
const first: ExperimentFacts = { id: 1, title: 'Kein Kaffee', start_date: '2026-03-01', end_date: '2026-03-28' };
const second: ExperimentFacts = { id: 2, title: ' kein kaffee', start_date: '2026-06-01', end_date: '2026-06-28' };
const third: ExperimentFacts = { id: 3, title: 'Kein Kaffee', start_date: '2026-09-20', end_date: '2026-10-17' };
const other: ExperimentFacts = { id: 4, title: 'Tee', start_date: '2026-04-01', end_date: '2026-04-28' };
const inRun = (date: string) => [first, second].some((run) => date >= run.start_date && date <= run.end_date);
const days = buildDays(
  Array.from({ length: 640 }, (_, i) => {
    const date = addDaysToDateString(d('2025-01-01'), i);
    const wave = (Number(date.slice(8, 10)) % 5) / 4 - 0.5;
    return { date, time: '20:00', level: inRun(date) ? 4.5 : 3 + wave, activity_ids: [] };
  }),
);
const input = { experiments: [third, other, second, first], days, health: [] as HealthDay[], scales: [], today: d('2026-09-26') };

describe('otherRuns', () => {
  it('lists the other runs with the same folded title, oldest first, each with its own numbers', () => {
    const runs = otherRuns({ ...input, experiment: second });
    expect(runs.map((run) => run.experiment.id)).toEqual([1, 3]);
    expect(runs[0]).toMatchObject({ state: 'over', verdict: expect.objectContaining({ kind: expect.any(String) }) });
    expect(runs[0]!.during! - runs[0]!.before!).toBeGreaterThan(1);
    expect(runs[0]!.usual).toMatchObject({ before: { days: 28 }, after: { days: 28 } });
    // A running one has no numbers yet.
    expect(runs[1]).toEqual({ experiment: third, state: 'running', before: null, during: null, verdict: null, usual: null });
  });

  it('has none for an experiment that was done once', () => {
    expect(otherRuns({ ...input, experiment: other })).toEqual([]);
  });
});
