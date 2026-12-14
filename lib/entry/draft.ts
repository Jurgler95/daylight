import type { EntryDetails, EntryInput } from '@/db/repositories/entries';
import type { DateString } from '@/lib/dates';

/**
 * What the editor holds while it is open. Plain values only, so comparing it with the saved
 * entry tells whether closing would lose anything.
 */
export interface EntryDraft {
  date: DateString;
  time: string;
  mood_id: number | null;
  activity_ids: number[];
  /** scale id to value; a scale without a value is absent. */
  scales: Record<number, number>;
  note_title: string;
  note: string;
  /** Photo file names in display order; a picked photo is already in the photo folder. */
  photos: string[];
  /**
   * "Kept today?" for the experiments that ask on this day, by experiment id: only what changed
   * against the stored answers. True kept, false not kept (which ends the experiment with the save),
   * null takes a stored answer back. The answers belong to the day, so another day starts empty.
   */
  check_ins: Record<number, boolean | null>;
  /**
   * "Tag markieren" as set by hand in the editor, null while untouched. The mark belongs to the day,
   * so an untouched draft shows and keeps the day as it is in the database when saved (see
   * `useEntryEditor`); only a hand change is written over it. A draft kept on the device therefore
   * does not bring back a mark someone changed in another entry of the day meanwhile.
   */
  marked: boolean | null;
}

export function newDraft(date: DateString, time: string, moodId: number | null = null): EntryDraft {
  return { date, time, mood_id: moodId, activity_ids: [], scales: {}, note_title: '', note: '', photos: [], check_ins: {}, marked: null };
}

/**
 * Entries have no title any more; one from an older entry or a Daylio import is folded into the
 * first line of the note, so it stays visible and editable and is saved as note text.
 */
export function draftFromEntry(entry: EntryDetails): EntryDraft {
  const note = [entry.note_title, entry.note].filter((part) => part && part.trim() !== '').join('\n');
  return {
    date: entry.date as DateString,
    time: entry.time,
    mood_id: entry.mood_id,
    activity_ids: [...entry.activity_ids],
    scales: Object.fromEntries(entry.scales.map((scale) => [scale.scale_id, scale.value])),
    note_title: '',
    note,
    photos: [...entry.photos],
    check_ins: {},
    marked: null,
  };
}

/**
 * New entries on today get the current time. Earlier days get the reminder time (the latest one
 * when there are several), because that is when a day is usually written down, and "now" would sort
 * a late addition oddly into the past.
 */
export function defaultTime(date: DateString, today: DateString, nowTime: string, reminderTime: string): string {
  return date === today ? nowTime : reminderTime;
}

export function toggleId(list: readonly number[], id: number): number[] {
  return list.includes(id) ? list.filter((value) => value !== id) : [...list, id];
}

/** Sets or clears one scale value. */
export function setScale(scales: Readonly<Record<number, number>>, scaleId: number, value: number | null): Record<number, number> {
  const next = { ...scales };
  if (value === null) delete next[scaleId];
  else next[scaleId] = value;
  return next;
}

/**
 * A new entry moved to another day: the values carried over for the old day make way for the new
 * day's. A value the user changed or cleared stays as it is; only untouched carried values move.
 */
export function recarry(
  scales: Readonly<Record<number, number>>,
  before: Readonly<Record<number, number>>,
  after: Readonly<Record<number, number>>,
): Record<number, number> {
  const next = { ...scales };
  for (const key of Object.keys(before)) {
    const id = Number(key);
    if (next[id] === before[id]) delete next[id];
  }
  for (const key of Object.keys(after)) {
    const id = Number(key);
    const cleared = id in before && !(id in scales);
    if (!(id in next) && !cleared) next[id] = after[id]!;
  }
  return next;
}

function sameSet(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((value) => b.includes(value));
}

function sameScales(a: Readonly<Record<number, number>>, b: Readonly<Record<number, number>>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[Number(key)] === b[Number(key)]);
}

/** The answer the editor shows for an experiment: the change in the draft, else the stored one. */
export function checkInAnswer(checkIns: Readonly<Record<number, boolean | null>>, stored: ReadonlyMap<number, boolean>, id: number): boolean | null {
  return id in checkIns ? (checkIns[id] ?? null) : (stored.get(id) ?? null);
}

/**
 * A tap on Ja or Nein: picks the answer, or takes it back when it was the one shown. What equals the
 * stored answer again is no change any more, so it leaves the draft.
 */
export function tapCheckIn(
  checkIns: Readonly<Record<number, boolean | null>>,
  stored: ReadonlyMap<number, boolean>,
  id: number,
  kept: boolean,
): Record<number, boolean | null> {
  const next = { ...checkIns };
  const value = checkInAnswer(checkIns, stored, id) === kept ? null : kept;
  if (value === (stored.get(id) ?? null)) delete next[id];
  else next[id] = value;
  return next;
}

function sameCheckIns(a: Readonly<Record<number, boolean | null>>, b: Readonly<Record<number, boolean | null>>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Number(key) in b && a[Number(key)] === b[Number(key)]);
}

/** Text is compared trimmed, because that is how it is saved; activity order does not matter. */
export function sameDraft(a: EntryDraft, b: EntryDraft): boolean {
  return (
    a.date === b.date &&
    a.time === b.time &&
    a.mood_id === b.mood_id &&
    sameSet(a.activity_ids, b.activity_ids) &&
    sameScales(a.scales, b.scales) &&
    a.note_title.trim() === b.note_title.trim() &&
    a.note.trim() === b.note.trim() &&
    a.photos.length === b.photos.length &&
    a.photos.every((name, i) => b.photos[i] === name) &&
    sameCheckIns(a.check_ins, b.check_ins) &&
    a.marked === b.marked
  );
}

/** What the repository saves, or null while no mood is picked (the one required field). */
export function draftToInput(draft: EntryDraft): EntryInput | null {
  if (draft.mood_id === null) return null;
  return {
    date: draft.date,
    time: draft.time,
    mood_id: draft.mood_id,
    note_title: draft.note_title.trim() || null,
    note: draft.note.trim() || null,
    activity_ids: draft.activity_ids,
    scales: Object.entries(draft.scales).map(([scale_id, value]) => ({ scale_id: Number(scale_id), value })),
    photos: draft.photos,
  };
}

/** What "Werte übernehmen" reads from an earlier entry of the day. */
export interface ValueSource {
  time: string;
  activity_ids: readonly number[];
  scales: readonly { scale_id: number; value: number }[];
}

/**
 * "Werte von heute 14:30 übernehmen": the activities and scale values of an earlier entry of the
 * same day join the draft. Only what the editor can show (`activities`, `scales`: active ones),
 * and never a duration scale, whose values add up over the day and would count twice. It only
 * adds: activities already picked stay, and a scale the draft has a value for keeps it. Mood,
 * note and photos belong to the moment and stay as they are.
 */
export function takeOverValues(
  draft: EntryDraft,
  source: ValueSource,
  allowed: { activities: ReadonlySet<number>; scales: ReadonlySet<number> },
): EntryDraft {
  const activity_ids = [...draft.activity_ids];
  for (const id of source.activity_ids) if (allowed.activities.has(id) && !activity_ids.includes(id)) activity_ids.push(id);
  const scales = { ...draft.scales };
  for (const { scale_id, value } of source.scales) if (allowed.scales.has(scale_id) && scales[scale_id] === undefined) scales[scale_id] = value;
  return { ...draft, activity_ids, scales };
}

/**
 * The entry to take over from: the latest of the day (`entries` latest first) that brings any
 * value. A mood tapped in from a reminder at noon has none, so the full entry of the morning counts.
 */
export function pickValueSource<T extends ValueSource>(
  entries: readonly T[],
  allowed: { activities: ReadonlySet<number>; scales: ReadonlySet<number> },
): T | undefined {
  return entries.find(
    (entry) => entry.activity_ids.some((id) => allowed.activities.has(id)) || entry.scales.some(({ scale_id }) => allowed.scales.has(scale_id)),
  );
}

/** Whether taking over would change the draft; the button only shows while it would. */
export function canTakeOver(draft: EntryDraft, source: ValueSource, allowed: { activities: ReadonlySet<number>; scales: ReadonlySet<number> }): boolean {
  const next = takeOverValues(draft, source, allowed);
  return !sameSet(next.activity_ids, draft.activity_ids) || !sameScales(next.scales, draft.scales);
}
