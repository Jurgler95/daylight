import type { HealthDay } from '@/db/schema';
import { addDaysToDateString, daysBetween, type DateString } from '@/lib/dates';
import { daysIn, mean, moodDistribution, usualCounts, usualRanges, type DayWindow, type InsightDay, type LevelShare, type UsualCounts, type UsualRange } from '@/lib/insights';
import { HEALTH_METRICS, settledValue, type HealthMetric } from '@/lib/insights/healthStats';
import { noiseCheck, type NoiseVerdict } from '@/lib/insights/noise';
import { scaleDayValue, type ScaleFacts } from '@/lib/insights/scales';

/**
 * Before and after one turning point, each turning point on its own: windows of the same length on
 * both sides, the turning day itself on neither. Like every insight it describes the diary and
 * says nothing about cause and effect: people often change something right after a hard stretch,
 * so "after" tends to look better on its own.
 *
 * Whether a difference goes beyond the usual ups and downs is judged like in a self-experiment
 * (`lib/insights/noise.ts`), but only once "Danach" fills the chosen span and lies in the past
 * (`complete`): until then "Danach" still grows with every day, and a verdict that changes daily
 * would flip by chance (E12 in `docs/plans/experimente.md`). The span "Alle" gets no verdict, as
 * there are no days before "Davor" to measure the usual ups and downs on.
 */

export const TURNING_SPANS = ['30', '90', '180', 'all'] as const;
export type TurningSpan = (typeof TURNING_SPANS)[number];

/** Each side needs this many days with entries before anything is compared. */
export const MIN_SIDE_DAYS = 7;
/** An activity is listed once it was on this many days on either side. */
export const MIN_ACTIVITY_DAYS = 3;
/** Changes in the share of days smaller than this are left out. */
export const MIN_ACTIVITY_SHIFT = 0.1;
export const ACTIVITY_ROWS = 6;
/** A health value is compared once both sides have it on this many days. */
export const MIN_HEALTH_DAYS = 7;
/** "Davor" this far below the mean of all days before it hints at a return to the usual. */
export const REGRESSION_GAP = 0.3;
/** ... once there are this many days with entries before "Davor". */
export const REGRESSION_MIN_DAYS = 30;

export interface ActivityShift {
  activityId: number;
  beforeDays: number;
  afterDays: number;
  /** 0..1 of the days with entries on that side. */
  beforeShare: number;
  afterShare: number;
}

/** Days above and below the usual range before and after (or in an experiment: `after` is "im Experiment"). */
export interface SideCounts {
  before: UsualCounts;
  after: UsualCounts;
}

/**
 * Days above and below the usual range on both sides. The ranges are those of the whole diary
 * (`usualRanges`), only then cut to the windows. Null without both windows or without a range.
 */
export function sideCounts(days: readonly InsightDay[], ranges: readonly UsualRange[], before: DayWindow | null, after: DayWindow | null): SideCounts | null {
  if (!before || !after) return null;
  const b = usualCounts(days, ranges, before);
  const a = usualCounts(days, ranges, after);
  return b && a ? { before: b, after: a } : null;
}

export interface HealthShift {
  metric: HealthMetric;
  before: number;
  after: number;
}

/** A scale with enough values on both sides, and its value per day over the whole diary for the verdict. */
export interface ScaleValues {
  scaleId: number;
  before: number;
  after: number;
  beforeDays: number;
  afterDays: number;
  series: Map<string, number>;
}

/** A compared value and, once there is one, its verdict against the usual ups and downs. */
export interface JudgedShift {
  before: number;
  after: number;
  verdict: NoiseVerdict | null;
}

export interface TurningScaleShift extends JudgedShift {
  scaleId: number;
}

export interface TurningHealthShift extends HealthShift {
  verdict: NoiseVerdict | null;
}

/**
 * Whether a verdict shows: `none` for the span "Alle" or without enough days, `interim` while
 * "Danach" still grows, `final` once it fills the span and lies before today.
 */
export type TurningVerdictState = 'none' | 'interim' | 'final';

export interface TurningComparison {
  /** Days per side; the shorter of what the span asks for and what both sides can give. */
  length: number;
  before: DayWindow | null;
  after: DayWindow | null;
  beforeDays: number;
  afterDays: number;
  /** False while a side has fewer than `MIN_SIDE_DAYS` days with entries. */
  enough: boolean;
  beforeMean: number | null;
  afterMean: number | null;
  distribution: { before: LevelShare[]; after: LevelShare[] };
  /** Days above and below the usual range on each side; null without both windows or without a usual range. */
  usual: SideCounts | null;
  activities: ActivityShift[];
  health: TurningHealthShift[];
  /** Scales with enough values on both sides, in display order. */
  scales: TurningScaleShift[];
  /** The two windows sit in different seasons, so part of any difference may simply be the time of year. */
  seasons: boolean;
  verdictState: TurningVerdictState;
  /** The day the verdict shows when it is `interim`: the day after "Danach" fills the span. */
  verdictOn: DateString | null;
  /** The mood's verdict, only when `final`. */
  verdict: NoiseVerdict | null;
  /** Values with a verdict (not "unjudgeable"); above one the page says more values make a chance hit likelier. */
  judged: number;
  /**
   * "Davor" lay clearly below the mean of the days before it and "Danach" higher: `true`; `false`
   * when it did not; null when there are too few days before "Davor" to tell, or "Danach" is not higher.
   */
  regression: boolean | null;
}

/** 0 winter, 1 spring, 2 summer, 3 autumn (meteorological, northern). */
export function seasonOf(date: DateString): number {
  return Math.floor((Number(date.slice(5, 7)) % 12) / 3);
}

function middle(window: DayWindow): DateString {
  return addDaysToDateString(window.from, Math.floor(daysBetween(window.from, window.to) / 2));
}

/** The middles of the two windows sit in different seasons, so part of any difference may simply be the time of year. */
export function differentSeasons(before: DayWindow, after: DayWindow): boolean {
  return seasonOf(middle(before)) !== seasonOf(middle(after));
}

export interface TurningInput {
  /** Every day of the diary, oldest first. */
  days: readonly InsightDay[];
  health: readonly HealthDay[];
  date: DateString;
  span: TurningSpan;
  today: DateString;
  /** `usualRanges(days)` when it is already at hand (`readUsualRanges`); worked out here otherwise. */
  ranges?: readonly UsualRange[];
  /** Active scales in display order; none when left out. */
  scales?: readonly ScaleFacts[];
}

export function compareTurningPoint({ days, health, date, span, today, ranges, scales = [] }: TurningInput): TurningComparison {
  const first = days[0]?.date ?? date;
  const beforeAvailable = Math.max(0, daysBetween(first, date));
  const available = Math.min(beforeAvailable, Math.max(0, daysBetween(date, today)));
  const length = span === 'all' ? available : Math.min(Number(span), available);
  // The length both sides reach once "Danach" stops growing; "Danach" is over the day after its last day.
  const finalLength = span === 'all' ? beforeAvailable : Math.min(Number(span), beforeAvailable);
  const before = length > 0 ? { from: addDaysToDateString(date, -length), to: addDaysToDateString(date, -1) } : null;
  const after = length > 0 ? { from: addDaysToDateString(date, 1), to: addDaysToDateString(date, length) } : null;
  const beforeDays = before ? daysIn(days, before) : [];
  const afterDays = after ? daysIn(days, after) : [];
  const enough = beforeDays.length >= MIN_SIDE_DAYS && afterDays.length >= MIN_SIDE_DAYS;
  const beforeMean = mean(beforeDays.map((day) => day.mean));
  const afterMean = mean(afterDays.map((day) => day.mean));

  const complete = length > 0 && length === finalLength && !!after && after.to < today;
  const verdictState: TurningVerdictState = !enough || span === 'all' ? 'none' : complete ? 'final' : 'interim';
  const verdictOf = (series: ReadonlyMap<string, number>, minDays: number): NoiseVerdict | null =>
    verdictState === 'final' && after ? noiseCheck({ series, start: after.from, beforeLength: length, duringLength: length, minDays, gap: 1 }) : null;

  const scaleRows = enough ? scaleValues(days, scales, beforeDays, afterDays) : [];
  const healthRows = before && after ? healthShifts(health, before, after, today) : [];
  const verdict = enough ? verdictOf(new Map(days.map((day) => [day.date, day.mean])), MIN_SIDE_DAYS) : null;
  const scaleShifts = scaleRows.map((row) => ({ scaleId: row.scaleId, before: row.before, after: row.after, verdict: verdictOf(row.series, MIN_SIDE_DAYS) }));
  const healthComparisons = healthRows.map((row) => ({ ...row, verdict: enough ? verdictOf(healthSeries(health, row.metric, today), MIN_HEALTH_DAYS) : null }));
  const verdicts = [verdict, ...scaleShifts.map((row) => row.verdict), ...healthComparisons.map((row) => row.verdict)];

  return {
    length,
    before,
    after,
    beforeDays: beforeDays.length,
    afterDays: afterDays.length,
    enough,
    beforeMean,
    afterMean,
    distribution: { before: moodDistribution(beforeDays, null), after: moodDistribution(afterDays, null) },
    usual: enough ? sideCounts(days, ranges ?? usualRanges(days), before, after) : null,
    activities: enough ? activityShifts(beforeDays, afterDays) : [],
    health: healthComparisons,
    scales: scaleShifts,
    seasons: !!before && !!after && differentSeasons(before, after),
    verdictState,
    verdictOn: verdictState === 'interim' ? addDaysToDateString(date, finalLength + 1) : null,
    verdict,
    judged: verdicts.filter((one) => one && one.kind !== 'unjudgeable').length,
    regression:
      enough && before && beforeMean !== null && afterMean !== null && afterMean > beforeMean ? belowUsual(days, before, beforeMean) : null,
  };
}

/**
 * "Davor" lay at least `REGRESSION_GAP` below the mean of all days with entries before it: then
 * part of a rise afterwards may be the return to the usual. Null with fewer than
 * `REGRESSION_MIN_DAYS` days before "Davor" to tell.
 */
export function belowUsual(days: readonly InsightDay[], before: DayWindow, beforeMean: number): boolean | null {
  const earlier = days.filter((day) => day.date < before.from);
  if (earlier.length < REGRESSION_MIN_DAYS) return null;
  return beforeMean <= mean(earlier.map((day) => day.mean))! - REGRESSION_GAP;
}

/** Each scale with at least `MIN_SIDE_DAYS` values on both sides, with its series over the whole diary. */
export function scaleValues(days: readonly InsightDay[], scales: readonly ScaleFacts[], before: readonly InsightDay[], after: readonly InsightDay[]): ScaleValues[] {
  const values = (list: readonly InsightDay[], scale: ScaleFacts) =>
    list.flatMap((day) => {
      const value = scaleDayValue(day, scale);
      return value === null ? [] : [value];
    });
  return scales.flatMap((scale) => {
    const b = values(before, scale);
    const a = values(after, scale);
    if (b.length < MIN_SIDE_DAYS || a.length < MIN_SIDE_DAYS) return [];
    const series = new Map<string, number>();
    for (const day of days) {
      const value = scaleDayValue(day, scale);
      if (value !== null) series.set(day.date, value);
    }
    return [{ scaleId: scale.id, before: mean(b)!, after: mean(a)!, beforeDays: b.length, afterDays: a.length, series }];
  });
}

/** Settled values only, so an unfinished today is missing rather than counted short. */
export function healthSeries(rows: readonly HealthDay[], metric: HealthMetric, today: DateString): Map<string, number> {
  const series = new Map<string, number>();
  for (const row of rows) {
    const value = settledValue(row, metric, today);
    if (value !== null) series.set(row.date, value);
  }
  return series;
}

/** Activities whose share of days moved most, either way. */
export function activityShifts(before: readonly InsightDay[], after: readonly InsightDay[]): ActivityShift[] {
  const count = (list: readonly InsightDay[]) => {
    const counts = new Map<number, number>();
    for (const day of list) for (const id of day.activities) counts.set(id, (counts.get(id) ?? 0) + 1);
    return counts;
  };
  const b = count(before);
  const a = count(after);
  return [...new Set([...b.keys(), ...a.keys()])]
    .map((activityId) => {
      const beforeDays = b.get(activityId) ?? 0;
      const afterDays = a.get(activityId) ?? 0;
      return { activityId, beforeDays, afterDays, beforeShare: beforeDays / before.length, afterShare: afterDays / after.length };
    })
    .filter((row) => Math.max(row.beforeDays, row.afterDays) >= MIN_ACTIVITY_DAYS && Math.abs(row.afterShare - row.beforeShare) >= MIN_ACTIVITY_SHIFT)
    .sort((x, y) => Math.abs(y.afterShare - y.beforeShare) - Math.abs(x.afterShare - x.beforeShare) || x.activityId - y.activityId)
    .slice(0, ACTIVITY_ROWS);
}

/** Today's steps and exercise are left out, they hold only what was synced so far. */
export function healthShifts(rows: readonly HealthDay[], before: DayWindow, after: DayWindow, today: DateString): HealthShift[] {
  const side = (window: DayWindow, metric: HealthMetric) =>
    rows.filter((row) => row.date >= window.from && row.date <= window.to).flatMap((row) => {
      const value = settledValue(row, metric, today);
      return value === null ? [] : [value];
    });
  return HEALTH_METRICS.flatMap((metric) => {
    const b = side(before, metric);
    const a = side(after, metric);
    if (b.length < MIN_HEALTH_DAYS || a.length < MIN_HEALTH_DAYS) return [];
    return [{ metric, before: mean(b)!, after: mean(a)! }];
  });
}
