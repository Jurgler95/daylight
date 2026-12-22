import { asc } from 'drizzle-orm';

import { readCapsuleRows } from '@/db/repositories/capsules';
import { listExperimentDays } from '@/db/repositories/experiments';
import { listHealthDays } from '@/db/repositories/health';
import { getSettings } from '@/db/repositories/settings';
import {
  activities,
  activityGroups,
  entries,
  entryActivities,
  entryPhotos,
  entryScales,
  experiments,
  hiddenWords,
  markedDays,
  moods,
  plannedActivities,
  scales,
  summaryHiddenDays,
  turningPoints,
} from '@/db/schema';
import type { Database } from '@/db/types';

import { EXPORT_APP, EXPORT_SCHEMA_VERSION, EXPORT_SCHEMA_VERSION_LETTERS, type ExportPayload, type ExportSettings } from './schema';

/**
 * last_export_at, low_mood_dismissed_on, the announced stars, the number of app opens, the language, light or dark, the Health Connect state,
 * the answered reminder sheet, the streak's celebrations and put away rescue, the answered rating card, the automatic backup's folder and
 * state, the put away backup card and the summary last seen on "Heute" describe this device, not the data, so they stay out of the snapshot. The health days themselves only go in when the user opted in.
 */
export function settingsForExport(row: ReturnType<typeof getSettings>): ExportSettings {
  const {
    id: _id,
    created_at: _c,
    updated_at: _u,
    last_export_at: _l,
    low_mood_dismissed_on: _d,
    language: _lang,
    color_scheme: _cs,
    health_enabled: _he,
    health_synced_from: _hf,
    health_last_sync_at: _hs,
    health_last_error: _hr,
    achievements_seen: _as,
    app_opens: _ao,
    health_in_backup: _hb,
    reminder_prompt_done: _rp,
    reminder_card_done: _rcd,
    streak_celebrated: _sc,
    streak_rescue_dismissed: _sr,
    review_prompt_done: _rv,
    auto_backup_dir: _abd,
    auto_backup_at: _aba,
    auto_backup_tried_at: _abt,
    auto_backup_error: _abe,
    auto_backup_hash: _abh,
    backup_hint_dismissed_on: _bhd,
    changelog_seen: _cls,
    summary_seen: _ss,
    ...rest
  } = row;
  return rest;
}

/** Complete snapshot of the database, every table sorted by its key. Ids are kept for a replace-import. */
export function buildExport(db: Database, appVersion: string, exportedAt = new Date().toISOString()): ExportPayload {
  const byId = <T extends { id: number }>(rows: T[]) => rows.sort((a, b) => a.id - b.id);
  const settings = getSettings(db);
  const capsules = readCapsuleRows(db);
  return {
    app: EXPORT_APP,
    schema_version: capsules.capsules.length > 0 ? EXPORT_SCHEMA_VERSION_LETTERS : EXPORT_SCHEMA_VERSION,
    app_version: appVersion,
    exported_at: exportedAt,
    settings: settingsForExport(settings),
    moods: byId(db.select().from(moods).all()),
    activity_groups: byId(db.select().from(activityGroups).all()),
    activities: byId(db.select().from(activities).all()),
    scales: byId(db.select().from(scales).all()),
    entries: byId(db.select().from(entries).all()),
    entry_activities: db
      .select()
      .from(entryActivities)
      .all()
      .sort((a, b) => a.entry_id - b.entry_id || a.activity_id - b.activity_id),
    entry_scales: db
      .select()
      .from(entryScales)
      .all()
      .sort((a, b) => a.entry_id - b.entry_id || a.scale_id - b.scale_id),
    planned_activities: db
      .select()
      .from(plannedActivities)
      .all()
      .sort((a, b) => a.date.localeCompare(b.date) || a.activity_id - b.activity_id),
    entry_photos: db
      .select()
      .from(entryPhotos)
      .all()
      .sort((a, b) => a.entry_id - b.entry_id || a.sort_order - b.sort_order || a.id - b.id)
      .map(({ entry_id, file_name, sort_order, created_at }) => ({ entry_id, file_name, sort_order, created_at })),
    turning_points: db
      .select()
      .from(turningPoints)
      .all()
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(({ date, title, note, created_at, updated_at }) => ({ date, title, note, created_at, updated_at })),
    experiments: byId(db.select().from(experiments).all()),
    experiment_days: listExperimentDays(db),
    summary_hidden_days: db.select().from(summaryHiddenDays).orderBy(asc(summaryHiddenDays.date)).all(),
    hidden_words: db.select().from(hiddenWords).orderBy(asc(hiddenWords.word)).all(),
    marked_days: db.select().from(markedDays).orderBy(asc(markedDays.date)).all(),
    time_capsules: capsules.capsules,
    time_capsule_items: capsules.items,
    time_capsule_photos: capsules.photos
      .sort((a, b) => a.capsule_id - b.capsule_id || a.sort_order - b.sort_order || a.id - b.id)
      .map(({ capsule_id, file_name, sort_order }) => ({ capsule_id, file_name, sort_order })),
    ...(settings.health_in_backup ? { health_days: listHealthDays(db).map(({ restored: _r, ...day }) => day) } : {}),
  };
}

export function exportFileName(date: string): string {
  return `daylight-export-${date}.json`;
}
