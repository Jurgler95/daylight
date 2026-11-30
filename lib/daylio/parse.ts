import { z } from 'zod';

import { isDateString, type DateString } from '@/lib/dates';
import { fold } from '@/lib/search/fold';

import { CsvSyntaxError, parseCsv } from './csv';

/**
 * Daylio CSV to raw records. Pure: no database, no React. Every row is validated with zod before
 * anything else happens; bad rows are collected with line number and reason instead of aborting.
 */

export const DAYLIO_COLUMNS = ['full_date', 'date', 'weekday', 'time', 'mood', 'activities', 'scales', 'note_title', 'note'] as const;
const REQUIRED_COLUMNS = ['full_date', 'time', 'mood'] as const;

export const ACTIVITY_SEPARATOR = ' | ';

export interface RawScale {
  name: string;
  /** For a duration in minutes. */
  value: number;
  /** Digits after the point as written: "72.0" has one, so a number scale with whole values comes back as one. */
  decimals?: number;
  /** Where the file says what kind it is: "8:00" is a duration, "8/10" a rating. */
  kind?: 'rating' | 'duration';
  /** The top of the scale where the file names it ("8/10" has 10). */
  max?: number;
}

/** One Daylio row, cleaned up: 24h time, text notes, activity names in file order. */
export interface RawEntry {
  line: number;
  date: DateString;
  time: string;
  mood: string;
  activities: string[];
  scales: RawScale[];
  noteTitle: string | null;
  note: string | null;
  /** Photo file names (only a Daylio backup has any); the bytes are in `ParsedDaylio.photoFiles`. */
  photos: string[];
  /**
   * The group an activity came in, by folded name, where the file says so (Pixels). A hint for new
   * activities: the planner puts them there unless the preview picks another group.
   */
  activityGroups?: Readonly<Record<string, string>>;
}

/** `entry`: a record of a Daylio backup that does not have the expected fields. */
export type RowErrorCode = 'columns' | 'date' | 'time' | 'mood' | 'entry';
export interface RowError {
  line: number;
  code: RowErrorCode;
  /** The offending value, for display. */
  value: string;
}

/**
 * Not an error: the row imports, but not quite as written. `scales`: the column was not understood
 * (its format is unverified). `duplicateActivity`: a name appears twice in one row, which Daylio
 * allows for two activities of the same name in different groups; without groups in the CSV the
 * entry keeps it once. `photoMissing`: a backup entry names a photo the file does not contain.
 * `noMood`: a day with a note but no mood (Pixels), left out because every entry needs a mood.
 * `voiceMemo`: a backup entry has a voice memo, which Daylight cannot keep. `scaleMismatch`: a value
 * does not fit the stored scale of its name (a duration for a rating, a step outside its range).
 */
export interface RowWarning {
  line: number;
  code: 'scales' | 'duplicateActivity' | 'duplicateScale' | 'photoMissing' | 'noMood' | 'voiceMemo' | 'scaleMismatch';
  value: string;
}

export interface ParsedDaylio {
  entries: RawEntry[];
  errors: RowError[];
  warnings: RowWarning[];
  /** Photo bytes by file name, from a Daylio backup; absent for a CSV. */
  photoFiles?: ReadonlyMap<string, Uint8Array>;
  /** What `line` counts, for the preview: rows of a CSV, entries of a backup, days of a Pixels file. */
  unit?: 'row' | 'entry' | 'day';
}

export class DaylioFormatError extends Error {
  override readonly name = 'DaylioFormatError';
  constructor(
    readonly code: 'header' | 'syntax',
    readonly line: number,
  ) {
    super(code === 'header' ? 'Keine Daylio-Kopfzeile' : `CSV-Fehler in Zeile ${line}`);
  }
}

/** True when the first record looks like a Daylio export header. */
export function isDaylioHeader(fields: readonly string[]): boolean {
  const names = new Set(fields.map((field) => field.trim()));
  return REQUIRED_COLUMNS.every((column) => names.has(column)) && names.has('activities');
}

/** "21:35", "8:30 pm", "12:05 AM" to "HH:mm"; null when unreadable. */
export function parseTime(value: string): string | null {
  // "8:30 p.m." and "8.30 PM" as well: the export follows the phone's locale.
  const match = /^(\d{1,2})[:.](\d{2})\s*([ap])?\.?\s*(m\.?)?$/i.exec(value.trim());
  if (!match || Boolean(match[3]) !== Boolean(match[4])) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const suffix = match[3] ? `${match[3].toLowerCase()}m` : undefined;
  if (minutes > 59) return null;
  if (suffix) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (suffix === 'pm' ? 12 : 0);
  } else if (hours > 23) {
    return null;
  }
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00A0' };

/** `<br>` and the end of a paragraph to a line break, formatting tags away, HTML entities to characters. Empty text becomes null. */
/** Formatting the export writes into notes as HTML (bold, lists, paragraphs); the text stays, the tags go. */
const FORMATTING = /<\/?(?:b|i|u|s|em|strong|strike|del|span|font|p|div|ul|ol|li|h[1-6])(?:\s[^<>]*)?>/gi;
const BLOCK_END = /<\/(?:p|div|li|h[1-6])>/gi;

export function decodeNote(value: string): string | null {
  const text = value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(BLOCK_END, '\n')
    .replace(FORMATTING, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
      if (name[0] === '#') {
        const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
      }
      return ENTITIES[name.toLowerCase()] ?? whole;
    });
  return text === '' ? null : text;
}

/** Activity names in file order, each (folded) name once; `repeated` lists the ones dropped. */
export function splitActivities(value: string): { names: string[]; repeated: string[] } {
  const names: string[] = [];
  const repeated: string[] = [];
  const seen = new Set<string>();
  for (const part of value.split('|')) {
    const name = part.trim();
    if (name === '') continue;
    if (seen.has(fold(name))) repeated.push(name);
    else names.push(name);
    seen.add(fold(name));
  }
  return { names, repeated };
}

/** "72.5" or "72,5" to its value and the decimals as written. */
function numberOf(raw: string): Pick<RawScale, 'value' | 'decimals'> {
  const text = raw.replace(',', '.');
  const point = text.indexOf('.');
  return { value: Number(text), ...(point >= 0 ? { decimals: text.length - point - 1 } : {}) };
}

/**
 * One `Name: Wert` pair, in the three ways the export writes it: a plain number ("Gewicht: 72.5",
 * also Daylight's own CSV), a step of a scale ("Sleep Quality: 8/10 points", a text scale as
 * "Stress: High 4/5"), and a duration as hours and minutes ("Sleep Time: 7:30").
 */
export function parseScale(part: string): RawScale | null {
  const pair = /^\s*(.+?)\s*:\s*(.*?)\s*$/.exec(part);
  if (!pair) return null;
  const name = pair[1] as string;
  const rest = pair[2] as string;
  const plain = /^(-?\d+(?:[.,]\d+)?)$/.exec(rest);
  if (plain) return { name, ...numberOf(plain[1] as string) };
  const duration = /^(\d{1,3}):([0-5]\d)$/.exec(rest);
  if (duration) return { name, value: Number(duration[1]) * 60 + Number(duration[2]), kind: 'duration' };
  const step = /^(?:.*?\s)?(-?\d+(?:[.,]\d+)?)\s*\/\s*(\d+)(?:\s+\D.*)?$/.exec(rest);
  if (step && Number(step[2]) > 0) return { name, ...numberOf(step[1] as string), kind: 'rating', max: Number(step[2]) };
  return null;
}

/**
 * `Name: Wert` pairs separated by ` | `. Anything else is reported, not guessed. A scale named twice
 * (folded) keeps its last value; `repeated` lists the names of the values dropped.
 */
export function parseScales(value: string): { scales: RawScale[]; unreadable: boolean; repeated: string[] } {
  if (value.trim() === '') return { scales: [], unreadable: false, repeated: [] };
  const byName = new Map<string, RawScale>();
  const repeated: string[] = [];
  let unreadable = false;
  for (const part of value.split('|')) {
    const scale = parseScale(part);
    if (!scale) {
      unreadable = true;
      continue;
    }
    if (byName.has(fold(scale.name))) repeated.push(scale.name);
    byName.set(fold(scale.name), scale);
  }
  return { scales: [...byName.values()], unreadable, repeated };
}

const rowSchema = z.object({
  full_date: z.string().refine((value): boolean => isDateString(value), 'date'),
  time: z.string().refine((value): boolean => parseTime(value) !== null, 'time'),
  mood: z.string().trim().min(1, 'mood'),
  activities: z.string().default(''),
  scales: z.string().default(''),
  note_title: z.string().default(''),
  note: z.string().default(''),
});

/** Parses a whole Daylio export. Throws `DaylioFormatError` only for a missing header or broken quoting. */
export function parseDaylioCsv(text: string): ParsedDaylio {
  let records;
  try {
    records = parseCsv(text);
  } catch (error) {
    if (error instanceof CsvSyntaxError) throw new DaylioFormatError('syntax', error.line);
    throw error;
  }
  const [header, ...rows] = records;
  if (!header || !isDaylioHeader(header.fields)) throw new DaylioFormatError('header', 1);
  const columns = header.fields.map((field) => field.trim());

  const result: ParsedDaylio = { entries: [], errors: [], warnings: [] };
  for (const { line, fields } of rows) {
    if (fields.length !== columns.length) {
      result.errors.push({ line, code: 'columns', value: String(fields.length) });
      continue;
    }
    const raw = Object.fromEntries(columns.map((column, i) => [column, fields[i]]));
    const parsed = rowSchema.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const code = (issue?.message ?? 'date') as RowErrorCode;
      const field = code === 'date' ? 'full_date' : code;
      result.errors.push({ line, code, value: String(raw[field] ?? '') });
      continue;
    }
    const row = parsed.data;
    const { scales, unreadable, repeated } = parseScales(row.scales);
    if (unreadable) result.warnings.push({ line, code: 'scales', value: row.scales });
    for (const name of repeated) result.warnings.push({ line, code: 'duplicateScale', value: name });
    const activities = splitActivities(row.activities);
    for (const name of activities.repeated) result.warnings.push({ line, code: 'duplicateActivity', value: name });
    result.entries.push({
      line,
      date: row.full_date as DateString,
      time: parseTime(row.time) as string,
      mood: row.mood,
      activities: activities.names,
      scales,
      noteTitle: decodeNote(row.note_title),
      note: decodeNote(row.note),
      photos: [],
    });
  }
  return result;
}
