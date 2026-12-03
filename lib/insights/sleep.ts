import type { HealthDay } from '@/db/schema';
import { addDaysToDateString, weekdayOf, type DateString } from '@/lib/dates';

import type { InsightDay } from './days';
import { MIN_BAND_DAYS, type HealthBand } from './health';
import { inWindow, type DayWindow } from './range';
import { mean, median } from './stats';

/**
 * Sleep in more detail than its length, and the resting pulse against its own recent norm. Pure, on
 * whatever rows and days it is given. Like every insight it describes the diary and says nothing
 * about cause and effect.
 *
 * "Usual" is the middle half of a person's own nights: the nights between the lower and the upper
 * quarter of the last year up to the end of the range. Fixed bands ("under 1 h deep sleep") would
 * read as advice, and what is a lot of deep sleep differs a lot between people and devices.
 */

/** Nights of history the usual band of a sleep value is taken from. */
export const SLEEP_USUAL_DAYS = 365;
/** Below this many nights with a value there is no usual band, and nothing is counted against it. */
export const SLEEP_USUAL_MIN_NIGHTS = 14;
/** Days before a day whose resting pulse makes its norm. */
export const HR_BASELINE_DAYS = 28;
/** The norm needs this many of those days with a value. */
export const HR_BASELINE_MIN_DAYS = 10;
/** A resting pulse this many bpm over the norm counts as raised. */
export const HR_RAISED_BPM = 3;
/** How many of the latest raised days the card names. */
export const HR_RAISED_LATEST = 3;

export const SLEEP_DETAILS = ['bedtime', 'wake', 'deep', 'rem', 'awake'] as const;
export type SleepDetail = (typeof SLEEP_DETAILS)[number];

export function detailValue(row: HealthDay | undefined, detail: SleepDetail): number | null {
  if (!row) return null;
  switch (detail) {
    case 'bedtime':
      return row.sleep_start;
    case 'wake':
      return row.sleep_end;
    case 'deep':
      return row.deep_minutes;
    case 'rem':
      return row.rem_minutes;
    case 'awake':
      return row.awake_minutes;
  }
}

/** Value at share `p` (0..1) of the sorted values, linear between neighbours. */
export function quantile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * p;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower]! + (sorted[upper]! - sorted[lower]!) * (position - lower);
}

/** Both ends included; values are rounded to whole minutes so the labels and the sorting agree. */
export interface UsualBand {
  low: number;
  high: number;
}

/** The middle half of the nights in the year up to `end`; null below `SLEEP_USUAL_MIN_NIGHTS`. */
export function usualBand(rows: readonly HealthDay[], detail: SleepDetail, end: DateString): UsualBand | null {
  const from = addDaysToDateString(end, 1 - SLEEP_USUAL_DAYS);
  const values: number[] = [];
  for (const row of rows) {
    if (row.date < from || row.date > end) continue;
    const value = detailValue(row, detail);
    if (value !== null) values.push(value);
  }
  if (values.length < SLEEP_USUAL_MIN_NIGHTS) return null;
  return { low: Math.round(quantile(values, 0.25)!), high: Math.round(quantile(values, 0.75)!) };
}

export type BandSide = 'below' | 'usual' | 'above';

export function bandSide(value: number, band: UsualBand): BandSide {
  return value < band.low ? 'below' : value > band.high ? 'above' : 'usual';
}

export interface StageMeans {
  /** Nights with stages. */
  nights: number;
  light: number;
  deep: number;
  rem: number;
  awake: number;
}

function stageMeans(rows: readonly HealthDay[], window: DayWindow | null): StageMeans | null {
  if (!window) return null;
  const light: number[] = [];
  const deep: number[] = [];
  const rem: number[] = [];
  const awake: number[] = [];
  for (const row of rows) {
    if (!inWindow(row.date as DateString, window) || row.deep_minutes === null) continue;
    light.push(row.light_minutes ?? 0);
    deep.push(row.deep_minutes);
    rem.push(row.rem_minutes ?? 0);
    awake.push(row.awake_minutes ?? 0);
  }
  if (deep.length === 0) return null;
  return { nights: deep.length, light: mean(light)!, deep: mean(deep)!, rem: mean(rem)!, awake: mean(awake)! };
}

export interface SleepStages {
  current: StageMeans;
  previous: StageMeans | null;
}

export interface TimingMeans {
  nights: number;
  /** Minutes from midnight, negative before it. */
  bedtime: number;
  wake: number;
}

export interface SleepTiming {
  all: TimingMeans;
  /** Nights before a workday (ending Monday to Friday) and before a day off (ending Saturday or Sunday). */
  workdays: TimingMeans | null;
  weekend: TimingMeans | null;
  /** Median distance of a bedtime from the median bedtime of the range, in minutes. */
  spread: number;
  previous: TimingMeans | null;
}

function timingMeans(rows: readonly HealthDay[], keep: (row: HealthDay) => boolean): TimingMeans | null {
  const bedtimes: number[] = [];
  const wakes: number[] = [];
  for (const row of rows) {
    if (row.sleep_start === null || row.sleep_end === null || !keep(row)) continue;
    bedtimes.push(row.sleep_start);
    wakes.push(row.sleep_end);
  }
  if (bedtimes.length === 0) return null;
  return { nights: bedtimes.length, bedtime: mean(bedtimes)!, wake: mean(wakes)! };
}

const isWeekend = (date: string) => {
  const weekday = weekdayOf(date as DateString);
  return weekday === 0 || weekday === 6;
};

/** One section of the mood bands: the usual band it sorts by, and the mood below, inside and above it. */
export interface SleepMoodSection {
  detail: SleepDetail;
  band: UsualBand;
  bands: HealthBand[];
}

export interface RaisedPulseDay {
  date: DateString;
  value: number;
  /** The norm it was measured against, rounded. */
  norm: number;
}

export interface RaisedPulse {
  /** Days in the range with a norm to measure against. */
  days: number;
  raised: number;
  /** Same counts for the range before, null without one. */
  previous: { days: number; raised: number } | null;
  /** Newest first, at most `HR_RAISED_LATEST`. */
  latest: RaisedPulseDay[];
  /** Mood on raised days and on the others, and on the day after each. */
  mood: { raised: HealthBand; other: HealthBand; afterRaised: HealthBand; afterOther: HealthBand };
  /** Of the raised days with a night on record, how many followed a night shorter than usual; the same for the other days. */
  shortNight: { raised: number; raisedNights: number; other: number; otherNights: number } | null;
}

export interface SleepInsights {
  stages: SleepStages | null;
  timing: SleepTiming | null;
  /** Bedtime, deep sleep, REM and awake time against mood; only details with a usual band and some day in the range. */
  mood: SleepMoodSection[];
  pulse: RaisedPulse | null;
}

export interface SleepInput {
  health: readonly HealthDay[];
  /** Every diary day, oldest first. */
  allDays: readonly InsightDay[];
  window: DayWindow;
  previous: DayWindow | null;
}

function band(key: string, values: number[]): HealthBand {
  return { key, mean: values.length >= MIN_BAND_DAYS ? mean(values) : null, days: values.length };
}

function stages(rows: readonly HealthDay[], window: DayWindow, previous: DayWindow | null): SleepStages | null {
  const current = stageMeans(rows, window);
  if (!current) return null;
  return { current, previous: stageMeans(rows, previous) };
}

function timing(rows: readonly HealthDay[], window: DayWindow, previous: DayWindow | null): SleepTiming | null {
  const inRange = (row: HealthDay) => inWindow(row.date as DateString, window);
  const all = timingMeans(rows, inRange);
  if (!all) return null;
  const bedtimes = rows.filter((row) => inRange(row) && row.sleep_start !== null).map((row) => row.sleep_start!);
  const middle = median(bedtimes)!;
  return {
    all,
    workdays: timingMeans(rows, (row) => inRange(row) && !isWeekend(row.date)),
    weekend: timingMeans(rows, (row) => inRange(row) && isWeekend(row.date)),
    spread: median(bedtimes.map((value) => Math.abs(value - middle)))!,
    previous: previous ? timingMeans(rows, (row) => inWindow(row.date as DateString, previous)) : null,
  };
}

/**
 * Mood of the diary days by where last night's value lay against the usual band. The band comes
 * from the nights up to the end of the range, so it is the same one the other cards count against.
 */
function moodSections(rows: readonly HealthDay[], days: readonly InsightDay[], window: DayWindow): SleepMoodSection[] {
  const byDate = new Map(rows.map((row) => [row.date, row]));
  const sections: SleepMoodSection[] = [];
  for (const detail of ['bedtime', 'deep', 'rem', 'awake'] as const) {
    const usual = usualBand(rows, detail, window.to);
    if (!usual) continue;
    const sides: Record<BandSide, number[]> = { below: [], usual: [], above: [] };
    for (const day of days) {
      const value = detailValue(byDate.get(day.date), detail);
      if (value !== null) sides[bandSide(value, usual)].push(day.mean);
    }
    if (sides.below.length + sides.usual.length + sides.above.length === 0) continue;
    sections.push({ detail, band: usual, bands: (['below', 'usual', 'above'] as const).map((side) => band(side, sides[side])) });
  }
  return sections;
}

/**
 * Each day's resting pulse against the median of the `HR_BASELINE_DAYS` days before it, so a slow
 * change in fitness moves the norm along and only a jump stands out. Raised days often come with
 * illness, stress, alcohol or a short night; the card says so without claiming which.
 */
export function pulseNorms(rows: readonly HealthDay[]): Map<string, { value: number; norm: number }> {
  const withPulse = rows.filter((row) => row.resting_hr !== null);
  const norms = new Map<string, { value: number; norm: number }>();
  let from = 0;
  for (let i = 0; i < withPulse.length; i++) {
    const row = withPulse[i]!;
    const earliest = addDaysToDateString(row.date as DateString, -HR_BASELINE_DAYS);
    while (withPulse[from]!.date < earliest) from++;
    const before = withPulse.slice(from, i).map((r) => r.resting_hr!);
    if (before.length < HR_BASELINE_MIN_DAYS) continue;
    norms.set(row.date, { value: row.resting_hr!, norm: median(before)! });
  }
  return norms;
}

function raisedPulse(rows: readonly HealthDay[], allDays: readonly InsightDay[], window: DayWindow, previous: DayWindow | null): RaisedPulse | null {
  const norms = pulseNorms(rows);
  const isRaised = (entry: { value: number; norm: number }) => entry.value - entry.norm >= HR_RAISED_BPM;
  const count = (range: DayWindow) => {
    let days = 0;
    let raised = 0;
    for (const [date, entry] of norms) {
      if (!inWindow(date as DateString, range)) continue;
      days += 1;
      if (isRaised(entry)) raised += 1;
    }
    return { days, raised };
  };
  const current = count(window);
  if (current.days === 0) return null;
  const previousCounts = previous ? count(previous) : null;

  const latest: RaisedPulseDay[] = [];
  for (const [date, entry] of [...norms].reverse()) {
    if (latest.length >= HR_RAISED_LATEST) break;
    if (inWindow(date as DateString, window) && isRaised(entry)) latest.push({ date: date as DateString, value: entry.value, norm: Math.round(entry.norm) });
  }

  const moods = new Map(allDays.map((day) => [day.date as string, day.mean]));
  const sides = { raised: [] as number[], other: [] as number[], afterRaised: [] as number[], afterOther: [] as number[] };
  const byDate = new Map(rows.map((row) => [row.date, row]));
  const sleepBand = usualSleepBand(rows, window.to);
  const shortNight = { raised: 0, raisedNights: 0, other: 0, otherNights: 0 };
  for (const [date, entry] of norms) {
    if (!inWindow(date as DateString, window)) continue;
    const raised = isRaised(entry);
    const mood = moods.get(date);
    if (mood !== undefined) (raised ? sides.raised : sides.other).push(mood);
    const next = moods.get(addDaysToDateString(date as DateString, 1));
    if (next !== undefined) (raised ? sides.afterRaised : sides.afterOther).push(next);
    // The pulse is measured over the day, the night that ended on it came first.
    const sleep = byDate.get(date)?.sleep_minutes ?? null;
    if (sleepBand && sleep !== null) {
      const short = sleep < sleepBand.low;
      if (raised) {
        shortNight.raisedNights += 1;
        if (short) shortNight.raised += 1;
      } else {
        shortNight.otherNights += 1;
        if (short) shortNight.other += 1;
      }
    }
  }
  return {
    days: current.days,
    raised: current.raised,
    previous: previousCounts && previousCounts.days > 0 ? previousCounts : null,
    latest,
    mood: {
      raised: band('raised', sides.raised),
      other: band('other', sides.other),
      afterRaised: band('afterRaised', sides.afterRaised),
      afterOther: band('afterOther', sides.afterOther),
    },
    shortNight: shortNight.raisedNights > 0 ? shortNight : null,
  };
}

/** The usual band of the sleep length, for "after a short night". */
function usualSleepBand(rows: readonly HealthDay[], end: DateString): UsualBand | null {
  const from = addDaysToDateString(end, 1 - SLEEP_USUAL_DAYS);
  const values = rows.filter((row) => row.date >= from && row.date <= end && row.sleep_minutes !== null).map((row) => row.sleep_minutes!);
  if (values.length < SLEEP_USUAL_MIN_NIGHTS) return null;
  return { low: Math.round(quantile(values, 0.25)!), high: Math.round(quantile(values, 0.75)!) };
}

export function sleepInsights({ health, allDays, window, previous }: SleepInput): SleepInsights {
  const rows = [...health].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const days = allDays.filter((day) => inWindow(day.date, window));
  return {
    stages: stages(rows, window, previous),
    timing: timing(rows, window, previous),
    mood: moodSections(rows, days, window),
    pulse: raisedPulse(rows, allDays, window, previous),
  };
}
