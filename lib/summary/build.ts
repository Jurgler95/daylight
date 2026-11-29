import type { HealthDay, MoodLevel } from '@/db/schema';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { compareExperiment, type ExperimentFacts } from '@/lib/experiments/compare';
import type { NoiseVerdict } from '@/lib/experiments/noise';
import { experimentState } from '@/lib/experiments/rules';
import { buildDays, type EntryFacts, type InsightDay } from '@/lib/insights/days';
import { MIN_SIDE_DAYS } from '@/lib/insights/effects';
import { settledValue } from '@/lib/insights/healthStats';
import type { LinkFinding, Links } from '@/lib/insights/links';
import { yearPixels, type PixelMonth } from '@/lib/insights/pixels';
import type { ScaleFacts } from '@/lib/insights/scales';
import { mean } from '@/lib/insights/stats';
import { goodStreaks } from '@/lib/insights/swings';
import { usualCounts, usualRanges, type UsualRange } from '@/lib/insights/usual';
import { GOOD_LEVEL, MIN_WORD_DAYS, words } from '@/lib/insights/words';
import { roundLevel } from '@/lib/mood/dayMood';
import { activityShifts } from '@/lib/turning/compare';

import { monthHighlights, scoreDays, yearHighlights, type DayExtras, type Highlight } from './highlights';
import { isSoFar, MIN_MONTH_DAYS, monthPeriod, periodEnd, type SummaryPeriod } from './period';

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
/** "Aktivität des Monats" needs this many days. */
export const MIN_TOP_ACTIVITY_DAYS = 3;
/** The photo grid of a month needs this many photos and shows at most `MAX_GRID_PHOTOS`. */
export const MIN_GRID_PHOTOS = 4;
export const MAX_GRID_PHOTOS = 12;
/** A word of the year needs this many days; a word of the month `MIN_WORD_DAYS`. */
export const MIN_YEAR_WORD_DAYS = 5;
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
  /** Activities whose group describes the mood: never "Aktivität des Monats" or of good days. */
  moodActivityIds: ReadonlySet<number>;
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

/** Days above and below the usual range in a month. */
export interface MonthUsual {
  above: number;
  below: number;
}

/**
 * The month next to the month before. The means only with `MIN_MONTH_DAYS` days on both sides;
 * the days above and below the usual range also without a month before, as long as there is a
 * usual range. A mean alone can hide very different months, so both show where both exist.
 */
export interface MonthComparison {
  /** First day of the month before. */
  previousMonth: DateString;
  mean: number;
  /** Null without enough days in the month before: then only `usual` shows, without a comparison. */
  previousMean: number | null;
  comparison: Comparison | null;
  /** Null without a usual range (too few days in the diary). */
  usual: MonthUsual | null;
  /** The month before, only next to a comparison of the means. */
  previousUsual: MonthUsual | null;
}

export interface SummaryExperiment {
  id: number;
  title: string;
  start: DateString;
  end: DateString;
  /** Only in a year, once it is over; null while it runs or without a verdict. */
  verdict: NoiseVerdict | null;
}

export interface SummaryWord {
  word: string;
  days: number;
}

export type MonthSection = 'title' | 'band' | 'timeline' | 'comparison' | 'activities' | 'word' | 'photos' | 'milestones';
/** "Was gute Tage ausmacht" is no section here: its rows join later from `useLinks` (`summaryRows`). */
export type YearSection = 'title' | 'pixels' | 'chapters' | 'phases' | 'milestones' | 'words' | 'health' | 'closing';

export interface MonthSummary {
  kind: 'month';
  period: SummaryPeriod;
  soFar: false;
  stats: SummaryStats;
  /** One per day of the month, null for a day without entry. */
  band: { date: DateString; level: MoodLevel | null }[];
  timeline: SummaryDay[];
  comparison: MonthComparison | null;
  topActivity: { activityId: number; days: number } | null;
  /** An activity clearly more common on good days ("Gut" and better) than on the others. */
  goodDayActivity: { activityId: number; goodShare: number; otherShare: number } | null;
  word: SummaryWord | null;
  /** Empty below `MIN_GRID_PHOTOS`. */
  photos: SummaryPhoto[];
  turningPoints: { id: number; date: DateString; title: string }[];
  experiments: SummaryExperiment[];
  sections: MonthSection[];
}

export interface YearChapter {
  /** "YYYY-MM-01". */
  month: DateString;
  days: number;
  mean: number;
  level: MoodLevel;
  /** Days above and below the usual range; null without a usual range. */
  usual: MonthUsual | null;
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

export interface YearSummary {
  kind: 'year';
  period: SummaryPeriod;
  /** Before 1 January: "Dein 2026 bisher". */
  soFar: boolean;
  stats: SummaryStats;
  pixels: PixelMonth[];
  /** Months with an entry, oldest first. */
  chapters: YearChapter[];
  /** The strongest day of each month and the five strongest of the year, by date. */
  timeline: SummaryDay[];
  /** `streakWord` false: "längste gute Phase" without the word streak. */
  bestPhase: { start: DateString; end: DateString; days: number; streakWord: boolean } | null;
  bestMonth: { month: DateString; mean: number } | null;
  /** The months with the most days above and below the usual range; null below one such day or without a range. */
  mostAbove: { month: DateString; days: number } | null;
  mostBelow: { month: DateString; days: number } | null;
  turningPoints: { id: number; date: DateString; title: string }[];
  experiments: SummaryExperiment[];
  words: SummaryWord[];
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
function monthUsual(allDays: readonly InsightDay[], ranges: readonly UsualRange[], from: DateString, to: DateString): MonthUsual | null {
  const counts = usualCounts(allDays, ranges, { from, to });
  return counts ? { above: counts.above, below: counts.below } : null;
}

/** The chapter with the most days on one side, the earlier month on a tie; null below one day. */
function mostDays(chapters: readonly YearChapter[], side: keyof MonthUsual): { month: DateString; days: number } | null {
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

function monthSummary(source: SummarySource, allDays: readonly InsightDay[], ranges: readonly UsualRange[], period: SummaryPeriod): MonthSummary {
  const data = periodData(source, allDays, period);
  const band: MonthSummary['band'] = [];
  for (let date = period.from; date <= period.to; date = addDaysToDateString(date, 1)) band.push({ date, level: data.dayByDate.get(date)?.level ?? null });
  const timeline = monthHighlights(scoreDays(allDays, period.from, data.end, data.extras, ranges)).map((highlight) => summaryDay(data, highlight));

  const previous = monthPeriod(period.month === 1 ? period.year - 1 : period.year, period.month === 1 ? 12 : period.month! - 1);
  const previousDays = allDays.filter((day) => day.date >= previous.from && day.date <= previous.to);
  const currentMean = mean(data.days.map((day) => day.mean));
  const previousMean = mean(previousDays.map((day) => day.mean));
  const comparable = data.days.length >= MIN_MONTH_DAYS && previousDays.length >= MIN_MONTH_DAYS && currentMean !== null && previousMean !== null;
  const usual = monthUsual(allDays, ranges, period.from, data.end);
  const comparison: MonthComparison | null =
    currentMean !== null && (comparable || usual)
      ? {
          previousMonth: previous.from,
          mean: currentMean,
          previousMean: comparable ? previousMean : null,
          comparison: comparable ? compare(currentMean, previousMean!) : null,
          usual,
          previousUsual: comparable ? monthUsual(allDays, ranges, previous.from, previous.to) : null,
        }
      : null;

  const counts = new Map<number, number>();
  for (const day of data.days) for (const id of day.activities) if (!source.moodActivityIds.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
  const [top] = [...counts].filter(([, n]) => n >= MIN_TOP_ACTIVITY_DAYS).sort((a, b) => b[1] - a[1] || a[0] - b[0]);

  const good = data.days.filter((day) => day.level >= GOOD_LEVEL);
  const other = data.days.filter((day) => day.level < GOOD_LEVEL);
  let goodDayActivity: MonthSummary['goodDayActivity'] = null;
  if (good.length >= MIN_SIDE_DAYS && other.length >= MIN_SIDE_DAYS) {
    const strip = (list: InsightDay[]) => list.map((day) => ({ ...day, activities: new Set([...day.activities].filter((id) => !source.moodActivityIds.has(id))) }));
    const shift = activityShifts(strip(other), strip(good)).find((row) => row.afterShare > row.beforeShare);
    if (shift) goodDayActivity = { activityId: shift.activityId, goodShare: shift.afterShare, otherShare: shift.beforeShare };
  }

  const [word] = wordCounts(data, data.shown, MIN_WORD_DAYS);
  const gridPhotos: SummaryPhoto[] = [];
  for (const entry of data.entries) {
    if (source.hiddenDays.has(entry.date)) continue;
    for (const file of entry.photos ?? []) gridPhotos.push({ date: entry.date as DateString, entryId: entry.id, file });
  }
  const photos = gridPhotos.length >= MIN_GRID_PHOTOS ? gridPhotos.slice(0, MAX_GRID_PHOTOS) : [];
  const { turningPoints, experiments } = milestones(data, source, allDays, ranges, false);

  const summary: Omit<MonthSummary, 'sections'> = {
    kind: 'month',
    period,
    soFar: false,
    stats: stats(data),
    band,
    timeline,
    comparison,
    topActivity: top ? { activityId: top[0], days: top[1] } : null,
    goodDayActivity,
    word: word ?? null,
    photos,
    turningPoints,
    experiments,
  };
  const sections: MonthSection[] = ['title', 'band'];
  if (timeline.length) sections.push('timeline');
  if (comparison) sections.push('comparison');
  if (summary.topActivity || goodDayActivity) sections.push('activities');
  if (summary.word) sections.push('word');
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
  const highlights = yearHighlights(scoreDays(allDays, period.from, data.end, data.extras, ranges));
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
      return { month, days: means.length, mean: average, level: roundLevel(average), usual: monthUsual(allDays, ranges, month, last < data.end ? last : data.end) };
    });

  const longest = goodStreaks(data.days, data.end).longest;
  const bestPhase = longest && longest.days >= MIN_PHASE_DAYS ? { ...longest, streakWord: source.streaksEnabled } : null;
  const fullMonths = chapters.filter((chapter) => chapter.days >= MIN_MONTH_DAYS);
  const best = fullMonths.length >= 2 ? [...fullMonths].sort((a, b) => b.mean - a.mean || (a.month < b.month ? -1 : 1))[0]! : null;
  const { turningPoints, experiments } = milestones(data, source, allDays, ranges, true);
  const mostAbove = mostDays(chapters, 'above');
  const mostBelow = mostDays(chapters, 'below');
  const yearWords = wordCounts(data, data.shown, MIN_YEAR_WORD_DAYS).slice(0, YEAR_WORDS);
  const health = yearHealth(source, period, data.end);

  const summary: Omit<YearSummary, 'sections'> = {
    kind: 'year',
    period,
    soFar: isSoFar(period, source.today),
    stats: stats(data),
    pixels: yearPixels(data.days, period.year),
    chapters,
    timeline,
    bestPhase,
    bestMonth: best ? { month: best.month, mean: best.mean } : null,
    mostAbove,
    mostBelow,
    turningPoints,
    experiments,
    words: yearWords,
    health,
  };
  const sections: YearSection[] = ['title', 'pixels'];
  if (chapters.length) sections.push('chapters');
  if (bestPhase || summary.bestMonth || mostAbove || mostBelow) sections.push('phases');
  if (turningPoints.length || experiments.length) sections.push('milestones');
  // "links" depends on `useLinks` and joins once its result is there, see `summaryLinks`.
  if (yearWords.length) sections.push('words');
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
