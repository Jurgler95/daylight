import type { MoodLevel } from '@/db/schema';
import { isDateString, type DateString } from '@/lib/dates';
import { defaultMoods } from '@/lib/daylio/known';
import type { ParsedDaylio, RawEntry } from '@/lib/daylio/parse';
import { fold } from '@/lib/search/fold';

/**
 * The JSON backup of Pixels (teovogel.me/pixels): a list of days. Read into the same records as the
 * other imports, so planner, preview and mapping do the rest. Two shapes are known, both read:
 *
 * - current: `{ date: "2025-03-01", type: "Mood", scores: [4], notes: "…", isHighlighted, tags: [{ type: "Emotions", entries: ["happy"] }] }`
 * - older:   `{ date: "2022-03-01", entries: [{ type: "Mood", value: 4, notes: "…", isHighlighted, tags: [...] }] }`
 *
 * Scores run from 1 (worst) to 5 (best), Daylight's levels. Pixels keeps no time of day: entries get
 * `PIXELS_TIME`, a day with several scores (several moods in one day) one entry per score, a minute
 * apart, so a second import finds every one again. The day's note and tags go with its first entry,
 * the tag group with every tag, as a hint for the group it lands in.
 */

/** The time a day's first entry gets; Pixels has one pixel per day, usually filled in the evening. */
export const PIXELS_TIME = '20:00';

/** True when the parsed JSON looks like a Pixels backup: a list whose items carry a date and a mood. */
export function isPixelsBackup(value: unknown): value is unknown[] {
  const days = daysOf(value);
  if (!days || days.length === 0) return false;
  return days.slice(0, 20).some((day) => isRecord(day) && typeof day.date === 'string' && (Array.isArray(day.scores) || Array.isArray(day.entries)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The list of days: the file itself, or the one list inside an object that wraps it. */
function daysOf(value: unknown): unknown[] | null {
  if (Array.isArray(value)) return value;
  if (!isRecord(value)) return null;
  const lists = Object.values(value).filter(Array.isArray);
  return lists.length === 1 ? (lists[0] as unknown[]) : null;
}

/** "2025-3-1" and "2025-03-01T…" to "2025-03-01"; null when it is no date. */
export function pixelsDate(value: unknown): DateString | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(value.trim());
  if (!match) return null;
  const date = `${match[1]}-${(match[2] as string).padStart(2, '0')}-${(match[3] as string).padStart(2, '0')}`;
  return isDateString(date) ? (date as DateString) : null;
}

interface Mood {
  score: unknown;
  notes: unknown;
  tags: unknown;
}

/** The moods of a day in either shape. */
function moodsOf(day: Record<string, unknown>): Mood[] {
  if (Array.isArray(day.scores)) {
    return day.scores.map((score, index) => ({ score, notes: index === 0 ? day.notes : null, tags: index === 0 ? day.tags : null }));
  }
  if (Array.isArray(day.entries)) {
    return day.entries
      .filter((entry): entry is Record<string, unknown> => isRecord(entry) && (entry.type === undefined || fold(String(entry.type)) === 'mood'))
      .map((entry) => ({ score: entry.value ?? (Array.isArray(entry.scores) ? entry.scores[0] : undefined), notes: entry.notes, tags: entry.tags }));
  }
  return [];
}

/** A day's tag names in file order, each once, with the group each one came in. */
function tagsOf(value: unknown): { names: string[]; groups: Record<string, string> } {
  const names: string[] = [];
  const groups: Record<string, string> = {};
  const seen = new Set<string>();
  const add = (raw: unknown, group: string | null) => {
    if (typeof raw !== 'string') return;
    const name = raw.trim();
    if (name === '' || seen.has(fold(name))) return;
    seen.add(fold(name));
    names.push(name);
    if (group) groups[fold(name)] = group;
  };
  if (!Array.isArray(value)) return { names, groups };
  for (const tag of value) {
    if (typeof tag === 'string') add(tag, null);
    else if (isRecord(tag)) {
      const group = typeof tag.type === 'string' && tag.type.trim() !== '' ? tag.type.trim() : null;
      if (Array.isArray(tag.entries)) for (const name of tag.entries) add(name, group);
      else add(tag.name, group);
    }
  }
  return { names, groups };
}

function noteOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\r\n?/g, '\n').trim();
  return text === '' ? null : text;
}

/** A whole score from 1 to 5, or null. */
export function pixelsLevel(value: unknown): MoodLevel | null {
  const score = typeof value === 'string' ? Number(value) : value;
  if (typeof score !== 'number' || !Number.isInteger(score) || score < 1 || score > 5) return null;
  return score as MoodLevel;
}

const addMinutes = (time: string, minutes: number) => {
  const total = Math.min(Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

/** Parses a whole Pixels backup (already read as JSON). Unreadable days are collected, not thrown. */
export function parsePixels(value: unknown): ParsedDaylio {
  const result: ParsedDaylio = { entries: [], errors: [], warnings: [], unit: 'day' };
  const days = daysOf(value) ?? [];
  const moodName = (level: MoodLevel) => defaultMoods().find((mood) => mood.level === level)?.label ?? String(level);
  days.forEach((day, index) => {
    const line = index + 1;
    if (!isRecord(day)) {
      result.errors.push({ line, code: 'entry', value: '' });
      return;
    }
    const date = pixelsDate(day.date);
    if (!date) {
      result.errors.push({ line, code: 'date', value: String(day.date ?? '') });
      return;
    }
    const moods = moodsOf(day);
    if (moods.length === 0) {
      // A note on a day without a pixel has no mood to hang on; said, not guessed.
      if (noteOf(day.notes)) result.warnings.push({ line, code: 'noMood', value: date });
      return;
    }
    moods.forEach((mood, position) => {
      const level = pixelsLevel(mood.score);
      if (level === null) {
        result.errors.push({ line, code: 'mood', value: String(mood.score ?? '') });
        return;
      }
      const tags = tagsOf(mood.tags);
      const record: RawEntry = {
        line,
        date,
        time: addMinutes(PIXELS_TIME, position),
        mood: moodName(level),
        activities: tags.names,
        scales: [],
        noteTitle: null,
        note: noteOf(mood.notes),
        photos: [],
        ...(Object.keys(tags.groups).length > 0 ? { activityGroups: tags.groups } : {}),
      };
      result.entries.push(record);
    });
  });
  return result;
}
