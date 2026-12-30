import { eq } from 'drizzle-orm';

import { chunked } from '@/db/chunks';
import { readCapsuleRows } from '@/db/repositories/capsules';
import { addPhotos } from '@/db/repositories/photos';
import {
  activities,
  activityGroups,
  entries,
  entryActivities,
  entryScales,
  experimentDays,
  experiments,
  hiddenWords,
  markedDays,
  moods,
  plannedActivities,
  scales,
  summaryHiddenDays,
  timeCapsuleItems,
  timeCapsulePhotos,
  timeCapsules,
  turningPoints,
} from '@/db/schema';
import type { Database } from '@/db/types';
import { matchCapsules } from '@/lib/capsules/match';
import { MAX_CAPSULE_PHOTOS } from '@/lib/capsules/rules';
import { today as todayDate, type DateString } from '@/lib/dates';
import { entryIdsByKey, readCatalog, storedEntryKeys } from '@/lib/daylio/apply';
import { guessJournalLanguage, isStandardMood, standardActivityKey, standardGroupKey, standardLanguages } from '@/lib/daylio/known';
import type { Language } from '@/lib/i18n/language';
import type { Catalog } from '@/lib/daylio/plan';
import { countKeys, entryKey, takeKey } from '@/lib/daylio/plan';
import { experimentKey, type ExperimentSpan } from '@/lib/experiments/rules';
import { fold } from '@/lib/search/fold';
import { onEntryDays, roomInYear } from '@/lib/turning/rules';

import { experimentRows } from './experiments';
import type { ExportPayload } from './schema';

/**
 * Merge side of the JSON import. Rows are matched by meaning, not by id: groups by folded name,
 * scales by folded name and kind, moods by folded label and level, activities by group and folded name,
 * and what the app brought (standard moods, groups and activities) by its slot in any language, entries by
 * date, time, mood level, note title, note and activity names (`entryKey`). A mood whose level was changed
 * after the backup is found by its name (`movedMoods`). Unmatched rows are added with fresh ids; settings stay as they are.
 */

/** Active rows first, then in list order: a standard name finds the row the editor shows. */
function shownFirst<T extends { archived: boolean; sort_order: number; id: number }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => Number(a.archived) - Number(b.archived) || a.sort_order - b.sort_order || a.id - b.id);
}

/**
 * The languages whose standard names count for this backup: German, English, the app's language and
 * the one the backup looks like it was made in (`guessJournalLanguage`). Shared with `tidyStandards`
 * after the import, so both agree on what is standard.
 */
export function payloadLanguages(payload: Pick<ExportPayload, 'moods' | 'activity_groups'>): Language[] {
  return standardLanguages(undefined, [guessJournalLanguage(payload.moods, payload.activity_groups)]);
}

/**
 * A standard mood (the app's name for its level in one of `languages`) is the standard mood of that
 * level here, so "Gut" from a German backup lands on "Good". A mood of the user's own needs name and level.
 */
function matchMood<T extends { id: number; label: string; level: number; archived: boolean; sort_order: number }>(
  stored: readonly T[],
  mood: { label: string; level: number },
  languages: readonly Language[],
): T | undefined {
  const same = stored.find((m) => fold(m.label) === fold(mood.label) && m.level === mood.level);
  if (same || !isStandardMood(mood.label, mood.level, languages)) return same;
  return shownFirst(stored).find((m) => m.level === mood.level && isStandardMood(m.label, m.level, languages));
}

/**
 * Moods of the backup that are here on another level, since the level was changed after the backup:
 * payload id to stored id. The name has to be unambiguous, and at least one entry of the mood has to
 * be here already. Without one it may just as well be another journal's mood of the same name, which
 * stays apart; adding it doubles nothing then. A mood the backup has no entries for simply counts as moved.
 */
function movedMoods(
  db: Database,
  payload: ExportPayload,
  stored: Catalog['moods'],
  matched: ReadonlyMap<number, number | null>,
  keyOf: (entry: ExportPayload['entries'][number]) => string,
  languages: readonly Language[],
): Map<number, number> {
  const taken = new Set(matched.values());
  const candidates: { from: ExportPayload['moods'][number]; to: number }[] = [];
  for (const mood of payload.moods) {
    if (matched.get(mood.id) !== null) continue;
    const standard = isStandardMood(mood.label, mood.level, languages);
    const named = stored.filter((m) => fold(m.label) === fold(mood.label) || (standard && isStandardMood(m.label, mood.level, languages)));
    const [only] = named;
    if (only && named.length === 1 && !taken.has(only.id)) candidates.push({ from: mood, to: only.id });
  }
  // Two moods of the backup on one here: no telling which of them it was.
  const clear = candidates.filter(({ to }) => candidates.filter((other) => other.to === to).length === 1);
  if (clear.length === 0) return new Map();
  const keys = new Set(storedEntryKeys(db, new Map(clear.map(({ from, to }) => [to, from.level]))).map((entry) => `${entry.moodId} ${entry.key}`));
  return new Map(
    clear
      .filter(({ from, to }) => {
        const own = payload.entries.filter((entry) => entry.mood_id === from.id);
        return own.length === 0 || own.some((entry) => keys.has(`${to} ${keyOf(entry)}`));
      })
      .map(({ from, to }) => [from.id, to]),
  );
}

/** By folded name, and a standard group by its slot in one of `languages` ("Schlaf" is "Sleep"). */
function matchGroup<T extends { id: number; name: string }>(stored: readonly T[], name: string, languages: readonly Language[]): T | undefined {
  const same = stored.find((g) => fold(g.name) === fold(name));
  const key = standardGroupKey(name, languages);
  if (same || key === null) return same;
  return stored.find((g) => standardGroupKey(g.name, languages) === key);
}

/** By folded name inside the group, and a standard activity of a standard group by its slot ("Müde" is "Tired"). */
function matchActivity<T extends { group_id: number; name: string }>(
  inGroup: readonly T[],
  storedGroup: { name: string } | undefined,
  name: string,
  payloadGroup: string,
  languages: readonly Language[],
): T | undefined {
  const same = inGroup.find((a) => fold(a.name) === fold(name));
  const groupKey = standardGroupKey(payloadGroup, languages);
  const slot = standardActivityKey(name, groupKey, languages);
  if (same || slot === null) return same;
  if (!storedGroup || standardGroupKey(storedGroup.name, languages) !== groupKey) return undefined;
  return inGroup.find((a) => standardActivityKey(a.name, groupKey, languages) === slot);
}

export interface Matches {
  /** Payload id to existing id, or null when the row is new. */
  moods: Map<number, number | null>;
  groups: Map<number, number | null>;
  activities: Map<number, number | null>;
  scales: Map<number, number | null>;
  /** Stored moods whose level changed after the backup, by id, with the level the backup knows them by. */
  formerLevels: Map<number, number>;
  /** Payload entries to add, in payload order. */
  newEntries: ExportPayload['entries'];
  duplicates: number;
}

export function matchPayload(db: Database, payload: ExportPayload): Matches {
  const catalog = readCatalog(db);
  const languages = payloadLanguages(payload);
  const groups = new Map(payload.activity_groups.map((group) => [group.id, matchGroup(catalog.groups, group.name, languages)?.id ?? null]));
  const moodMatches = new Map(payload.moods.map((mood) => [mood.id, matchMood(catalog.moods, mood, languages)?.id ?? null]));
  const payloadGroups = new Map(payload.activity_groups.map((group) => [group.id, group.name]));
  const activityMatches = new Map(
    payload.activities.map((activity) => {
      const groupId = groups.get(activity.group_id) ?? null;
      const match =
        groupId === null
          ? undefined
          : matchActivity(
              catalog.activities.filter((a) => a.group_id === groupId),
              catalog.groups.find((g) => g.id === groupId),
              activity.name,
              payloadGroups.get(activity.group_id) ?? '',
              languages,
            );
      return [activity.id, match?.id ?? null];
    }),
  );
  // A duration never takes the place of a rating of the same name, or minutes would land on a 1 to 5 scale.
  const scaleMatches = new Map(
    payload.scales.map((scale) => [scale.id, catalog.scales.find((s) => fold(s.name) === fold(scale.name) && s.kind === scale.kind)?.id ?? null]),
  );

  const keyOf = payloadKeys(payload);
  const levels = new Map(payload.moods.map((mood) => [mood.id, mood.level]));
  const formerLevels = new Map<number, number>();
  for (const [from, to] of movedMoods(db, payload, catalog.moods, moodMatches, keyOf, languages)) {
    moodMatches.set(from, to);
    formerLevels.set(to, levels.get(from) as number);
  }
  // Entries here are compared as they were when the backup was made, so the comparison stays as strict as ever.
  const stored = formerLevels.size > 0 ? countKeys(storedEntryKeys(db, formerLevels).map((entry) => entry.key)) : new Map(catalog.entryKeys);
  const newEntries: ExportPayload['entries'] = [];
  let duplicates = 0;
  for (const entry of payload.entries) {
    if (takeKey(stored, keyOf(entry))) duplicates++;
    else newEntries.push(entry);
  }
  return { moods: moodMatches, groups, activities: activityMatches, scales: scaleMatches, formerLevels, newEntries, duplicates };
}

/** `entryKey` of a payload entry, with its mood level and activity names looked up in the payload. */
function payloadKeys(payload: ExportPayload): (entry: ExportPayload['entries'][number]) => string {
  const levels = new Map(payload.moods.map((mood) => [mood.id, mood.level]));
  const names = new Map(payload.activities.map((activity) => [activity.id, activity.name]));
  const activityNames = new Map<number, string[]>();
  for (const link of payload.entry_activities) {
    const name = names.get(link.activity_id) ?? '';
    const list = activityNames.get(link.entry_id);
    if (list) list.push(name);
    else activityNames.set(link.entry_id, [name]);
  }
  return (entry) =>
    entryKey({
      date: entry.date,
      time: entry.time,
      level: levels.get(entry.mood_id) ?? 0,
      noteTitle: entry.note_title,
      note: entry.note,
      activities: activityNames.get(entry.id) ?? [],
    });
}

/**
 * Photos go to the new entry, or to the stored entry the payload entry matched, so merging a
 * backup into a journal that already has its entries (say from a CSV) still brings the photos.
 */
function attachPhotos(tx: Database, payload: ExportPayload, entryIds: ReadonlyMap<number, number>, formerLevels: ReadonlyMap<number, number>): void {
  if (payload.entry_photos.length === 0) return;
  const stored = entryIdsByKey(tx, formerLevels);
  const keyOf = payloadKeys(payload);
  const byEntry = new Map(payload.entries.map((entry) => [entry.id, entry]));
  const photos = [...payload.entry_photos].sort((a, b) => a.entry_id - b.entry_id || a.sort_order - b.sort_order);
  for (const photo of photos) {
    const entry = byEntry.get(photo.entry_id);
    const target = entryIds.get(photo.entry_id) ?? (entry ? stored.get(keyOf(entry)) : undefined);
    if (target !== undefined) addPhotos(tx, target, [photo.file_name]);
  }
}

/** Next free position at the end of a list. */
function nextOrder(rows: readonly { sort_order: number }[]): number {
  return rows.reduce((max, row) => Math.max(max, row.sort_order), -1) + 1;
}

/** Adds what is missing. Expects to run inside a transaction. */
export function mergeImport(tx: Database, payload: ExportPayload, today: DateString = todayDate()): { added: number; duplicates: number } {
  const matches = matchPayload(tx, payload);
  const resolve = <T extends { id: number; sort_order: number }>(
    rows: readonly T[],
    found: Map<number, number | null>,
    existing: readonly { sort_order: number }[],
    insert: (row: Omit<T, 'id'>) => number,
  ) => {
    const ids = new Map<number, number>();
    let order = nextOrder(existing);
    for (const row of [...rows].sort((a, b) => a.sort_order - b.sort_order)) {
      const { id, ...rest } = row;
      ids.set(id, found.get(id) ?? insert({ ...rest, sort_order: order++ }));
    }
    return ids;
  };

  const groupIds = resolve(payload.activity_groups, matches.groups, tx.select().from(activityGroups).all(), (row) =>
    tx.insert(activityGroups).values(row).returning({ id: activityGroups.id }).get().id,
  );
  const moodIds = resolve(payload.moods, matches.moods, tx.select().from(moods).all(), (row) =>
    tx.insert(moods).values(row).returning({ id: moods.id }).get().id,
  );
  const scaleIds = resolve(payload.scales, matches.scales, tx.select().from(scales).all(), (row) =>
    tx.insert(scales).values(row).returning({ id: scales.id }).get().id,
  );
  const existingActivities = tx.select().from(activities).all();
  const storedGroups = tx.select().from(activityGroups).all();
  const payloadGroups = new Map(payload.activity_groups.map((group) => [group.id, group.name]));
  const languages = payloadLanguages(payload);
  const activityIds = new Map<number, number>();
  for (const activity of [...payload.activities].sort((a, b) => a.sort_order - b.sort_order)) {
    const { id, ...rest } = activity;
    const groupId = groupIds.get(activity.group_id) as number;
    // Two groups of the backup ("Work" and "Arbeit") can land in one group here, so an activity may
    // meet one this merge just added; inserting it again would break the unique group and name.
    const found =
      matches.activities.get(id) ??
      matchActivity(
        existingActivities.filter((a) => a.group_id === groupId),
        storedGroups.find((g) => g.id === groupId),
        activity.name,
        payloadGroups.get(activity.group_id) ?? '',
        languages,
      )?.id ??
      null;
    const order = nextOrder(existingActivities.filter((a) => a.group_id === groupId));
    const created = found ?? tx.insert(activities).values({ ...rest, group_id: groupId, sort_order: order }).returning().get();
    if (typeof created !== 'number') existingActivities.push(created);
    activityIds.set(id, typeof created === 'number' ? created : created.id);
  }

  const entryIds = new Map<number, number>();
  for (const entry of matches.newEntries) {
    const { id, ...rest } = entry;
    const inserted = tx.insert(entries).values({ ...rest, mood_id: moodIds.get(entry.mood_id) as number }).returning({ id: entries.id }).get();
    entryIds.set(id, inserted.id);
  }
  const links = payload.entry_activities.flatMap((link) => {
    const entryId = entryIds.get(link.entry_id);
    return entryId === undefined ? [] : [{ entry_id: entryId, activity_id: activityIds.get(link.activity_id) as number }];
  });
  for (const chunk of chunked(links)) tx.insert(entryActivities).values(chunk).onConflictDoNothing().run();
  const values = payload.entry_scales.flatMap((value) => {
    const entryId = entryIds.get(value.entry_id);
    return entryId === undefined ? [] : [{ entry_id: entryId, scale_id: scaleIds.get(value.scale_id) as number, value: value.value }];
  });
  for (const chunk of chunked(values)) tx.insert(entryScales).values(chunk).onConflictDoNothing().run();
  const plans = payload.planned_activities.map((plan) => ({ date: plan.date, activity_id: activityIds.get(plan.activity_id) as number }));
  for (const chunk of chunked(plans)) tx.insert(plannedActivities).values(chunk).onConflictDoNothing().run();
  attachPhotos(tx, payload, entryIds, matches.formerLevels);
  mergeTurningPoints(tx, payload);
  mergeExperiments(tx, payload, today);
  mergeSummaryHiddenDays(tx, payload);
  mergeHiddenWords(tx, payload);
  mergeMarkedDays(tx, payload);
  mergeCapsules(tx, payload);

  return { added: matches.newEntries.length, duplicates: matches.duplicates };
}

/**
 * A turning point on a day that already has one stays as it is here. One that would push its year
 * past the cap is left out, so a merge never ends with more than the app would let anyone set.
 */
function mergeTurningPoints(tx: Database, payload: ExportPayload): void {
  const dates = tx.select({ date: turningPoints.date }).from(turningPoints).all().map((row) => row.date);
  for (const point of onEntryDays(payload.turning_points ?? [], payload.entries)) {
    if (dates.includes(point.date) || roomInYear(dates, point.date) === 0) continue;
    tx.insert(turningPoints).values(point).run();
    dates.push(point.date);
  }
}

/**
 * An experiment with the same folded title and exactly the same start is already here: it stays as
 * it is and only gets the "yes" answers it lacks, within its own span here. An answer after its end
 * would otherwise read as the "no" that ended it, and a "no" inside its span would stand there
 * without ending it. New ones get fresh ids and their answers follow; they
 * count as seen once their end lies before `today`, so merging an old backup brings no cards to
 * "Heute", while one that still runs or is planned gets its card when it is over.
 */
function mergeExperiments(tx: Database, payload: ExportPayload, today: DateString): void {
  if (!payload.experiments?.length) return;
  const here = tx.select().from(experiments).all();
  const stored = new Map(here.map((row) => [experimentKey(row), row.id]));
  /** The span of each experiment that was already here, by its id. */
  const spans = new Map<number, ExperimentSpan>(here.map((row) => [row.id, row]));
  const ids = new Map<number, number>();
  for (const experiment of experimentRows(payload)) {
    const key = experimentKey(experiment);
    const existing = stored.get(key);
    if (existing !== undefined) {
      ids.set(experiment.id, existing);
      continue;
    }
    const { id, ...rest } = experiment;
    const inserted = tx
      .insert(experiments)
      .values({ ...rest, result_seen: experiment.end_date < today })
      .returning({ id: experiments.id })
      .get();
    stored.set(key, inserted.id);
    ids.set(id, inserted.id);
  }
  const answers = (payload.experiment_days ?? []).flatMap((answer) => {
    const experimentId = ids.get(answer.experiment_id);
    if (experimentId === undefined) return [];
    const span = spans.get(experimentId);
    // A "no" would end it, which only the editor does after asking; so an existing one takes only a "yes".
    if (span && (!answer.kept || answer.date < span.start_date || answer.date > span.end_date)) return [];
    return [{ ...answer, experiment_id: experimentId }];
  });
  for (const chunk of chunked(answers)) tx.insert(experimentDays).values(chunk).onConflictDoNothing().run();
}

/** Days hidden here or in the backup stay hidden: both lists together. */
function mergeSummaryHiddenDays(tx: Database, payload: ExportPayload): void {
  for (const chunk of chunked(payload.summary_hidden_days ?? [])) tx.insert(summaryHiddenDays).values(chunk).onConflictDoNothing().run();
}

/** Words hidden here or in the backup stay hidden; a word hidden on both keeps the spelling it has here. */
function mergeHiddenWords(tx: Database, payload: ExportPayload): void {
  for (const chunk of chunked(payload.hidden_words ?? [])) tx.insert(hiddenWords).values(chunk).onConflictDoNothing().run();
}

/**
 * Days marked here or in the backup stay marked. Only days that have an entry after the merge: a
 * mark of the backup on a day whose entries were all left out as duplicates still lands, since the
 * day has the entries here.
 */
function mergeMarkedDays(tx: Database, payload: ExportPayload): void {
  const days = new Set(tx.select({ date: entries.date }).from(entries).all().map((row) => row.date));
  const marks = (payload.marked_days ?? []).filter((day) => days.has(day.date));
  for (const chunk of chunked(marks)) tx.insert(markedDays).values(chunk).onConflictDoNothing().run();
}

type PayloadCapsule = NonNullable<ExportPayload['time_capsules']>[number];

/** Writes letters with their ids. The links between them follow once all are there: one can point to a letter of a later chunk. */
export function insertCapsules(tx: Database, rows: readonly PayloadCapsule[]): void {
  for (const chunk of chunked(rows.map((row) => ({ ...row, reply_to: null })))) tx.insert(timeCapsules).values(chunk).run();
  for (const { id, reply_to } of rows) if (reply_to !== null) tx.update(timeCapsules).set({ reply_to }).where(eq(timeCapsules.id, id)).run();
}

/**
 * A letter with the same text and the same two days is already here (`matchCapsules`). Of the two the
 * further one wins: opened over sealed, put away over not, an answer over none; where both say
 * something, this device does. Missing predictions, questions and photos (up to the app's limit) are
 * added, so nothing a backup holds is lost. New letters get fresh ids, their links follow. The
 * timestamps of the letters stay what they were in either journal, so an undo does not count the
 * merge itself as a change (`capsulesChangedSince`).
 */
function mergeCapsules(tx: Database, payload: ExportPayload): void {
  const incoming = payload.time_capsules ?? [];
  if (incoming.length === 0) return;
  const here = readCapsuleRows(tx);
  const matches = matchCapsules(here.capsules, incoming);
  const byCapsule = <T extends { capsule_id: number; sort_order: number }>(rows: readonly T[]) => {
    const groups = new Map<number, T[]>();
    for (const row of rows) {
      const own = groups.get(row.capsule_id);
      if (own) own.push(row);
      else groups.set(row.capsule_id, [row]);
    }
    for (const own of groups.values()) own.sort((a, b) => a.sort_order - b.sort_order);
    return groups;
  };
  const storedItems = byCapsule(here.items);
  const storedPhotos = byCapsule(here.photos);
  const newItems = byCapsule(payload.time_capsule_items ?? []);
  const newPhotos = byCapsule(payload.time_capsule_photos ?? []);
  const takenPhotos = new Set(here.photos.map((photo) => photo.file_name));
  const ids = new Map<number, number>();
  const itemsToAdd: (typeof timeCapsuleItems.$inferInsert)[] = [];
  const photosToAdd: (typeof timeCapsulePhotos.$inferInsert)[] = [];

  for (const capsule of incoming) {
    const { id, reply_to: _reply, ...rest } = capsule;
    const stored = matches.get(id);
    const capsuleId = stored?.id ?? tx.insert(timeCapsules).values(rest).returning({ id: timeCapsules.id }).get().id;
    ids.set(id, capsuleId);

    const ownItems = [...(storedItems.get(capsuleId) ?? [])];
    let itemOrder = nextOrder(ownItems);
    let answered = false;
    for (const { id: _id, capsule_id: _capsule, ...item } of newItems.get(id) ?? []) {
      const at = ownItems.findIndex((own) => own.kind === item.kind && own.text === item.text);
      if (at < 0) {
        itemsToAdd.push({ ...item, capsule_id: capsuleId, sort_order: stored ? itemOrder++ : item.sort_order });
        continue;
      }
      // Each stored one is met once: two predictions may read the same.
      const [own] = ownItems.splice(at, 1) as [(typeof ownItems)[number]];
      const outcome = own.outcome ?? item.outcome;
      const answer = own.answer ?? item.answer;
      if (outcome === own.outcome && answer === own.answer) continue;
      tx.update(timeCapsuleItems).set({ outcome, answer }).where(eq(timeCapsuleItems.id, own.id)).run();
      answered = true;
    }

    const ownPhotos = storedPhotos.get(capsuleId) ?? [];
    let photoOrder = nextOrder(ownPhotos);
    let room = stored ? MAX_CAPSULE_PHOTOS - ownPhotos.length : Infinity;
    for (const { file_name } of newPhotos.get(id) ?? []) {
      if (room <= 0 || takenPhotos.has(file_name)) continue;
      takenPhotos.add(file_name);
      photosToAdd.push({ capsule_id: capsuleId, file_name, sort_order: photoOrder++ });
      room--;
    }

    if (!stored) continue;
    const opened_at = stored.opened_at ?? capsule.opened_at;
    const deferred = stored.deferred || capsule.deferred;
    if (!answered && opened_at === stored.opened_at && deferred === stored.deferred) continue;
    const updated_at = stored.updated_at > capsule.updated_at ? stored.updated_at : capsule.updated_at;
    tx.update(timeCapsules).set({ opened_at, deferred, updated_at }).where(eq(timeCapsules.id, stored.id)).run();
  }
  for (const chunk of chunked(itemsToAdd)) tx.insert(timeCapsuleItems).values(chunk).run();
  for (const chunk of chunked(photosToAdd)) tx.insert(timeCapsulePhotos).values(chunk).run();

  // Last, when every letter has its id here. A link this device has already stays.
  for (const { id, reply_to } of incoming) {
    const target = reply_to === null ? undefined : ids.get(reply_to);
    if (target === undefined || matches.get(id)?.reply_to) continue;
    tx.update(timeCapsules).set({ reply_to: target }).where(eq(timeCapsules.id, ids.get(id) as number)).run();
  }
}
