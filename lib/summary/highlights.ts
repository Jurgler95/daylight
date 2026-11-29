import { daysBetween, type DateString } from '@/lib/dates';
import type { InsightDay } from '@/lib/insights/days';
import { median } from '@/lib/insights/stats';
import { usualPosition, usualRanges, type UsualPosition, type UsualRange } from '@/lib/insights/usual';
import { roundLevel } from '@/lib/mood/dayMood';

/**
 * Which days of a period stand out, for the timeline of a summary. Pure. Every day gets points for
 * how far its mood lies from the person's own usual range (above and below alike, E5), for a note,
 * a photo, a turning point and the start or end of an experiment. Hidden days (E6) never take part.
 */

/** Points per mood level outside the usual range, the same above and below. */
export const DISTANCE_POINTS = 2;
/** A note at all, and up to `NOTE_LENGTH_POINTS` more for a long one (reached at `NOTE_FULL_LENGTH` characters). */
export const NOTE_POINTS = 1;
export const NOTE_LENGTH_POINTS = 1;
export const NOTE_FULL_LENGTH = 400;
export const PHOTO_POINTS = 1.5;
export const TURNING_POINTS = 3;
export const EXPERIMENT_POINTS = 1.5;
/** A day below this is not worth a place in a timeline. */
export const MIN_HIGHLIGHT_SCORE = 1;
/** Chosen days lie at least this many days apart: at most one out of three consecutive days. */
export const MIN_GAP_DAYS = 3;
/** Days in the timeline of a month, and the strongest days of a year on top of one per month. */
export const MONTH_HIGHLIGHTS = 5;
export const YEAR_TOP_HIGHLIGHTS = 5;
/** A day below the usual range is followed up this many days for a return to it. */
export const RECOVERY_DAYS = 14;

/** What a day has besides its mood, by date. */
export interface DayExtras {
  /** Characters of title and note of all entries of the day. */
  noteLength: ReadonlyMap<string, number>;
  photoDays: ReadonlySet<string>;
  turningDays: ReadonlySet<string>;
  /** Days an experiment starts or ends on. */
  experimentDays: ReadonlySet<string>;
  hidden: ReadonlySet<string>;
}

export interface ScoredDay {
  date: DateString;
  score: number;
  position: UsualPosition;
  /** Mood levels outside the usual range (0 inside it). */
  distance: number;
  /** For a day below the usual range: the first later day back in it or above, within `RECOVERY_DAYS`. */
  recoveredOn: DateString | null;
}

export interface Highlight extends ScoredDay {
  /** For a year: the month ("YYYY-MM") whose strongest day this is, else null. */
  chapter: string | null;
}

/** Without enough days for a usual range, the median level of the diary stands in for it. */
function fallbackRange(days: readonly InsightDay[]): UsualRange {
  const middle = roundLevel(median(days.map((day) => day.mean)) ?? 3);
  return { lo: middle, hi: middle };
}

/**
 * Every day of `[from, to]` with an entry, not hidden, scored, oldest first. `allDays` is the whole
 * diary (oldest first): the usual range of a day and the return after a low day depend on it.
 * `ranges` is `usualRanges(allDays)` when the caller has it already.
 */
export function scoreDays(
  allDays: readonly InsightDay[],
  from: DateString,
  to: DateString,
  extras: DayExtras,
  ranges: readonly UsualRange[] = usualRanges(allDays),
): ScoredDay[] {
  const fallback = ranges.length ? null : fallbackRange(allDays);
  const rangeAt = (i: number) => ranges[i] ?? fallback!;
  const scored: ScoredDay[] = [];
  for (let i = 0; i < allDays.length; i++) {
    const day = allDays[i]!;
    if (day.date < from) continue;
    if (day.date > to) break;
    if (extras.hidden.has(day.date)) continue;
    const range = rangeAt(i);
    const position = usualPosition(day.level, range);
    // The position goes by the rounded level; a mean just past the range whose level still lies in it counts as usual, without points.
    const distance = position === 'usual' ? 0 : day.mean < range.lo ? range.lo - day.mean : day.mean - range.hi;
    let score = distance * DISTANCE_POINTS;
    const length = extras.noteLength.get(day.date) ?? 0;
    if (length > 0) score += NOTE_POINTS + NOTE_LENGTH_POINTS * Math.min(1, length / NOTE_FULL_LENGTH);
    if (extras.photoDays.has(day.date)) score += PHOTO_POINTS;
    if (extras.turningDays.has(day.date)) score += TURNING_POINTS;
    if (extras.experimentDays.has(day.date)) score += EXPERIMENT_POINTS;
    let recoveredOn: DateString | null = null;
    if (position === 'below') {
      for (let j = i + 1; j < allDays.length; j++) {
        const later = allDays[j]!;
        if (daysBetween(day.date, later.date) > RECOVERY_DAYS) break;
        if (usualPosition(later.level, rangeAt(j)) !== 'below') {
          recoveredOn = later.date;
          break;
        }
      }
    }
    scored.push({ date: day.date, score, position, distance, recoveredOn });
  }
  return scored;
}

const strongestFirst = (a: ScoredDay, b: ScoredDay) => b.score - a.score || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
const byDate = (a: ScoredDay, b: ScoredDay) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

function fits(date: DateString, chosen: readonly ScoredDay[]): boolean {
  return chosen.every((other) => Math.abs(daysBetween(other.date, date)) >= MIN_GAP_DAYS);
}

/** Up to `limit` of the strongest days, at most one out of three consecutive days, by date. */
export function pickSpread(days: readonly ScoredDay[], limit: number, chosen: readonly ScoredDay[] = []): ScoredDay[] {
  const picked: ScoredDay[] = [];
  for (const day of [...days].sort(strongestFirst)) {
    if (picked.length >= limit) break;
    if (day.score < MIN_HIGHLIGHT_SCORE) break;
    if (!fits(day.date, chosen) || !fits(day.date, picked)) continue;
    picked.push(day);
  }
  return picked.sort(byDate);
}

/** The timeline of a month: up to five days, spread out, by date. */
export function monthHighlights(scored: readonly ScoredDay[]): Highlight[] {
  return pickSpread(scored, MONTH_HIGHLIGHTS).map((day) => ({ ...day, chapter: null }));
}

/**
 * The timeline of a year: the strongest day of each month (when it reaches `MIN_HIGHLIGHT_SCORE`),
 * then the five strongest days of the year that are not in yet, all spread out, by date.
 */
export function yearHighlights(scored: readonly ScoredDay[]): Highlight[] {
  const byMonth = new Map<string, ScoredDay[]>();
  for (const day of scored) {
    const key = day.date.slice(0, 7);
    const list = byMonth.get(key);
    if (list) list.push(day);
    else byMonth.set(key, [day]);
  }
  const chapters: Highlight[] = [];
  for (const [month, days] of [...byMonth].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const [best] = pickSpread(days, 1, chapters);
    if (best) chapters.push({ ...best, chapter: month });
  }
  const top = pickSpread(scored, YEAR_TOP_HIGHLIGHTS, chapters).map((day) => ({ ...day, chapter: null }));
  return [...chapters, ...top].sort(byDate);
}
