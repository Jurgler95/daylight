import type { MoodLevel } from '@/db/schema';
import { daysBetween, type DateString } from '@/lib/dates';
import type { InsightDay } from '@/lib/insights/days';
import { settledValue } from '@/lib/insights/healthStats';
import { countWords } from '@/lib/insights/notes';
import { median } from '@/lib/insights/stats';

import type { SummaryEntry, SummarySource } from './build';
import { MIN_YEAR_DAYS } from './period';

type Quantity = 'words' | 'photos' | 'activities' | 'entries' | 'sleep' | 'steps' | 'restingHr';
type Candidate = {
  date: DateString;
  value: number;
  typical?: number;
} & (
  | { kind: Quantity }
  | { kind: 'moods' }
  | { kind: 'rise'; from: MoodLevel; to: MoodLevel }
  | { kind: 'rare' | 'first' | 'return'; ids: number[] }
);

export interface RecordDay {
  date: DateString;
  records: Candidate[];
}

export function yearRecords(
  source: SummarySource,
  history: readonly InsightDay[],
  shown: readonly InsightDay[],
  entries: ReadonlyMap<string, SummaryEntry[]>,
  start: DateString,
  end: DateString,
  minHealthDays: number,
): RecordDay[] {
  const groups = new Map<DateString, RecordDay>();
  // A tie is not unique. Never pick an arbitrary day just because it came first.
  function award(rows: Candidate[], minimum: number, minSamples = 1, margin = 0) {
    if (rows.length < minSamples) return;
    rows.sort((a, b) => b.value - a.value);
    let top = rows[0]!;
    if (top.value < minimum || top.value === rows[1]?.value) return;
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
    const frequency = new Map<number, number>();
    for (const day of shown) {
      for (const id of day.activities) frequency.set(id, (frequency.get(id) ?? 0) + 1);
    }
    // Hidden days still interrupt a gap and prevent a false first occurrence.
    const last = new Map<number, DateString>();
    // A first batch of activities during setup says little about the day.
    let priorActivityDays = 0;
    const words: Candidate[] = [];
    const photos: Candidate[] = [];
    const activities: Candidate[] = [];
    const counts: Candidate[] = [];
    const moods: Candidate[] = [];
    const rises: Candidate[] = [];
    const rare: Candidate[] = [];
    const first: Candidate[] = [];
    const returns: Candidate[] = [];
    for (const day of history) {
      const { date } = day;
      if (date > end) break;
      const visible = date >= start && !source.hiddenDays.has(date);
      const ids = [...day.activities].filter((id) => !source.moodActivityIds.has(id));
      const newIds: number[] = [];
      for (const id of ids) {
        const previous = last.get(id);
        if (visible) {
          if (!previous && priorActivityDays >= 14) newIds.push(id);
          if (previous && !source.hiddenDays.has(previous)) {
            const gap = daysBetween(previous, date);
            if (gap >= 60) returns.push({ date, kind: 'return', value: gap, ids: [id] });
          }
        }
        last.set(id, date);
      }
      if (ids.length && !source.hiddenDays.has(date)) priorActivityDays++;
      if (!visible) continue;
      const own = entries.get(date)!;
      const text = own.reduce((sum, e) => sum + countWords(e.note_title ?? '') + countWords(e.note ?? ''), 0);
      const pictures = own.reduce((sum, e) => sum + (e.photos?.length ?? 0), 0);
      if (text) words.push({ date, kind: 'words', value: text });
      if (pictures) photos.push({ date, kind: 'photos', value: pictures });
      if (ids.length) activities.push({ date, kind: 'activities', value: ids.length });
      counts.push({ date, kind: 'entries', value: day.count });
      const uncommon = ids.filter((id) => frequency.get(id)! <= shown.length * 0.05);
      rare.push({ date, kind: 'rare', value: uncommon.length, ids: uncommon });
      first.push({ date, kind: 'first', value: newIds.length, ids: newIds });
      moods.push({ date, kind: 'moods', value: new Set(own.map((e) => e.level)).size });
      const a = own[0]!;
      const b = own[own.length - 1]!;
      if (a.time !== b.time && own[1]?.time !== a.time && own[own.length - 2]?.time !== b.time) {
        rises.push({ date, kind: 'rise', value: b.level - a.level, from: a.level as MoodLevel, to: b.level as MoodLevel });
      }
    }
    // Compare like with like: writing days with writing days, photo days with photo days.
    award(words, 30, 3, 10);
    award(photos, 3, 3, 1);
    award(activities, 4, 3, 2);
    award(counts, 3, MIN_YEAR_DAYS, 1);
    award(moods, 3);
    award(rises, 2);
    award(rare, 2);
    award(first, 2);
    award(returns, 60);
  }

  for (const kind of ['steps', 'sleep', 'restingHr'] as const) {
    const values: Candidate[] = [];
    for (const row of source.health ?? []) {
      if (row.date < start || row.date > end || source.hiddenDays.has(row.date)) continue;
      const value = settledValue(row, kind, source.today);
      if (value !== null && value > 0) values.push({ date: row.date as DateString, kind, value });
    }
    award(values, 1, minHealthDays, { steps: 1000, sleep: 30, restingHr: 5 }[kind]);
  }
  return [...groups.values()].sort((a, b) => b.records.length - a.records.length);
}
