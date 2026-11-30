import type { HealthDay } from '@/db/schema';
import { addDaysToDateString, daysBetween, type DateString } from '@/lib/dates';
import { daysIn, mean, moodDistribution, usualCounts, usualRanges, windowLength, type DayWindow, type InsightDay, type LevelShare, type UsualCounts, type UsualRange } from '@/lib/insights';
import { roundDecimal } from '@/lib/insights/format';
import { settledValue, type HealthMetric } from '@/lib/insights/healthStats';
import { scaleDayValue, type ScaleFacts } from '@/lib/insights/scales';
import {
  activityShifts,
  belowUsual,
  differentSeasons,
  healthSeries,
  healthShifts,
  MIN_HEALTH_DAYS,
  MIN_SIDE_DAYS,
  scaleValues,
  sideCounts,
  type ActivityShift,
  type HealthShift,
  type SideCounts,
} from '@/lib/turning/compare';

import { noiseCheck, type NoiseVerdict } from '@/lib/insights/noise';
import { experimentLength, experimentState, overlaps, type ExperimentSpan, type ExperimentState } from './rules';

/**
 * The days before an experiment next to the days in it. "Davor" is as long as the experiment
 * actually ran (`end_date - start_date + 1`), right before the start and shortened to what the
 * diary gives; "Im Experiment" runs from the start to the end or today. Shares the arithmetic with
 * the turning points: there `after`/`afterShare`/`afterDays` mean "im Experiment" here.
 *
 * Whether a difference goes beyond the usual ups and downs (`noise.ts`) is only judged once the
 * experiment is over; while it runs there are numbers and the course, no verdict. Like every
 * insight it describes the diary and says nothing about cause and effect.
 */

/** The hint about the seasons only from this length on, or it would fire at every turn of a month. */
export const SEASON_MIN_DAYS = 42;

export interface ExperimentFacts extends ExperimentSpan {
  id: number;
  title: string;
}

export interface ValueComparison {
  before: number;
  during: number;
  /** Only once the experiment is over; null while it runs or when the value was not judged. */
  verdict: NoiseVerdict | null;
}

export interface ScaleShift extends ValueComparison {
  scaleId: number;
  beforeDays: number;
  duringDays: number;
}

export interface HealthComparison extends HealthShift {
  verdict: NoiseVerdict | null;
}

export interface CheckInCounts {
  /** Days with an answer, and how many of them said "kept". */
  answered: number;
  kept: number;
  /** The day a "no" ended the experiment, or null. */
  endedByNo: DateString | null;
  /** The latest day with an answer, or null: "Jetzt beenden" says when it removes answers. */
  lastAnswered: DateString | null;
}

/**
 * "Danach" (A-B-A): the days after the end, as many as the experiment ran. Shown once they all lie
 * before today, purely describing; the verdict above stays as it was at the end (E12, E17) and
 * "Danach" gets none of its own. `none` while there is nothing to compare at all (running, too
 * short, too few days), `waiting` until the stretch is over, `few` with too few days with entries.
 */
export type Afterwards =
  | { kind: 'none' }
  | { kind: 'waiting'; window: DayWindow; on: DateString }
  | { kind: 'few'; window: DayWindow; days: number }
  | AfterwardsReady;

export interface AfterwardsReady {
  kind: 'ready';
  window: DayWindow;
  /** Days with entries in it. */
  days: number;
  mood: number;
  /** Which of the two the mood afterwards lies nearer to; `between` when exactly in the middle. */
  closer: 'before' | 'during' | 'between';
  distribution: LevelShare[];
  usual: UsualCounts | null;
  /** For the scales and health values compared above, when there are enough values afterwards. */
  scales: { scaleId: number; value: number }[];
  health: { metric: HealthMetric; value: number }[];
  /** The share of days for each activity listed above. */
  activities: { activityId: number; share: number }[];
  /** Other experiments that shared days with "Danach". */
  overlap: ExperimentFacts[];
}

export interface ExperimentComparison {
  state: ExperimentState;
  /** Days from start to end, both included. */
  total: number;
  /** Days of the experiment up to today; `total` once it is over, 0 while it is planned. */
  elapsed: number;
  /** Ended before reaching `MIN_SIDE_DAYS` days: there is no comparison, ever. */
  tooShort: boolean;
  before: DayWindow | null;
  during: DayWindow | null;
  beforeDays: number;
  duringDays: number;
  /** Both sides have at least `MIN_SIDE_DAYS` days with entries. */
  enough: boolean;
  mood: ValueComparison | null;
  distribution: { before: LevelShare[]; during: LevelShare[] };
  /** Days above and below the usual range before and in the experiment (`after` is "im Experiment"); null without enough days or without a usual range. */
  usual: SideCounts | null;
  scales: ScaleShift[];
  health: HealthComparison[];
  /** `after` there means "im Experiment" here. */
  activities: ActivityShift[];
  /** Number of values with a verdict (not "unjudgeable"); above one the page says more values make a chance hit likelier. */
  judged: number;
  seasons: boolean;
  /** "Davor" lay clearly below the usual and the experiment higher, so part of the rise may be the return to it. */
  regression: boolean;
  /** Other experiments that shared days with "Im Experiment" (up to today), and those that ran in "Davor". */
  overlapDuring: ExperimentFacts[];
  overlapBefore: ExperimentFacts[];
  afterwards: Afterwards;
}

export interface ExperimentInput {
  experiment: ExperimentFacts;
  /** Every experiment; the experiment itself is skipped. */
  experiments: readonly ExperimentFacts[];
  /** Every day of the diary, oldest first. */
  days: readonly InsightDay[];
  health: readonly HealthDay[];
  /** Active scales in display order. */
  scales: readonly ScaleFacts[];
  today: DateString;
  /** `usualRanges(days)` when it is already at hand; worked out here otherwise, and only with enough days. */
  ranges?: readonly UsualRange[];
}

export function compareExperiment({ experiment, experiments, days, health, scales, today, ranges }: ExperimentInput): ExperimentComparison {
  const start = experiment.start_date as DateString;
  const end = experiment.end_date as DateString;
  const state = experimentState(experiment, today);
  const total = experimentLength(experiment);
  const elapsed = state === 'planned' ? 0 : daysBetween(start, end < today ? end : today) + 1;
  const tooShort = state === 'over' && total < MIN_SIDE_DAYS;

  const first = days[0]?.date;
  const beforeFrom = addDaysToDateString(start, -total);
  const before = first !== undefined && first < start ? { from: first > beforeFrom ? first : beforeFrom, to: addDaysToDateString(start, -1) } : null;
  const during = elapsed > 0 ? { from: start, to: addDaysToDateString(start, elapsed - 1) } : null;
  const beforeList = before ? daysIn(days, before) : [];
  const duringList = during ? daysIn(days, during) : [];
  const enough = beforeList.length >= MIN_SIDE_DAYS && duringList.length >= MIN_SIDE_DAYS;
  const judge = enough && state === 'over';
  const lb = before ? windowLength(before) : 0;

  const verdictOf = (series: ReadonlyMap<string, number>, minDays: number): NoiseVerdict | null =>
    judge ? noiseCheck({ series, start, beforeLength: lb, duringLength: elapsed, minDays }) : null;

  const beforeMean = mean(beforeList.map((day) => day.mean));
  const duringMean = mean(duringList.map((day) => day.mean));
  const mood =
    enough && beforeMean !== null && duringMean !== null
      ? { before: beforeMean, during: duringMean, verdict: verdictOf(new Map(days.map((day) => [day.date, day.mean])), MIN_SIDE_DAYS) }
      : null;

  const scaleShifts = enough
    ? scaleValues(days, scales, beforeList, duringList).map((row) => ({
        scaleId: row.scaleId,
        before: row.before,
        during: row.after,
        beforeDays: row.beforeDays,
        duringDays: row.afterDays,
        verdict: verdictOf(row.series, MIN_SIDE_DAYS),
      }))
    : [];
  const healthRows = enough && before && during ? healthShifts(health, before, during, today) : [];
  const healthComparisons = healthRows.map((row) => ({ ...row, verdict: verdictOf(healthSeries(health, row.metric, today), MIN_HEALTH_DAYS) }));

  const verdicts = [mood?.verdict, ...scaleShifts.map((row) => row.verdict), ...healthComparisons.map((row) => row.verdict)];
  const others = experiments.filter((other) => other.id !== experiment.id);
  const activities = enough ? activityShifts(beforeList, duringList) : [];
  const usualRangesNow = enough ? (ranges ?? usualRanges(days)) : [];

  return {
    state,
    total,
    elapsed,
    tooShort,
    before,
    during,
    beforeDays: beforeList.length,
    duringDays: duringList.length,
    enough,
    mood,
    distribution: { before: moodDistribution(beforeList, null), during: moodDistribution(duringList, null) },
    usual: enough ? sideCounts(days, usualRangesNow, before, during) : null,
    scales: scaleShifts,
    health: healthComparisons,
    activities,
    judged: verdicts.filter((verdict) => verdict && verdict.kind !== 'unjudgeable').length,
    seasons: total >= SEASON_MIN_DAYS && !!before && !!during && differentSeasons(before, during),
    // Only a rise can be partly the return to the usual; a further fall cannot.
    regression: enough && before !== null && beforeMean !== null && duringMean !== null && duringMean > beforeMean && belowUsual(days, before, beforeMean) === true,
    // Against the days compared so far, so one that has not begun yet is not named.
    overlapDuring: during ? others.filter((other) => overlaps(other, { start_date: during.from, end_date: during.to })) : [],
    overlapBefore: before ? others.filter((other) => overlaps(other, { start_date: before.from, end_date: before.to })) : [],
    afterwards:
      state === 'over' && !tooShort && mood
        ? afterwardsOf({ end, total, today, days, health, scales, others, mood, scaleShifts, healthComparisons, activities, ranges: usualRangesNow })
        : { kind: 'none' },
  };
}

function afterwardsOf(input: {
  end: DateString;
  total: number;
  today: DateString;
  days: readonly InsightDay[];
  health: readonly HealthDay[];
  scales: readonly ScaleFacts[];
  others: readonly ExperimentFacts[];
  mood: ValueComparison;
  scaleShifts: readonly ScaleShift[];
  healthComparisons: readonly HealthComparison[];
  activities: readonly ActivityShift[];
  ranges: readonly UsualRange[];
}): Afterwards {
  const { end, total, today, days, mood } = input;
  const window = { from: addDaysToDateString(end, 1), to: addDaysToDateString(end, total) };
  // Today may still get entries and health values, so "Danach" counts from tomorrow on.
  if (window.to >= today) return { kind: 'waiting', window, on: addDaysToDateString(window.to, 1) };
  const list = daysIn(days, window);
  if (list.length < MIN_SIDE_DAYS) return { kind: 'few', window, days: list.length };

  const value = mean(list.map((day) => day.mean))!;
  // On the values as the page shows them (one decimal), so the sentence never contradicts the numbers.
  const shown = (x: number) => roundDecimal(x, 1);
  const toBefore = Math.abs(shown(value) - shown(mood.before));
  const toDuring = Math.abs(shown(value) - shown(mood.during));
  const scales = input.scaleShifts.flatMap((row) => {
    const scale = input.scales.find((one) => one.id === row.scaleId);
    const values = scale ? list.flatMap((day) => scaleDayValue(day, scale) ?? []) : [];
    return values.length >= MIN_SIDE_DAYS ? [{ scaleId: row.scaleId, value: mean(values)! }] : [];
  });
  const health = input.healthComparisons.flatMap((row) => {
    const values = input.health
      .filter((day) => day.date >= window.from && day.date <= window.to)
      .flatMap((day) => settledValue(day, row.metric, today) ?? []);
    return values.length >= MIN_HEALTH_DAYS ? [{ metric: row.metric, value: mean(values)! }] : [];
  });
  return {
    kind: 'ready',
    window,
    days: list.length,
    mood: value,
    closer: Math.abs(toBefore - toDuring) < 1e-9 ? 'between' : toBefore < toDuring ? 'before' : 'during',
    distribution: moodDistribution(list, null),
    usual: usualCounts(days, input.ranges, window),
    scales,
    health,
    activities: input.activities.map((row) => ({ activityId: row.activityId, share: list.filter((day) => day.activities.has(row.activityId)).length / list.length })),
    overlap: input.others.filter((other) => overlaps(other, { start_date: window.from, end_date: window.to })),
  };
}

/**
 * "Eingehalten an X von Y Tagen mit Antwort", and whether a "no" ended it: that "no" sits on the
 * day after the end, or on the start day when the experiment ended there.
 */
export function checkInCounts(experiment: ExperimentSpan, answers: readonly { date: string; kept: boolean }[]): CheckInCounts {
  const endedByNo = answers.find((answer) => !answer.kept && (answer.date > experiment.end_date || (answer.date === experiment.start_date && experiment.end_date === experiment.start_date)));
  return {
    answered: answers.length,
    kept: answers.filter((answer) => answer.kept).length,
    endedByNo: (endedByNo?.date as DateString | undefined) ?? null,
    lastAnswered: answers.reduce<DateString | null>((last, answer) => (last === null || answer.date > last ? (answer.date as DateString) : last), null),
  };
}
