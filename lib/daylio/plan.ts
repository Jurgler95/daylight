import type { MoodLevel, ScaleKind } from '@/db/schema';
import type { DateString } from '@/lib/dates';
import { FALLBACK_ACTIVITY_ICON, type IconName } from '@/lib/icons';
import { fold } from '@/lib/search/fold';

import type { Language } from '@/lib/i18n/language';
import { DURATION_MAX_MINUTES } from '@/lib/scales/duration';
import { NUMBER_MAX_DECIMALS } from '@/lib/scales/number';

import { activityIdentity, defaultGroups, defaultMoods, knownActivity, knownActivityKey, knownMoodLevel, resolveGroupName, standardActivityKey, standardGroupKey } from './known';
import type { RawEntry, RawScale, RowWarning } from './parse';

/**
 * Pure import planning: from raw records and what the database already holds, work out which
 * moods, groups, activities and scales are new, which entries would be added and which are
 * already there. No database access; `apply.ts` carries the plan out.
 */

/** The slice of the database the planner needs. */
export interface Catalog {
  moods: readonly { id: number; label: string; level: number; sort_order: number; archived: boolean }[];
  groups: readonly { id: number; name: string }[];
  /** In display order (group order, then order inside the group). */
  activities: readonly { id: number; group_id: number; name: string }[];
  scales: readonly { id: number; name: string; kind: ScaleKind; min: number; max: number }[];
  /** `entryKey` of the entries already stored, with how many entries share it. */
  entryKeys: ReadonlyMap<string, number>;
  /** Photo file names already stored, so a second import of the same backup brings none twice. */
  photoNames: ReadonlySet<string>;
}

/** What the user picked in the import preview, keyed by folded name. */
export interface ImportChoices {
  moodLevels?: Readonly<Record<string, MoodLevel>>;
  activityGroups?: Readonly<Record<string, string>>;
}

export interface PlannedMood {
  key: string;
  label: string;
  level: MoodLevel;
  /** Existing mood the name resolves to, or null when a new one is created. */
  existingId: number | null;
  /** True when the level is a guess nobody confirmed (unknown custom name). */
  needsChoice: boolean;
  count: number;
}

export interface PlannedActivity {
  key: string;
  name: string;
  existingId: number | null;
  group: string;
  icon: IconName;
  /** Position in the order the file implies, used as sort order for new activities. */
  rank: number;
  count: number;
}

export interface ImportPlan {
  from: DateString | null;
  to: DateString | null;
  /** Valid records in the file. */
  entryCount: number;
  moods: PlannedMood[];
  activities: PlannedActivity[];
  /** Groups that have to be created, in the order they are first needed. */
  newGroups: string[];
  /** Scales to create, with a range wide enough for every value in the file (at least 0 to 10). */
  /** A scale whose values carry decimals becomes a number scale, the others ratings over the range seen. */
  newScales: { name: string; min: number; max: number; kind: ScaleKind; decimals: number }[];
  /** Records that would be added, file order. */
  entries: { raw: RawEntry; key: string }[];
  /** Records already stored. Rows repeated inside the file are all kept, as often as the file has them. */
  duplicates: number;
  /** Photos in the file, and how many of them are not stored yet (they also go to existing entries). */
  photos: number;
  newPhotos: number;
  /** Values that do not fit the stored scale of their name; left out, said in the preview. */
  warnings: RowWarning[];
}

/**
 * Whether a value from the file fits a scale: a duration only into a duration (at most a day), a
 * step of a rating only into a rating or number scale, within a rating's range and with its top. A plain number fits
 * a duration as minutes, the way Daylight's own CSV writes it.
 */
export function scaleFits(scale: { kind: ScaleKind; min: number; max: number }, value: RawScale): boolean {
  const whole = Math.round(value.value);
  if (scale.kind === 'duration') return value.kind !== 'rating' && whole >= 0 && whole <= DURATION_MAX_MINUTES;
  if (value.kind === 'duration') return false;
  // "4/10" on a scale up to 5 is no 4 of 5: a stated top has to match the scale's.
  if (scale.kind === 'rating') return whole >= scale.min && whole <= scale.max && (value.max === undefined || value.max === scale.max);
  return Number.isFinite(value.value);
}

/** Default level for a mood name nobody recognises, until the user picks one. */
export const UNKNOWN_MOOD_LEVEL: MoodLevel = 3;

/** What `entryKey` compares; activities by name, in any order. */
export interface KeyedEntry {
  date: string;
  time: string;
  level: number;
  noteTitle: string | null;
  note: string | null;
  activities: readonly string[];
}

/**
 * An entry counts as already there when date, time, mood level, note title, note and activities all
 * match. A standard activity matches in any language ("Happy" is "Glücklich", `activityIdentity`).
 */
export function entryKey({ date, time, level, noteTitle, note, activities }: KeyedEntry): string {
  const names = [...new Set(activities.map(activityIdentity))].sort().join('\u0002');
  return [date, time, level, noteTitle ?? '', note ?? '', names].join('\u0001');
}

/** `entryKey` of a record from the file, once its mood has a level. */
export function recordKey(record: RawEntry, level: number): string {
  return entryKey({ date: record.date, time: record.time, level, noteTitle: record.noteTitle, note: record.note, activities: record.activities });
}

/** Counts how many entries share each key, for `Catalog.entryKeys`. */
export function countKeys(keys: Iterable<string>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
}

/**
 * True when `key` matches a stored entry not matched yet, and uses that one up. Re-importing a file
 * finds every row again, while two equal rows in one file still become two entries.
 */
export function takeKey(stored: Map<string, number>, key: string): boolean {
  const left = stored.get(key) ?? 0;
  if (left === 0) return false;
  stored.set(key, left - 1);
  return true;
}

/**
 * The catalog a replace import plans against: the journal cleared and only the standard moods and
 * groups of `language` back, as the replace import in `apply.ts` leaves it. Ids are placeholders, for the preview only.
 */
export function defaultsCatalog(language?: Language): Catalog {
  return {
    moods: defaultMoods(language).map((mood, index) => ({ id: index + 1, label: mood.label, level: mood.level, sort_order: index, archived: false })),
    groups: defaultGroups(language).map((name, index) => ({ id: index + 1, name })),
    activities: [],
    scales: [],
    entryKeys: new Map(),
    photoNames: new Set(),
  };
}

/**
 * The order the file implies for its activities. Daylio writes them in its own group and sort
 * order, so each row is a chain of "comes before" hints; a topological sort merges them, ties
 * and contradictions fall back to first appearance.
 */
export function fileOrder(lists: readonly (readonly string[])[]): string[] {
  const firstSeen = new Map<string, number>();
  for (const list of lists) for (const key of list) if (!firstSeen.has(key)) firstSeen.set(key, firstSeen.size);
  const after = new Map<string, Set<string>>([...firstSeen.keys()].map((key) => [key, new Set<string>()]));
  const incoming = new Map<string, number>([...firstSeen.keys()].map((key) => [key, 0]));
  for (const list of lists) {
    for (let i = 0; i + 1 < list.length; i++) {
      const [from, to] = [list[i] as string, list[i + 1] as string];
      const edges = after.get(from);
      if (from === to || !edges || edges.has(to)) continue;
      edges.add(to);
      incoming.set(to, (incoming.get(to) ?? 0) + 1);
    }
  }
  const remaining = new Set(firstSeen.keys());
  const byFirstSeen = (a: string, b: string) => (firstSeen.get(a) ?? 0) - (firstSeen.get(b) ?? 0);
  const order: string[] = [];
  while (remaining.size) {
    const candidates = [...remaining].sort(byFirstSeen);
    const next = candidates.find((key) => (incoming.get(key) ?? 0) === 0) ?? (candidates[0] as string);
    remaining.delete(next);
    order.push(next);
    for (const target of after.get(next) ?? []) incoming.set(target, (incoming.get(target) ?? 0) - 1);
  }
  return order;
}

function resolveMood(label: string, catalog: Catalog, choices: ImportChoices): Omit<PlannedMood, 'count'> {
  const key = fold(label);
  const moods = [...catalog.moods].sort((a, b) => Number(a.archived) - Number(b.archived) || a.sort_order - b.sort_order);
  const same = moods.find((mood) => fold(mood.label) === key);
  if (same) return { key, label, level: same.level as MoodLevel, existingId: same.id, needsChoice: false };
  const known = knownMoodLevel(label);
  const chosen = choices.moodLevels?.[key];
  // A standard name from the other language ("rad") lands on the mood of that level ("Super").
  const alias = known !== null && chosen === undefined ? moods.find((mood) => mood.level === known && !mood.archived) : undefined;
  if (alias) return { key, label, level: known as MoodLevel, existingId: alias.id, needsChoice: false };
  return { key, label, level: chosen ?? known ?? UNKNOWN_MOOD_LEVEL, existingId: null, needsChoice: chosen === undefined && known === null };
}

/** The stored standard activity a standard name stands for in another language ("happy" for "Glücklich" in "Gefühle"). */
function standardTwin(name: string, catalog: Catalog): Catalog['activities'][number] | undefined {
  const known = knownActivityKey(name);
  if (!known) return undefined;
  const groups = new Set(catalog.groups.filter((group) => standardGroupKey(group.name) === known.group).map((group) => group.id));
  return catalog.activities.find((activity) => groups.has(activity.group_id) && standardActivityKey(activity.name, known.group) === known.key);
}

/**
 * The group a file names for a new activity, as this journal calls it: an existing group of that
 * name or the standard group it stands for ("Emotions" is "Gefühle"). `fresh` is the name of a group
 * that is neither, created only for activities Daylight does not know, so a known one ("Sport")
 * stays in its standard group while "Töpfern" keeps the file's "Hobbys" instead of "Importiert".
 */
function hintedGroup(hint: string | undefined, catalog: Catalog): { known: string | null; fresh: string | null } {
  const name = hint?.trim();
  if (!name) return { known: null, fresh: null };
  const existing = catalog.groups.find((group) => fold(group.name) === fold(name));
  if (existing) return { known: existing.name, fresh: null };
  const standard = standardGroupKey(name);
  return standard ? { known: resolveGroupName(standard, catalog.groups.map((group) => group.name)), fresh: null } : { known: null, fresh: name };
}

function resolveActivity(name: string, catalog: Catalog, choices: ImportChoices, hint?: string): Omit<PlannedActivity, 'count' | 'rank'> {
  const key = fold(name);
  const groupNames = catalog.groups.map((group) => group.name);
  const existing = catalog.activities.find((activity) => fold(activity.name) === key) ?? standardTwin(name, catalog);
  if (existing) {
    const group = catalog.groups.find((g) => g.id === existing.group_id)?.name ?? resolveGroupName('imported', groupNames);
    return { key, name, existingId: existing.id, group, icon: FALLBACK_ACTIVITY_ICON };
  }
  const known = knownActivity(name);
  const chosen = choices.activityGroups?.[key];
  // "happy" goes to "Gefühle" or "Emotions", whichever of the two this journal has.
  const hinted = hintedGroup(hint, catalog);
  const group = chosen ?? hinted.known ?? (known ? resolveGroupName(known.group, groupNames) : null) ?? hinted.fresh ?? resolveGroupName('imported', groupNames);
  return { key, name, existingId: null, group, icon: known?.icon ?? FALLBACK_ACTIVITY_ICON };
}

export function buildImportPlan(records: readonly RawEntry[], catalog: Catalog, choices: ImportChoices = {}): ImportPlan {
  const moods = new Map<string, PlannedMood>();
  const activities = new Map<string, Omit<PlannedActivity, 'rank'>>();
  const scaleRanges = new Map<string, { name: string; min: number; max: number; decimals: number; duration: boolean; stated: boolean }>();
  for (const record of records) {
    const moodKey = fold(record.mood);
    const mood = moods.get(moodKey) ?? { ...resolveMood(record.mood, catalog, choices), count: 0 };
    mood.count++;
    moods.set(moodKey, mood);
    for (const name of record.activities) {
      const key = fold(name);
      const activity = activities.get(key) ?? { ...resolveActivity(name, catalog, choices, record.activityGroups?.[key]), count: 0 };
      activity.count++;
      activities.set(key, activity);
    }
    for (const scale of record.scales) {
      // A scale whose top the file states ("8/10") runs from 1 to that top, lower only if a value is;
      // the others from 0 to at least 10.
      const stated = scale.max !== undefined;
      const range = scaleRanges.get(fold(scale.name)) ?? { name: scale.name, min: stated ? 1 : 0, max: stated ? (scale.max as number) : 10, decimals: 0, duration: false, stated };
      scaleRanges.set(fold(scale.name), {
        ...range,
        min: Math.min(range.min, scale.value),
        max: Math.max(range.max, scale.value, scale.max ?? range.max),
        decimals: Math.max(range.decimals, scale.decimals ?? 0),
        duration: range.duration || scale.kind === 'duration',
      });
    }
  }

  const order = fileOrder(records.map((record) => record.activities.map(fold)));
  const planned = order.flatMap((key, rank) => {
    const activity = activities.get(key);
    return activity ? [{ ...activity, rank }] : [];
  });

  const knownGroups = new Set(catalog.groups.map((group) => fold(group.name)));
  const newGroups: string[] = [];
  for (const activity of planned) {
    if (activity.existingId !== null || knownGroups.has(fold(activity.group))) continue;
    knownGroups.add(fold(activity.group));
    newGroups.push(activity.group);
  }

  const stored = new Map(catalog.entryKeys);
  const toAdd: ImportPlan['entries'] = [];
  let duplicates = 0;
  for (const record of records) {
    const level = moods.get(fold(record.mood))?.level ?? UNKNOWN_MOOD_LEVEL;
    const key = recordKey(record, level);
    if (takeKey(stored, key)) duplicates++;
    else toAdd.push({ raw: record, key });
  }

  // A value for a scale that is already there has to fit it; a new scale is made to fit its values.
  const storedScales = new Map(catalog.scales.map((scale) => [fold(scale.name), scale]));
  const warnings: RowWarning[] = [];
  for (const { raw } of toAdd) {
    for (const scale of raw.scales) {
      const stored = storedScales.get(fold(scale.name));
      if (stored && !scaleFits(stored, scale)) warnings.push({ line: raw.line, code: 'scaleMismatch', value: scale.name });
    }
  }

  const photoNames = records.flatMap((record) => record.photos);
  const dates = records.map((record) => record.date).sort();
  const existingScales = new Set(catalog.scales.map((scale) => fold(scale.name)));
  return {
    from: dates[0] ?? null,
    to: dates[dates.length - 1] ?? null,
    entryCount: records.length,
    moods: [...moods.values()],
    activities: planned,
    newGroups,
    newScales: [...scaleRanges]
      .filter(([key]) => !existingScales.has(key))
      .map(([, { name, min, max, decimals, duration }]) =>
        duration
          ? { name, min: 0, max: 0, kind: 'duration' as const, decimals: 0 }
          : decimals > 0
            ? { name, min: 0, max: 0, kind: 'number' as const, decimals: Math.min(decimals, NUMBER_MAX_DECIMALS) }
            : { name, min, max: Math.max(max, min + 1), kind: 'rating' as const, decimals: 0 },
      ),
    entries: toAdd,
    duplicates,
    photos: photoNames.length,
    newPhotos: new Set(photoNames.filter((name) => !catalog.photoNames.has(name))).size,
    warnings,
  };
}
