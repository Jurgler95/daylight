import type { HealthDay, MoodLevel } from '@/db/schema';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { compareExperiment, type ExperimentFacts } from '@/lib/experiments/compare';
import type { NoiseVerdict } from '@/lib/insights/noise';
import { experimentState } from '@/lib/experiments/rules';
import { buildDays, type EntryFacts, type InsightDay } from '@/lib/insights/days';
import { MIN_SIDE_DAYS } from '@/lib/insights/effects';
import { settledValue } from '@/lib/insights/healthStats';
import type { LinkFinding, Links } from '@/lib/insights/links';
import { yearPixels, type PixelMonth } from '@/lib/insights/pixels';
import { durationDays, durationTotal, type ScaleFacts } from '@/lib/insights/scales';
import { mean, median } from '@/lib/insights/stats';
import { goodStreaks } from '@/lib/insights/swings';
import { usualCounts, usualRanges, type UsualRange } from '@/lib/insights/usual';
import { GOOD_LEVEL, MIN_WORD_DAYS, words } from '@/lib/insights/words';
import { roundLevel } from '@/lib/mood/dayMood';
import { activityShifts } from '@/lib/turning/compare';

import { yearRecords, type RecordDay } from './records';
import { monthHighlights, scoreDays, yearHighlights, type DayExtras, type Highlight, type ScoredDay } from './highlights';
import { isSoFar, MIN_MONTH_DAYS, MIN_YEAR_DAYS, monthPeriod, periodEnd, yearPeriod, type SummaryPeriod } from './period';

/**
 * One model for the summary of a month and of a year, built when its screen opens and never
 * stored (E2). Pure. Like the insights it counts in days. Hidden days (E6) never appear as a day
 * of their own (timeline, chapter, photo grid) and their notes give no words; counts, means, the
 * colour band and the pixels still include them, since those show no single day. Every section
 * without enough data is null or empty, and `sections` lists the ones that are there, in order.
 * It holds note text and photo names for the screens; whether a share card may show them is
 * decided on the card (E4).
 */

/** Characters of the note shown in the timeline. */
export const NOTE_EXCERPT_LENGTH = 160;
/** Mean differences between two months below this read as "similar", from `CLEAR_DIFFERENCE` as clearly higher or lower. */
export const SIMILAR_DIFFERENCE = 0.15;
export const CLEAR_DIFFERENCE = 0.5;
/** An activity among the most common needs this many days; at most `TOP_ACTIVITIES` are named. */
export const MIN_TOP_ACTIVITY_DAYS = 3;
export const TOP_ACTIVITIES = 3;
/** The photo grid of a month needs this many photos and shows at most `MAX_GRID_PHOTOS`. */
export const MIN_GRID_PHOTOS = 4;
export const MAX_GRID_PHOTOS = 12;
/** A word of the year needs this many days, a word of the month `MIN_WORD_DAYS`; a month names up to `MONTH_WORDS`, a year `YEAR_WORDS`. */
export const MIN_YEAR_WORD_DAYS = 5;
export const MONTH_WORDS = 3;
export const YEAR_WORDS = 5;
/** A good phase shorter than this is not named. */
export const MIN_PHASE_DAYS = 3;
/** Health in the year needs this many days with a value, a month this many to be named. */
export const MIN_YEAR_HEALTH_DAYS = 30;
export const MIN_MONTH_HEALTH_DAYS = 7;
/** Findings shown under "Was gute Tage ausmacht". */
export const SUMMARY_LINKS = 3;

/** What the summary reads from one entry; `EntryDetails` fits as it is. */
export interface SummaryEntry extends EntryFacts {
  id: number;
  photos?: readonly string[];
}

export interface SummarySource {
  /** Every entry of the diary, oldest first (as `listEntryDetails` returns them). */
  entries: readonly SummaryEntry[];
  /** `buildDays(entries)` when it is already at hand (`readInsightDays`); built here otherwise. */
  allDays?: readonly InsightDay[];
  /** `usualRanges(allDays)` when it is already at hand (`readUsualRanges`); worked out once per build otherwise. */
  ranges?: readonly UsualRange[];
  turningPoints: readonly { id: number; date: string; title: string }[];
  experiments: readonly ExperimentFacts[];
  /** Health Connect rows, null while it is off. */
  health: readonly HealthDay[] | null;
  /** Active scales, for the experiment verdicts. */
  scales: readonly ScaleFacts[];
  /** Activities whose group describes the mood: never among the most common activities or the one of good days. */
  moodActivityIds: ReadonlySet<number>;
  /** Activities still as a group template made them: their first day says when the template was taken over, so it is no first time. */
  templateActivityIds?: ReadonlySet<number>;
  /** Days taken out of all summaries (E6). */
  hiddenDays: ReadonlySet<string>;
  /** "Serie und Erfolge": off names the longest good phase without the streak word. */
  streaksEnabled: boolean;
  today: DateString;
}

export interface SummaryPhoto {
  date: DateString;
  entryId: number;
  /** File name in the photo folder (`photoUri` in `lib/photos/fileStore`). */
  file: string;
}

/** A day in the timeline or a chapter. */
export interface SummaryDay {
  date: DateString;
  mean: number;
  level: MoodLevel;
  /** Ids of the day's entries in the order of their time; the first opens the day. */
  entryIds: number[];
  /** All activities of the day, in the order the entries name them. */
  activityIds: number[];
  /** The start of title and note of the day, whitespace folded; null without any. */
  note: string | null;
  /** The note goes on beyond `note`. */
  noteCut: boolean;
  /** The first photo of the day. */
  photo: SummaryPhoto | null;
  photoCount: number;
  position: Highlight['position'];
  /**
   * After a day below the usual range: back in it within 14 days. Only yes or no, so a later day
   * hidden from the summaries (E6) never shows up by its date.
   */
  recovered: boolean;
  turningPoint: { id: number; title: string } | null;
  experimentsStarted: { id: number; title: string }[];
  experimentsEnded: { id: number; title: string }[];
}

export interface SummaryStats {
  /** Days with an entry in the period (up to today for a year "bisher"). */
  days: number;
  entries: number;
  photos: number;
  /** Mean of the day means. */
  mean: number | null;
}

export type Comparison = 'similar' | 'slightlyHigher' | 'slightlyLower' | 'higher' | 'lower';

/** Days above and below the usual range in a month or a year. */
export interface UsualDays {
  above: number;
  below: number;
  /** Days with an entry in the period, for the share of a side when two periods differ in length. */
  days: number;
}

/**
 * The period next to the one before (month or year), only with enough days on both sides
 * (`MIN_MONTH_DAYS`, `MIN_YEAR_DAYS`). A mean alone can hide very different periods, so the days
 * above and below the usual range of the period before come along wherever there is a usual range.
 */
export interface PeriodComparison {
  unit: 'month' | 'year';
  /** First day of the month or year before. */
  previous: DateString;
  mean: number;
  previousMean: number;
  comparison: Comparison;
  /** Null without a usual range (too few days in the diary). */
  previousUsual: UsualDays | null;
}

/** An activity among the most common of the period, counted in days. */
export interface SummaryActivity {
  activityId: number;
  days: number;
}

/** An activity clearly more common on good days ("Gut" and better) than on the others. */
export interface GoodDayActivity {
  activityId: number;
  goodShare: number;
  otherShare: number;
}

export interface SummaryExperiment {
  id: number;
  title: string;
  start: DateString;
  end: DateString;
  /** Only in a year, once it is over; null while it runs or without a verdict. */
  verdict: NoiseVerdict | null;
}

/**
 * The minutes of a duration scale (sport, reading) over the period. A total alone can hide very
 * different periods (AGENTS.md), so the typical day and the longest day come along.
 */
export interface SummaryDuration {
  scaleId: number;
  /** Minutes over the days shown; a hidden day (E6) adds nothing. */
  total: number;
  /** Days shown with more than zero minutes. */
  days: number;
  /** Median minutes of those days. */
  median: number;
  /** The day with the most minutes (the earliest on a tie); null unless it lies above the median. */
  longest: { date: DateString; minutes: number } | null;
  /** The period before as a whole; null for a year "bisher", with too few days on a side (as for the mood) or without minutes there. */
  previous: { from: DateString; total: number; days: number } | null;
}

export interface SummaryWord {
  word: string;
  days: number;
}

/**
 * "overview": the period at a glance (title, colours, mean, days above and below the usual range,
 * the period before, days, entries, photos). "shaped": "Was deinen Monat geprägt hat", the most
 * common activities, the one of good days and the most common words.
 */
export type MonthSection = 'overview' | 'shaped' | 'durations' | 'timeline' | 'photos' | 'milestones';
/** "Was gute Tage ausmacht" is no section here: its rows join later from `useLinks` (`summaryRows`). */
export type YearSection = 'overview' | 'shaped' | 'durations' | 'records' | 'chapters' | 'phases' | 'milestones' | 'health' | 'closing';

/**
 * What month and year share: the overview and what shaped the period. The story cards take these
 * fields as they are; names of activities and the words are private there (E4, E14).
 */
interface SummaryBase {
  period: SummaryPeriod;
  stats: SummaryStats;
  /** Days above and below the usual range in the period, hidden days included; null without a usual range. */
  usual: UsualDays | null;
  /** Null without enough days in the period before. */
  comparison: PeriodComparison | null;
  /** Up to `TOP_ACTIVITIES`, most days first; never an activity that describes the mood, never from a hidden day. */
  topActivities: SummaryActivity[];
  goodDayActivity: GoodDayActivity | null;
  /** The most common words of the notes, most days first: up to `MONTH_WORDS` in a month, `YEAR_WORDS` in a year. */
  words: SummaryWord[];
  /** Duration scales with minutes in the period, in catalogue order. */
  durations: SummaryDuration[];
  turningPoints: { id: number; date: DateString; title: string }[];
  experiments: SummaryExperiment[];
  /** The strongest days by date: of the month, or of each month and of the year. */
  timeline: SummaryDay[];
  /**
   * The days the overview card can show, best first (`bestDays`): highest mood, then mean, a photo
   * before none, more photos, the earlier day. Up to `CARD_DAY_CHOICES`, never a hidden day.
   */
  cardDays: SummaryDay[];
}

export interface MonthSummary extends SummaryBase {
  kind: 'month';
  soFar: false;
  /** One per day of the month, null for a day without entry. */
  band: { date: DateString; level: MoodLevel | null }[];
  /** Empty below `MIN_GRID_PHOTOS`. */
  photos: SummaryPhoto[];
  sections: MonthSection[];
}

export interface YearChapter {
  /** "YYYY-MM-01". */
  month: DateString;
  days: number;
  mean: number;
  level: MoodLevel;
  /** Days above and below the usual range; null without a usual range. */
  usual: UsualDays | null;
}

export type HealthMetricKey = 'sleep' | 'steps';

export interface YearHealth {
  metric: HealthMetricKey;
  /** Minutes of sleep or steps per day. */
  mean: number;
  days: number;
  /** Months with the highest and lowest mean, null with fewer than two months to compare. */
  most: { month: DateString; mean: number } | null;
  least: { month: DateString; mean: number } | null;
}

export interface YearSummary extends SummaryBase {
  kind: 'year';
  /** Before 1 January: "Dein 2026 bisher". */
  soFar: boolean;
  pixels: PixelMonth[];
  /** Months with an entry, oldest first. */
  chapters: YearChapter[];
  records: RecordDay[];
  /** `streakWord` false: "längste gute Phase" without the word streak. */
  bestPhase: { start: DateString; end: DateString; days: number; streakWord: boolean } | null;
  bestMonth: { month: DateString; mean: number } | null;
  /** The months with the most days above and below the usual range; null below one such day or without a range. */
  mostAbove: { month: DateString; days: number } | null;
  mostBelow: { month: DateString; days: number } | null;
  /** Null while Health Connect is off or without enough values. */
  health: YearHealth[] | null;
  sections: YearSection[];
}

export type Summary = MonthSummary | YearSummary;

interface PeriodData {
  end: DateString;
  /** Entries of the period, oldest first. */
  entries: SummaryEntry[];
  entriesByDate: Map<string, SummaryEntry[]>;
  /** Days of the period with an entry, oldest first, hidden ones included. */
  days: InsightDay[];
  /** The same without hidden days. */
  shown: InsightDay[];
  dayByDate: Map<string, InsightDay>;
  extras: DayExtras;
  turningByDate: Map<string, { id: number; title: string }>;
  experiments: ExperimentFacts[];
}

function noteOf(entry: EntryFacts): string {
  return [entry.note_title, entry.note].map((part) => part?.trim() ?? '').filter((part) => part !== '').join(' ');
}

function periodData(source: SummarySource, allDays: readonly InsightDay[], period: SummaryPeriod): PeriodData {
  const end = periodEnd(period, source.today);
  const inside = (date: string) => date >= period.from && date <= end;
  const entries = source.entries.filter((entry) => inside(entry.date));
  const entriesByDate = new Map<string, SummaryEntry[]>();
  const noteLength = new Map<string, number>();
  const photoDays = new Set<string>();
  for (const entry of entries) {
    const list = entriesByDate.get(entry.date);
    if (list) list.push(entry);
    else entriesByDate.set(entry.date, [entry]);
    const note = noteOf(entry);
    if (note) noteLength.set(entry.date, (noteLength.get(entry.date) ?? 0) + note.length);
    if (entry.photos?.length) photoDays.add(entry.date);
  }
  for (const list of entriesByDate.values()) list.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
  const days = allDays.filter((day) => inside(day.date));
  const turningByDate = new Map<string, { id: number; title: string }>();
  // A turning point on a hidden day would show the day by date and title, so it stays out (E6).
  for (const point of source.turningPoints) {
    if (inside(point.date) && !source.hiddenDays.has(point.date)) turningByDate.set(point.date, { id: point.id, title: point.title });
  }
  const experiments = source.experiments
    .filter((experiment) => experiment.start_date <= end && experiment.end_date >= period.from)
    .sort((a, b) => (a.start_date < b.start_date ? -1 : a.start_date > b.start_date ? 1 : a.id - b.id));
  const experimentDays = new Set<string>();
  for (const experiment of experiments) for (const date of [experiment.start_date, experiment.end_date]) if (inside(date)) experimentDays.add(date);
  return {
    end,
    entries,
    entriesByDate,
    days,
    shown: days.filter((day) => !source.hiddenDays.has(day.date)),
    dayByDate: new Map(days.map((day) => [day.date, day])),
    extras: { noteLength, photoDays, turningDays: new Set(turningByDate.keys()), experimentDays, hidden: source.hiddenDays },
    turningByDate,
    experiments,
  };
}

function summaryDay(data: PeriodData, highlight: Highlight): SummaryDay {
  const day = data.dayByDate.get(highlight.date)!;
  const own = data.entriesByDate.get(highlight.date) ?? [];
  const activityIds = [...new Set(own.flatMap((entry) => entry.activity_ids))];
  const text = own.map(noteOf).filter((note) => note !== '').join(' ').replace(/\s+/g, ' ');
  const cut = text.length > NOTE_EXCERPT_LENGTH;
  let note = text || null;
  if (note && cut) {
    const slice = note.slice(0, NOTE_EXCERPT_LENGTH);
    const space = slice.lastIndexOf(' ');
    note = (space > NOTE_EXCERPT_LENGTH / 2 ? slice.slice(0, space) : slice).trimEnd();
  }
  const withPhoto = own.find((entry) => entry.photos?.length);
  const named = (list: ExperimentFacts[]) => list.map((experiment) => ({ id: experiment.id, title: experiment.title }));
  return {
    date: highlight.date,
    mean: day.mean,
    level: day.level,
    entryIds: own.map((entry) => entry.id),
    activityIds,
    note,
    noteCut: cut,
    photo: withPhoto ? { date: highlight.date, entryId: withPhoto.id, file: withPhoto.photos![0]! } : null,
    photoCount: own.reduce((sum, entry) => sum + (entry.photos?.length ?? 0), 0),
    position: highlight.position,
    recovered: highlight.recoveredOn !== null,
    turningPoint: data.turningByDate.get(highlight.date) ?? null,
    experimentsStarted: named(data.experiments.filter((experiment) => experiment.start_date === highlight.date)),
    experimentsEnded: named(data.experiments.filter((experiment) => experiment.end_date === highlight.date)),
  };
}

/** Days offered for the overview card. */
export const CARD_DAY_CHOICES = 12;

/** The best days of the period for the overview card, see `SummaryBase.cardDays`. */
function bestDays(data: PeriodData, scored: readonly ScoredDay[]): SummaryDay[] {
  const photos = (date: string) => (data.entriesByDate.get(date) ?? []).reduce((sum, entry) => sum + (entry.photos?.length ?? 0), 0);
  return [...scored]
    .map((day) => ({ day, info: data.dayByDate.get(day.date)!, photos: photos(day.date) }))
    .sort(
      (a, b) =>
        b.info.level - a.info.level ||
        b.info.mean - a.info.mean ||
        Number(b.photos > 0) - Number(a.photos > 0) ||
        b.photos - a.photos ||
        (a.day.date < b.day.date ? -1 : a.day.date > b.day.date ? 1 : 0),
    )
    .slice(0, CARD_DAY_CHOICES)
    .map(({ day }) => summaryDay(data, { ...day, chapter: null }));
}

function stats(data: PeriodData): SummaryStats {
  return {
    days: data.days.length,
    entries: data.entries.length,
    photos: data.entries.reduce((sum, entry) => sum + (entry.photos?.length ?? 0), 0),
    mean: mean(data.days.map((day) => day.mean)),
  };
}

function compare(current: number, previous: number): Comparison {
  const difference = current - previous;
  if (Math.abs(difference) < SIMILAR_DIFFERENCE) return 'similar';
  if (Math.abs(difference) < CLEAR_DIFFERENCE) return difference > 0 ? 'slightlyHigher' : 'slightlyLower';
  return difference > 0 ? 'higher' : 'lower';
}

/** Days per folded word over the notes of `days`, strongest first, with the spelling used most. */
function wordCounts(data: PeriodData, days: readonly InsightDay[], minDays: number): SummaryWord[] {
  const counts = new Map<string, number>();
  const spellings = new Map<string, Map<string, number>>();
  for (const day of days) {
    const text = (data.entriesByDate.get(day.date) ?? []).map(noteOf).join('\n');
    if (!text) continue;
    for (const [key, raw] of words(text)) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
      const forms = spellings.get(key) ?? new Map<string, number>();
      forms.set(raw, (forms.get(raw) ?? 0) + 1);
      spellings.set(key, forms);
    }
  }
  const spelling = (key: string) => [...spellings.get(key)!].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]![0];
  return [...counts]
    .filter(([, n]) => n >= minDays)
    .map(([key, n]) => ({ word: spelling(key), days: n }))
    .sort((a, b) => b.days - a.days || (a.word < b.word ? -1 : 1));
}

/** Days above and below the usual range in `[from, to]`, hidden days included; null without a range. */
function usualDays(allDays: readonly InsightDay[], ranges: readonly UsualRange[], from: DateString, to: DateString): UsualDays | null {
  const counts = usualCounts(allDays, ranges, { from, to });
  return counts ? { above: counts.above, below: counts.below, days: counts.days } : null;
}

/** The chapter with the most days on one side, the earlier month on a tie; null below one day. */
function mostDays(chapters: readonly YearChapter[], side: keyof UsualDays): { month: DateString; days: number } | null {
  let best: { month: DateString; days: number } | null = null;
  for (const chapter of chapters) {
    const days = chapter.usual?.[side] ?? 0;
    if (days >= 1 && (!best || days > best.days)) best = { month: chapter.month, days };
  }
  return best;
}

function milestones(data: PeriodData, source: SummarySource, allDays: readonly InsightDay[], ranges: readonly UsualRange[], verdicts: boolean) {
  const turningPoints = [...data.turningByDate].map(([date, point]) => ({ id: point.id, date: date as DateString, title: point.title })).sort((a, b) => (a.date < b.date ? -1 : 1));
  const experiments = data.experiments.map((experiment): SummaryExperiment => {
    let verdict: NoiseVerdict | null = null;
    if (verdicts && experimentState(experiment, source.today) === 'over') {
      verdict =
        compareExperiment({ experiment, experiments: source.experiments, days: allDays, health: source.health ?? [], scales: source.scales, today: source.today, ranges })
          .mood?.verdict ?? null;
    }
    return { id: experiment.id, title: experiment.title, start: experiment.start_date as DateString, end: experiment.end_date as DateString, verdict };
  });
  return { turningPoints, experiments };
}

/**
 * The most common activities, from the days shown (a hidden day names nothing of its own, E6),
 * without the ones that describe the mood. A tie goes to the lower id, so the order never wobbles.
 */
function topActivities(data: PeriodData, moodActivityIds: ReadonlySet<number>): SummaryActivity[] {
  const counts = new Map<number, number>();
  for (const day of data.shown) for (const id of day.activities) if (!moodActivityIds.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts]
    .filter(([, n]) => n >= MIN_TOP_ACTIVITY_DAYS)
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, TOP_ACTIVITIES)
    .map(([activityId, days]) => ({ activityId, days }));
}

/** The activity clearly more common on good days, over all days of the period like the means; null below `MIN_SIDE_DAYS` on a side. */
function goodDayActivity(data: PeriodData, moodActivityIds: ReadonlySet<number>): GoodDayActivity | null {
  const good = data.days.filter((day) => day.level >= GOOD_LEVEL);
  const other = data.days.filter((day) => day.level < GOOD_LEVEL);
  if (good.length < MIN_SIDE_DAYS || other.length < MIN_SIDE_DAYS) return null;
  const strip = (list: InsightDay[]) => list.map((day) => ({ ...day, activities: new Set([...day.activities].filter((id) => !moodActivityIds.has(id))) }));
  const shift = activityShifts(strip(other), strip(good)).find((row) => row.afterShare > row.beforeShare);
  return shift ? { activityId: shift.activityId, goodShare: shift.afterShare, otherShare: shift.beforeShare } : null;
}

/**
 * Every active duration scale with minutes in the period: the total, the typical day and the
 * longest one, and the total of the period before. Only from the days shown: the section names a
 * day by its date and its minutes, so a hidden day (E6) adds nothing, not even to the total. The
 * period before needs `minDays` days with an entry on both sides, like the mood (a diary begun on
 * 30 October is no October to compare with), and a year "bisher" gets none, since its total would
 * meet a whole year.
 */
function durations(source: SummarySource, data: PeriodData, allDays: readonly InsightDay[], previous: SummaryPeriod, soFar: boolean, minDays: number): SummaryDuration[] {
  const previousDays = allDays.filter((day) => day.date >= previous.from && day.date <= previous.to);
  const comparable = !soFar && data.days.length >= minDays && previousDays.length >= minDays;
  const previousShown = comparable ? previousDays.filter((day) => !source.hiddenDays.has(day.date)) : [];
  return source.scales.flatMap((scale) => {
    if (scale.kind !== 'duration') return [];
    const values = durationDays(data.shown, scale);
    if (values.length === 0) return [];
    const { minutes, days } = durationTotal(values);
    const middle = median(values.map((value) => value.minutes))!;
    // The earliest of the longest days; only named when it stands out from the typical day.
    const longest = values.reduce((best, value) => (value.minutes > best.minutes ? value : best));
    const before = durationTotal(durationDays(previousShown, scale));
    return [
      {
        scaleId: scale.id,
        total: minutes,
        days,
        median: middle,
        longest: longest.minutes > middle ? longest : null,
        previous: before.days ? { from: previous.from, total: before.minutes, days: before.days } : null,
      },
    ];
  });
}

/**
 * The period next to the one before, with `minDays` on both sides. `previous` is the period before
 * as a whole: a year "bisher" meets the full year before.
 */
function comparePeriods(
  data: PeriodData,
  allDays: readonly InsightDay[],
  ranges: readonly UsualRange[],
  previous: SummaryPeriod,
  minDays: number,
): PeriodComparison | null {
  const previousDays = allDays.filter((day) => day.date >= previous.from && day.date <= previous.to);
  const currentMean = mean(data.days.map((day) => day.mean));
  const previousMean = mean(previousDays.map((day) => day.mean));
  if (data.days.length < minDays || previousDays.length < minDays || currentMean === null || previousMean === null) return null;
  return {
    unit: previous.kind,
    previous: previous.from,
    mean: currentMean,
    previousMean,
    comparison: compare(currentMean, previousMean),
    previousUsual: usualDays(allDays, ranges, previous.from, previous.to),
  };
}

/** What month and year share, worked out the same way for both. */
function baseOf(
  source: SummarySource,
  data: PeriodData,
  allDays: readonly InsightDay[],
  ranges: readonly UsualRange[],
  period: SummaryPeriod,
  previous: SummaryPeriod,
): Omit<SummaryBase, 'timeline' | 'cardDays' | 'turningPoints' | 'experiments'> {
  const monthly = period.kind === 'month';
  return {
    period,
    stats: stats(data),
    usual: usualDays(allDays, ranges, period.from, data.end),
    comparison: comparePeriods(data, allDays, ranges, previous, monthly ? MIN_MONTH_DAYS : MIN_YEAR_DAYS),
    topActivities: topActivities(data, source.moodActivityIds),
    goodDayActivity: goodDayActivity(data, source.moodActivityIds),
    words: monthly ? wordCounts(data, data.shown, MIN_WORD_DAYS).slice(0, MONTH_WORDS) : wordCounts(data, data.shown, MIN_YEAR_WORD_DAYS).slice(0, YEAR_WORDS),
    durations: durations(source, data, allDays, previous, isSoFar(period, source.today), monthly ? MIN_MONTH_DAYS : MIN_YEAR_DAYS),
  };
}

function hasShaped(base: Pick<SummaryBase, 'topActivities' | 'goodDayActivity' | 'words'>): boolean {
  return base.topActivities.length > 0 || base.goodDayActivity !== null || base.words.length > 0;
}

function monthSummary(source: SummarySource, allDays: readonly InsightDay[], ranges: readonly UsualRange[], period: SummaryPeriod): MonthSummary {
  const data = periodData(source, allDays, period);
  const band: MonthSummary['band'] = [];
  for (let date = period.from; date <= period.to; date = addDaysToDateString(date, 1)) band.push({ date, level: data.dayByDate.get(date)?.level ?? null });
  const scored = scoreDays(allDays, period.from, data.end, data.extras, ranges);
  const timeline = monthHighlights(scored).map((highlight) => summaryDay(data, highlight));

  const previous = monthPeriod(period.month === 1 ? period.year - 1 : period.year, period.month === 1 ? 12 : period.month! - 1);
  const gridPhotos: SummaryPhoto[] = [];
  for (const entry of data.entries) {
    if (source.hiddenDays.has(entry.date)) continue;
    for (const file of entry.photos ?? []) gridPhotos.push({ date: entry.date as DateString, entryId: entry.id, file });
  }
  const photos = gridPhotos.length >= MIN_GRID_PHOTOS ? gridPhotos.slice(0, MAX_GRID_PHOTOS) : [];
  const { turningPoints, experiments } = milestones(data, source, allDays, ranges, false);

  const summary: Omit<MonthSummary, 'sections'> = {
    kind: 'month',
    soFar: false,
    ...baseOf(source, data, allDays, ranges, period, previous),
    band,
    timeline,
    cardDays: bestDays(data, scored),
    photos,
    turningPoints,
    experiments,
  };
  const sections: MonthSection[] = ['overview'];
  if (hasShaped(summary)) sections.push('shaped');
  if (summary.durations.length) sections.push('durations');
  if (timeline.length) sections.push('timeline');
  if (photos.length) sections.push('photos');
  if (turningPoints.length || experiments.length) sections.push('milestones');
  return { ...summary, sections };
}

function yearHealth(source: SummarySource, period: SummaryPeriod, end: DateString): YearHealth[] | null {
  if (!source.health) return null;
  const rows = source.health.filter((row) => row.date >= period.from && row.date <= end);
  const result: YearHealth[] = [];
  for (const metric of ['sleep', 'steps'] as const) {
    const all: number[] = [];
    const months = new Map<string, number[]>();
    for (const row of rows) {
      const value = settledValue(row, metric, source.today);
      if (value === null) continue;
      all.push(value);
      const key = `${row.date.slice(0, 7)}-01`;
      const list = months.get(key);
      if (list) list.push(value);
      else months.set(key, [value]);
    }
    if (all.length < MIN_YEAR_HEALTH_DAYS) continue;
    const ranked = [...months]
      .filter(([, values]) => values.length >= MIN_MONTH_HEALTH_DAYS)
      .map(([month, values]) => ({ month: month as DateString, mean: mean(values)! }))
      .sort((a, b) => b.mean - a.mean || (a.month < b.month ? -1 : 1));
    const two = ranked.length >= 2 && ranked[0]!.mean !== ranked[ranked.length - 1]!.mean;
    result.push({ metric, mean: mean(all)!, days: all.length, most: two ? ranked[0]! : null, least: two ? ranked[ranked.length - 1]! : null });
  }
  return result.length ? result : null;
}

function yearSummary(source: SummarySource, allDays: readonly InsightDay[], ranges: readonly UsualRange[], period: SummaryPeriod): YearSummary {
  const data = periodData(source, allDays, period);
  const scored = scoreDays(allDays, period.from, data.end, data.extras, ranges);
  const highlights = yearHighlights(scored);
  const timeline = highlights.map((highlight) => summaryDay(data, highlight));

  const byMonth = new Map<string, number[]>();
  for (const day of data.days) {
    const key = day.date.slice(0, 7);
    const list = byMonth.get(key);
    if (list) list.push(day.mean);
    else byMonth.set(key, [day.mean]);
  }
  const chapters: YearChapter[] = [...byMonth]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, means]) => {
      const average = mean(means)!;
      const month = `${key}-01` as DateString;
      const last = monthPeriod(Number(key.slice(0, 4)), Number(key.slice(5, 7))).to;
      return { month, days: means.length, mean: average, level: roundLevel(average), usual: usualDays(allDays, ranges, month, last < data.end ? last : data.end) };
    });

  const longest = goodStreaks(data.days, data.end).longest;
  const bestPhase = longest && longest.days >= MIN_PHASE_DAYS ? { ...longest, streakWord: source.streaksEnabled } : null;
  const fullMonths = chapters.filter((chapter) => chapter.days >= MIN_MONTH_DAYS);
  const best = fullMonths.length >= 2 ? [...fullMonths].sort((a, b) => b.mean - a.mean || (a.month < b.month ? -1 : 1))[0]! : null;
  const { turningPoints, experiments } = milestones(data, source, allDays, ranges, true);
  const mostAbove = mostDays(chapters, 'above');
  const mostBelow = mostDays(chapters, 'below');
  const health = yearHealth(source, period, data.end);

  const summary: Omit<YearSummary, 'sections'> = {
    kind: 'year',
    soFar: isSoFar(period, source.today),
    ...baseOf(source, data, allDays, ranges, period, yearPeriod(period.year - 1)),
    pixels: yearPixels(data.days, period.year),
    chapters,
    records: yearRecords(source, allDays, ranges, data.shown, data.entriesByDate, period.from, data.end, MIN_YEAR_HEALTH_DAYS),
    timeline,
    cardDays: bestDays(data, scored),
    bestPhase,
    bestMonth: best ? { month: best.month, mean: best.mean } : null,
    mostAbove,
    mostBelow,
    turningPoints,
    experiments,
    health,
  };
  const sections: YearSection[] = ['overview'];
  if (hasShaped(summary)) sections.push('shaped');
  if (summary.durations.length) sections.push('durations');
  if (summary.records.length) sections.push('records');
  if (chapters.length) sections.push('chapters');
  if (bestPhase || summary.bestMonth || mostAbove || mostBelow) sections.push('phases');
  if (turningPoints.length || experiments.length) sections.push('milestones');
  // "links" depends on `useLinks` and joins once its result is there, see `summaryLinks`.
  if (health) sections.push('health');
  sections.push('closing');
  return { ...summary, sections };
}

/** The summary of a period. Availability (enough days, the day it opens) is up to `period.ts`. */
export function buildSummary(source: SummarySource, period: SummaryPeriod): Summary {
  const allDays = source.allDays ?? buildDays(source.entries);
  // Over the whole diary, once per build: the timeline, the counts and the experiment verdicts share it (E13).
  const ranges = source.ranges ?? usualRanges(allDays);
  return period.kind === 'month' ? monthSummary(source, allDays, ranges, period) : yearSummary(source, allDays, ranges, period);
}

/**
 * "Was gute Tage ausmacht" for a year: the strongest factors that go with better days, from the
 * result of `useLinks` (never worked out here, E13), in the order and wording of "Einblicke".
 * Empty while that result is not there or holds none.
 */
export function summaryLinks(links: Links | null): LinkFinding[] {
  return links ? links.findings.filter((finding) => finding.direction === 'up').slice(0, SUMMARY_LINKS) : [];
}

/**
 * Whether "Was gute Tage ausmacht" belongs to the summary of `year`. `useLinks` always looks at the
 * last two years up to today, so only the running year and the one before lie in that window; for an
 * older year the findings would speak about later years, and the section stays out.
 */
export function yearShowsLinks(year: number, today: DateString): boolean {
  return year >= Number(today.slice(0, 4)) - 1;
}

/** Days of the period per mood level, hidden days included like the colours. */
export function moodDays(summary: Summary): Map<MoodLevel, number> {
  const levels = summary.kind === 'month' ? summary.band.map((day) => day.level) : summary.pixels.flatMap((month) => month.levels);
  const counts = new Map<MoodLevel, number>();
  for (const level of levels) if (level) counts.set(level, (counts.get(level) ?? 0) + 1);
  return counts;
}

/**
 * The two most common moods of the period, most days first, the higher level on a tie: the
 * background of the overview on screen and of every card runs through their colours.
 */
export function periodTones(summary: Summary): MoodLevel[] {
  return [...moodDays(summary).entries()]
    .sort((a, b) => b[1] - a[1] || b[0] - a[0])
    .slice(0, 2)
    .map(([level]) => level);
}
