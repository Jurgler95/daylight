import { count } from 'drizzle-orm';

import { currentLanguage, type Language } from '@/lib/i18n/language';

import {
  activities,
  activityGroups,
  entries,
  entryActivities,
  entryPhotos,
  entryScales,
  experimentDays,
  experiments,
  healthDays,
  hiddenWords,
  markedDays,
  moods,
  plannedActivities,
  scales,
  settings,
  summaryHiddenDays,
  tomorrowHints,
  turningPoints,
} from '../schema';
import type { Database } from '../types';
import { clearCapsules } from './capsules';
import { ensureDefaults } from './defaults';
import { getSettings, updateSettings } from './settings';

/**
 * Removes every journal row (entries, moods, groups, activities, scales, plans, turning points, marked days, experiments, hint days) but keeps the
 * settings row and the time capsules, which hang on no entry (`clearCapsules`). Does not restore the defaults: a replace-import brings its own moods and groups.
 * Photo files stay on disk; `sweepPhotos` removes them once nothing points to them.
 */
export function clearJournal(db: Database): void {
  db.delete(entryActivities).run();
  db.delete(entryPhotos).run();
  db.delete(entryScales).run();
  db.delete(plannedActivities).run();
  db.delete(turningPoints).run();
  db.delete(markedDays).run();
  // Answers first: foreign keys are on.
  db.delete(experimentDays).run();
  db.delete(experiments).run();
  db.delete(tomorrowHints).run();
  db.delete(entries).run();
  db.delete(activities).run();
  db.delete(activityGroups).run();
  db.delete(scales).run();
  db.delete(moods).run();
}

/**
 * Removes everything in one transaction, then restores the defaults of a first start. The health
 * days, the days hidden from the summaries, the hidden words and the time capsules go too, and with the settings row the sync is off again. Permissions granted in Health
 * Connect stay until they are taken back there.
 */
export function deleteAllData(db: Database, language: Language = currentLanguage()): void {
  db.transaction((tx) => {
    // The chosen language survives: the app should not switch languages under the user's hands.
    const chosen = getSettings(tx).language;
    clearJournal(tx);
    clearCapsules(tx);
    tx.delete(healthDays).run();
    tx.delete(summaryHiddenDays).run();
    tx.delete(hiddenWords).run();
    tx.delete(settings).run();
    ensureDefaults(tx, language);
    if (chosen) updateSettings(tx, { language: chosen });
  });
}

export interface DataCounts {
  entries: number;
  moods: number;
  groups: number;
  activities: number;
  scales: number;
  planned: number;
  photos: number;
}

export function countRows(db: Database): DataCounts {
  const n = (table: Parameters<ReturnType<Database['select']>['from']>[0]) => db.select({ n: count() }).from(table).get()?.n ?? 0;
  return {
    entries: n(entries),
    moods: n(moods),
    groups: n(activityGroups),
    activities: n(activities),
    scales: n(scales),
    planned: n(plannedActivities),
    photos: n(entryPhotos),
  };
}
