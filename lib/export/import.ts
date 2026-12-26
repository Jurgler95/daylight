import { chunked } from '@/db/chunks';
import { clearCapsules, readCapsuleRows } from '@/db/repositories/capsules';
import { ensureDefaults } from '@/db/repositories/defaults';
import { restoreHealthDays } from '@/db/repositories/health';
import { updateSettings } from '@/db/repositories/settings';
import { clearJournal } from '@/db/repositories/maintenance';
import { tidyStandards } from '@/db/repositories/standards';
import { allPhotoFileNames } from '@/db/repositories/photos';
import { listExperiments } from '@/db/repositories/experiments';
import {
  activities,
  activityGroups,
  entries,
  entryActivities,
  entryPhotos,
  entryScales,
  experimentDays,
  experiments,
  hiddenWords,
  markedDays,
  moods,
  plannedActivities,
  scales,
  settings,
  summaryHiddenDays,
  timeCapsuleItems,
  timeCapsulePhotos,
  turningPoints,
} from '@/db/schema';
import type { Database } from '@/db/types';
import type { MoodLevel } from '@/db/schema';
import { capsulesLost, capsulesReset } from '@/lib/capsules/match';
import { activityName, groupName, isStandardMood, standardActivityKey, standardGroupKey, standardMoodLabel } from '@/lib/daylio/known';
import type { DateString } from '@/lib/dates';
import type { ImportMode } from '@/lib/daylio/apply';
import { sweepPhotos, writePhotos, type PhotoStore } from '@/lib/photos/store';
import { onEntryDays } from '@/lib/turning/rules';

import { experimentRows } from './experiments';
import { insertCapsules, matchPayload, mergeImport, payloadLanguages } from './merge';
import { migrateExportFormat } from './migrateFormat';
import { exportSchema, payloadPhotoNames, type ExportPayload } from './schema';
import { experimentsLost } from './summary';

/** What the preview says about a file, the same shape for JSON and CSV. */
export interface ImportSummary {
  entries: number;
  from: DateString | null;
  to: DateString | null;
  moods: number;
  newMoods: number;
  activities: number;
  newActivities: number;
  /** What a merge would add and how many entries are already there. */
  toAdd: number;
  duplicates: number;
  /** Photos the file brings, and how many of them are not stored yet. */
  photos: number;
  newPhotos: number;
  /** Photos the file names but does not bring, and this device does not have either. */
  missingPhotos: number;
  /** Days with health data in the file (only when it was saved with them). */
  healthDays: number;
  /** Experiments in the file (always 0 for a CSV). */
  experiments: number;
  /** Stored experiments a replace would delete: those the file does not bring again. */
  experimentsLost: number;
  /** Letters in the file (always 0 for a CSV). */
  capsules: number;
  /** Stored letters a replace would delete because the file does not bring them, by whether they were read. */
  capsulesLost: { unread: number; opened: number };
  /** Stored letters the file brings in an older state: a replace closes them again or drops answers. */
  capsulesReset: number;
  /** Names a merge would create, standard ones as they will be called here (in the app's language). */
  created: { moods: string[]; groups: string[]; activities: string[] };
}

/** The name a new row will carry once `tidyStandards` has run: a standard one in the app's language. */
function createdNames(payload: ExportPayload, matches: ReturnType<typeof matchPayload>): ImportSummary['created'] {
  const groupNames = new Map(payload.activity_groups.map((group) => [group.id, group.name]));
  const languages = payloadLanguages(payload);
  const isNew = (found: Map<number, number | null>, id: number) => found.get(id) === null;
  const unique = (names: string[]) => [...new Set(names)];
  return {
    moods: unique(
      payload.moods
        .filter((mood) => isNew(matches.moods, mood.id))
        .map((mood) => (isStandardMood(mood.label, mood.level, languages) ? standardMoodLabel(mood.level as MoodLevel) : mood.label)),
    ),
    groups: unique(
      payload.activity_groups
        .filter((group) => isNew(matches.groups, group.id))
        .map((group) => {
          const key = standardGroupKey(group.name, languages);
          return key ? groupName(key) : group.name;
        }),
    ),
    activities: unique(
      payload.activities
        .filter((activity) => isNew(matches.activities, activity.id))
        .map((activity) => {
          const slot = standardActivityKey(activity.name, standardGroupKey(groupNames.get(activity.group_id) ?? '', languages), languages);
          return slot ? activityName(slot) : activity.name;
        }),
    ),
  };
}

/** Photo files that came with a backup (ZIP), and where they go. */
export interface PhotoTransfer {
  store?: PhotoStore;
  files?: ReadonlyMap<string, Uint8Array>;
  /** Files the cleanup must leave although no entry points to them: the photos of saved drafts. */
  keep?: ReadonlySet<string>;
}

/** The photo rows whose file is actually there, in the ZIP or already on the device; the rest is dropped. */
function usablePhotos(payload: ExportPayload, photos: PhotoTransfer): Pick<ExportPayload, 'entry_photos' | 'time_capsule_photos'> {
  const there = (photo: { file_name: string }) => !!(photos.files?.has(photo.file_name) || photos.store?.has(photo.file_name));
  return { entry_photos: payload.entry_photos.filter(there), time_capsule_photos: payload.time_capsule_photos?.filter(there) };
}

/** Parses and validates text. Throws ImportFormatError, SyntaxError or ZodError; never touches the database. */
export function parseImport(text: string): ExportPayload {
  return parseImportValue(JSON.parse(text));
}

/** Same, for JSON already parsed. */
export function parseImportValue(value: unknown): ExportPayload {
  return exportSchema.parse(migrateExportFormat(value));
}

export function previewImport(db: Database, payload: ExportPayload, photos: PhotoTransfer = {}): ImportSummary {
  const matches = matchPayload(db, payload);
  const stored = allPhotoFileNames(db);
  const usable = payloadPhotoNames(usablePhotos(payload, photos));
  const letters = readCapsuleRows(db);
  const dates = payload.entries.map((entry) => entry.date).sort();
  const isNew = (found: Map<number, number | null>) => [...found.values()].filter((id) => id === null).length;
  return {
    entries: payload.entries.length,
    from: (dates[0] as DateString | undefined) ?? null,
    to: (dates[dates.length - 1] as DateString | undefined) ?? null,
    moods: payload.moods.length,
    newMoods: isNew(matches.moods),
    activities: payload.activities.length,
    newActivities: isNew(matches.activities),
    toAdd: matches.newEntries.length,
    duplicates: matches.duplicates,
    photos: usable.length,
    newPhotos: usable.filter((name) => !stored.has(name)).length,
    missingPhotos: payloadPhotoNames(payload).length - usable.length,
    healthDays: payload.health_days?.length ?? 0,
    experiments: payload.experiments?.length ?? 0,
    experimentsLost: experimentsLost(listExperiments(db), payload.experiments ?? []),
    capsules: payload.time_capsules?.length ?? 0,
    capsulesLost: capsulesLost(letters.capsules, payload.time_capsules ?? []),
    capsulesReset: capsulesReset(letters, { capsules: payload.time_capsules ?? [], items: payload.time_capsule_items ?? [] }),
    created: createdNames(payload, matches),
  };
}

/**
 * Applies the payload in one transaction; any failure rolls everything back. Photo files are written
 * before, and files nothing points to any more are removed after (also when it failed).
 */
export function applyImport(db: Database, payload: ExportPayload, mode: ImportMode, photos: PhotoTransfer = {}): { added: number; duplicates: number } {
  const usable = { ...payload, ...(photos.store ? usablePhotos(payload, photos) : { entry_photos: [], time_capsule_photos: [] }) };
  const { store, files } = photos;
  if (store && files) writePhotos(store, files, payloadPhotoNames(usable));
  try {
    return db.transaction((tx) => {
      const result = mode === 'replace' ? replaceAll(tx, usable) : mergeImport(tx, usable);
      restoreHealth(tx, payload);
      // A backup from a journal in another language brings its standard moods and groups in that one.
      tidyStandards(tx, undefined, payloadLanguages(payload));
      return result;
    });
  } finally {
    if (store) sweepPhotos(db, store, photos.keep);
  }
}

/**
 * Health days from the backup fill the days this device has nothing for, in both modes: they are not
 * part of the journal, and a replace leaves the ones already here. A backup with health days turns
 * the opt-in on, so the next backup keeps them.
 */
function restoreHealth(tx: Database, payload: ExportPayload): void {
  if (!payload.health_days?.length) return;
  restoreHealthDays(tx, payload.health_days);
  updateSettings(tx, { health_in_backup: true });
}

/** Restores the snapshot 1:1, ids included. The device-local `last_export_at` and `summary_seen` survive. */
function replaceAll(tx: Database, payload: ExportPayload): { added: number; duplicates: number } {
  clearJournal(tx);
  // A backup without letters leaves none (E17); the preview says so before.
  clearCapsules(tx);
  tx.update(settings).set(payload.settings).run();
  const insert = <T>(rows: T[], write: (rows: T[]) => void) => {
    for (const chunk of chunked(rows)) write(chunk);
  };
  insert(payload.moods, (rows) => tx.insert(moods).values(rows).run());
  insert(payload.activity_groups, (rows) => tx.insert(activityGroups).values(rows).run());
  insert(payload.activities, (rows) => tx.insert(activities).values(rows).run());
  insert(payload.scales, (rows) => tx.insert(scales).values(rows).run());
  insert(payload.entries, (rows) => tx.insert(entries).values(rows).run());
  insert(payload.entry_activities, (rows) => tx.insert(entryActivities).values(rows).run());
  insert(payload.entry_scales, (rows) => tx.insert(entryScales).values(rows).run());
  insert(payload.planned_activities, (rows) => tx.insert(plannedActivities).values(rows).run());
  insert(payload.entry_photos, (rows) => tx.insert(entryPhotos).values(rows).run());
  insert(onEntryDays(payload.turning_points ?? [], payload.entries), (rows) => tx.insert(turningPoints).values(rows).run());
  insert(experimentRows(payload), (rows) => tx.insert(experiments).values(rows).run());
  insert(payload.experiment_days ?? [], (rows) => tx.insert(experimentDays).values(rows).run());
  // The backup's list of hidden days; a backup from before the summaries leaves this device's alone.
  if (payload.summary_hidden_days) {
    tx.delete(summaryHiddenDays).run();
    insert(payload.summary_hidden_days, (rows) => tx.insert(summaryHiddenDays).values(rows).run());
  }
  // The same for the hidden words: a backup from before them leaves this device's alone.
  if (payload.hidden_words) {
    tx.delete(hiddenWords).run();
    insert(payload.hidden_words, (rows) => tx.insert(hiddenWords).values(rows).run());
  }
  // Marked days belong to the journal, like turning points; one on a day without an entry is dropped.
  insert(onEntryDays(payload.marked_days ?? [], payload.entries), (rows) => tx.insert(markedDays).values(rows).run());
  insertCapsules(tx, payload.time_capsules ?? []);
  insert(payload.time_capsule_items ?? [], (rows) => tx.insert(timeCapsuleItems).values(rows).run());
  insert(payload.time_capsule_photos ?? [], (rows) => tx.insert(timeCapsulePhotos).values(rows).run());
  ensureDefaults(tx);
  return { added: payload.entries.length, duplicates: 0 };
}
