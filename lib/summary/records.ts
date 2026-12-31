import type { MoodLevel } from '@/db/schema';
import { daysBetween, type DateString } from '@/lib/dates';
import type { InsightDay } from '@/lib/insights/days';
import { settledValue } from '@/lib/insights/healthStats';
import { countWords } from '@/lib/insights/notes';
import { median } from '@/lib/insights/stats';
import { usualPosition, type UsualRange } from '@/lib/insights/usual';

import type { SummaryEntry, SummarySource } from './build';
import { MIN_YEAR_DAYS } from './period';

type Quantity = 'words' | 'photos' | 'activities' | 'entries' | 'sleep' | 'steps' | 'restingHr';
type Candidate = {
  date: DateString;
  value: number;
  typical?: number;
} & (
  | { kind: Quantity }
  /** The widest spread within a day, lowest to highest level; `value` is the distance. */
  | { kind: 'moods'; from: MoodLevel; to: MoodLevel }
  /** From the day's first entry to its last. */
  | { kind: 'rise'; from: MoodLevel; to: MoodLevel }
  | { kind: 'rare' | 'first' | 'return'; ids: number[] }
);

/** `tie` decides between equal values (higher wins); it is not shown. */
type Row = Candidate & { tie?: number };

/** After a gap this long an activity counts as back. */
const MIN_RETURN_DAYS = 60;
/** A diary that was silent for longer than this within the gap says nothing about the activity. */
const MAX_SILENT_DAYS = 30;
/** An activity is rare on up to this share of the days since it was first logged. */
const RARE_SHARE = 0.05;

export interface RecordDay {
  date: DateString;
  records: Candidate[];
}

/** Between two "HH:mm" of the same day. */
function minutesBetween(from: string, to: string): number {
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  return minutes(to) - minutes(from);
}

/**
 * Days of the year that stand out, see `docs/decisions/persoenliche-rekorde.md`. `ranges` comes from
 * `usualRanges(history)`: activities are only pointed out on days that were not below the usual range,
 * so nobody is reminded of the first hospital visit as something special.
 */
export function yearRecords(
  source: SummarySource,
  history: readonly InsightDay[],
  ranges: readonly UsualRange[],
  shown: readonly InsightDay[],
  entries: ReadonlyMap<string, SummaryEntry[]>,
  start: DateString,
  end: DateString,
  minHealthDays: number,
): RecordDay[] {
  const groups = new Map<DateString, RecordDay>();
  // A tie is not unique. Never pick an arbitrary day just because it came first.
  function award(rows: Row[], minimum: number, minSamples = 1, margin = 0) {
    if (rows.length < minSamples) return;
    rows.sort((a, b) => b.value - a.value || (b.tie ?? 0) - (a.tie ?? 0));
    const [best, next] = rows;
    if (best!.value < minimum || (best!.value === next?.value && (best!.tie ?? 0) === (next.tie ?? 0))) return;
    const { tie: _tie, ...winner } = best!;
    let top: Candidate = winner;
    if (margin) {
      const typical = Math.round(median(rows.map((row) => row.value))!);
      if (top.value - typical < margin) return;
      top = { ...top, typical };
    }
    const group = groups.get(top.date) ?? { date: top.date, records: [] };
    group.records.push(top);
    groups.set(top.date, group);
  }

  if (shown.length >= MIN_YEAR_DAYS) {
    const shownIndex = new Map(shown.map((day, i) => [day.date, i]));
    const frequency = new Map<number, number>();
    // Shown days before an activity first came up: its share only counts from there on, or one
    // started in December would be rare on every one of its days.
    const before = new Map<number, number>();
    const known = new Set<number>();
    for (const day of history) {
      if (day.date > end) break;
      const index = shownIndex.get(day.date);
      for (const id of day.activities) {
        // Hidden days do not make a later one the first.
        if (!known.has(id)) before.set(id, day.date < start ? 0 : index ?? shown.filter((other) => other.date < day.date).length);
        known.add(id);
        if (index !== undefined) frequency.set(id, (frequency.get(id) ?? 0) + 1);
      }
    }
    const isRare = (id: number) => frequency.get(id)! <= (shown.length - before.get(id)!) * RARE_SHARE;
    // Hidden days still interrupt a gap and prevent a false first occurrence.
    const last = new Map<number, DateString>();
    // A first batch of activities during setup says little about the day.
    let priorActivityDays = 0;
    let previousDay: DateString | null = null;
    /** The first day after the last long silence of the whole diary. */
    let resumed: DateString | null = null;
    const lowDays = new Set<DateString>();
    const words: Row[] = [];
    const photos: Row[] = [];
    const activities: Row[] = [];
    const counts: Row[] = [];
    const moods: Row[] = [];
    const rises: Row[] = [];
    const rare: Row[] = [];
    const first: Row[] = [];
    const returns: Row[] = [];
    for (const [i, day] of history.entries()) {
      const { date } = day;
      if (date > end) break;
      if (previousDay && daysBetween(previousDay, date) > MAX_SILENT_DAYS) resumed = date;
      previousDay = date;
      const range = ranges[i];
      // The two lowest levels are hard days for everyone, also where they are the usual range.
      const low = day.level <= 2 || (range !== undefined && usualPosition(day.level, range) === 'below');
      if (low) lowDays.add(date);
      const visible = date >= start && !source.hiddenDays.has(date);
      const ids = [...day.activities].filter((id) => !source.moodActivityIds.has(id));
      const newIds: number[] = [];
      /** Activities back on this day, by the length of their gap: a trip brings several back at once. */
      const back = new Map<number, number[]>();
      for (const id of ids) {
        const previous = last.get(id);
        if (visible) {
          if (!previous && priorActivityDays >= 14 && !source.templateActivityIds?.has(id)) newIds.push(id);
          if (!low && previous && !source.hiddenDays.has(previous) && (!resumed || previous >= resumed)) {
            const gap = daysBetween(previous, date);
            if (gap >= MIN_RETURN_DAYS) back.set(gap, [...(back.get(gap) ?? []), id]);
          }
        }
        last.set(id, date);
      }
      for (const [gap, returned] of back) returns.push({ date, kind: 'return', value: gap, ids: returned });
      if (ids.length && !source.hiddenDays.has(date)) priorActivityDays++;
      if (!visible) continue;
      const own = entries.get(date)!;
      const text = own.reduce((sum, e) => sum + countWords(e.note_title ?? '') + countWords(e.note ?? ''), 0);
      const pictures = own.reduce((sum, e) => sum + (e.photos?.length ?? 0), 0);
      if (text) words.push({ date, kind: 'words', value: text });
      if (pictures) photos.push({ date, kind: 'photos', value: pictures });
      if (ids.length) activities.push({ date, kind: 'activities', value: ids.length });
      counts.push({ date, kind: 'entries', value: day.count });
      const uncommon = ids.filter(isRare);
      rare.push({ date, kind: 'rare', value: uncommon.length, ids: uncommon });
      if (!low) first.push({ date, kind: 'first', value: newIds.length, ids: newIds });
      const levels = own.map((e) => e.level as MoodLevel);
      const lowest = Math.min(...levels) as MoodLevel;
      const highest = Math.max(...levels) as MoodLevel;
      // Of two equally wide days the one that touched more levels, then the one with more entries.
      moods.push({ date, kind: 'moods', value: highest - lowest, from: lowest, to: highest, tie: new Set(levels).size * 1000 + own.length });
      const a = own[0]!;
      const b = own[own.length - 1]!;
      if (a.time !== b.time && own[1]?.time !== a.time && own[own.length - 2]?.time !== b.time) {
        rises.push({ date, kind: 'rise', value: b.level - a.level, from: a.level as MoodLevel, to: b.level as MoodLevel, tie: -minutesBetween(a.time, b.time) });
      }
    }
    // Compare like with like: writing days with writing days, photo days with photo days.
    award(words, 30, 3, 10);
    award(photos, 3, 3, 1);
    award(activities, 4, 3, 2);
    award(counts, 3, MIN_YEAR_DAYS, 1);
    award(moods, 3);
    award(rises, 2);
    // "Most" has to stay true, so a low day is not replaced by the next one: there is no record then.
    award(rare, 2);
    for (const group of groups.values()) if (lowDays.has(group.date)) group.records = group.records.filter((record) => record.kind !== 'rare');
    award(first, 2);
    award(returns, MIN_RETURN_DAYS);
    // From the lowest to the highest within one day is already the lift: not twice the same line.
    // Nor the same activities as rare when they are named as new or back anyway.
    for (const group of groups.values()) {
      const named = new Set(group.records.flatMap((record) => (record.kind === 'first' || record.kind === 'return' ? (record.ids ?? []) : [])));
      group.records = group.records.filter((record) => record.kind !== 'rare' || !(record.ids ?? []).every((id) => named.has(id)));
      const rise = group.records.find((record) => record.kind === 'rise');
      if (rise) group.records = group.records.filter((record) => record.kind !== 'moods' || record.value !== rise.value);
    }
  }

  for (const kind of ['steps', 'sleep', 'restingHr'] as const) {
    const values: Row[] = [];
    for (const row of source.health ?? []) {
      if (row.date < start || row.date > end || source.hiddenDays.has(row.date)) continue;
      const value = settledValue(row, kind, source.today);
      if (value !== null && value > 0) values.push({ date: row.date as DateString, kind, value });
    }
    award(values, 1, minHealthDays, { steps: 1000, sleep: 30, restingHr: 5 }[kind]);
  }
  return [...groups.values()].filter((group) => group.records.length > 0).sort((a, b) => b.records.length - a.records.length);
}
