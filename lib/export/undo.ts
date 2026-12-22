import { and, count, gt, isNotNull, lte } from 'drizzle-orm';

import { updateSettings } from '@/db/repositories/settings';
import { entries, timeCapsules } from '@/db/schema';
import type { Database } from '@/db/types';
import type { PhotoStore } from '@/lib/photos/store';

import { applyImport } from './import';
import { migrateExportFormat } from './migrateFormat';
import { exportSchema, payloadPhotoNames, type ExportPayload } from './schema';

/**
 * Undo for the last import. Right before an import writes, the journal as it was is kept as a
 * backup in the app's private folder; "Rückgängig" restores it like "Ersetzen" with a backup would.
 * It stays until the next import, the undo, "Import behalten", "Alle Daten löschen" or
 * `UNDO_MAX_AGE_DAYS`. Photo files the snapshot points to are spared by every cleanup meanwhile
 * (`undoPhotoNames`), so undoing a replace brings them back too: they are only kept, never copied.
 *
 * Two files: a small one about the import, read for the row under "Mehr", and the snapshot itself,
 * read only when undoing.
 */

/** After this many days the snapshot goes: by then the import is the journal. */
export const UNDO_MAX_AGE_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;
const VERSION = 1;

/** Where the two files live: the private document folder in the app (`undoFile.ts`), a map in tests. */
export interface UndoStorage {
  read(name: UndoFile): string | null;
  write(name: UndoFile, text: string): void;
  remove(name: UndoFile): void;
}

export type UndoFile = 'info' | 'snapshot';

export interface ImportUndoInfo {
  /** When the import finished; entries changed after it are lost by an undo. */
  doneAt: string;
  /** The picked file's name, for the question before undoing. */
  fileName: string;
  /** Entries the import added. */
  added: number;
  /** Photo files the snapshot points to, spared by every cleanup while the undo is there. */
  photos: string[];
  /**
   * Whether backups carried health data before the import. A backup with health days switches that
   * on (`applyImport`), and the setting is device-local, so the snapshot does not hold it.
   */
  healthInBackup: boolean;
}

/** Keeps the journal as it was before an import. Call after the import has gone through. */
export function saveImportUndo(storage: UndoStorage, snapshot: ExportPayload, info: Omit<ImportUndoInfo, 'photos'>): void {
  // The old info goes first, the new one comes last: an app ended in between leaves no info, so no
  // undo, rather than an old info that spares the wrong photos next to a new snapshot.
  storage.remove('info');
  storage.write('snapshot', JSON.stringify(snapshot));
  const full: ImportUndoInfo = { ...info, photos: payloadPhotoNames(snapshot) };
  storage.write('info', JSON.stringify({ version: VERSION, ...full }));
}

export function discardImportUndo(storage: UndoStorage): void {
  for (const name of ['info', 'snapshot'] as const) {
    try {
      storage.remove(name);
    } catch {
      // A file that will not go now is dropped as too old later.
    }
  }
}

/**
 * For "Alle Daten löschen": the snapshot is a whole journal, so a file that will not go is an error
 * the user has to hear about, not something to tidy later. Throws after trying both files.
 */
export function removeImportUndo(storage: UndoStorage): void {
  const failed: unknown[] = [];
  for (const name of ['info', 'snapshot'] as const) {
    try {
      storage.remove(name);
    } catch (error) {
      failed.push(error);
    }
  }
  if (failed.length > 0) throw failed[0];
}

function isInfo(value: unknown): value is ImportUndoInfo & { version: number } {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    v.version === VERSION &&
    typeof v.doneAt === 'string' &&
    !Number.isNaN(Date.parse(v.doneAt)) &&
    typeof v.fileName === 'string' &&
    typeof v.added === 'number' &&
    typeof v.healthInBackup === 'boolean' &&
    Array.isArray(v.photos) &&
    v.photos.every((photo) => typeof photo === 'string')
  );
}

/** The last import that can still be undone, or null (none, unreadable or too old). Never throws. */
export function readImportUndo(storage: UndoStorage, now = new Date()): ImportUndoInfo | null {
  try {
    const text = storage.read('info');
    if (!text) return null;
    const value: unknown = JSON.parse(text);
    if (!isInfo(value)) return null;
    if (now.getTime() - Date.parse(value.doneAt) > UNDO_MAX_AGE_DAYS * DAY_MS) return null;
    const { version: _version, ...info } = value;
    return info;
  } catch {
    return null;
  }
}

/** Photo files no cleanup may delete while the undo is there. */
export function undoPhotoNames(storage: UndoStorage, now = new Date()): Set<string> {
  return new Set(readImportUndo(storage, now)?.photos ?? []);
}

/** Drops a snapshot that is too old, broken or without its info, so its photos are no longer spared. Never throws. */
export function tidyImportUndo(storage: UndoStorage, now = new Date()): void {
  try {
    if (!readImportUndo(storage, now) && (storage.read('info') !== null || storage.read('snapshot') !== null)) discardImportUndo(storage);
  } catch {
    // Tidying up must never stand in the way.
  }
}

/** Entries created or changed since the import finished: an undo loses them. */
export function entriesChangedSince(db: Database, doneAt: string): number {
  return db.select({ n: count() }).from(entries).where(gt(entries.updated_at, doneAt)).get()?.n ?? 0;
}

/**
 * Letters an undo touches: `written` ones were sealed since the import and are lost, `changed` ones
 * were only opened or answered since and go back to how they were. Counted, never read.
 */
export function capsulesChangedSince(db: Database, doneAt: string): { written: number; changed: number } {
  const written = db.select({ n: count() }).from(timeCapsules).where(gt(timeCapsules.created_at, doneAt)).get()?.n ?? 0;
  const changed =
    db
      .select({ n: count() })
      .from(timeCapsules)
      .where(and(gt(timeCapsules.updated_at, doneAt), lte(timeCapsules.created_at, doneAt), isNotNull(timeCapsules.opened_at)))
      .get()?.n ?? 0;
  return { written, changed };
}

export class UndoUnavailableError extends Error {
  override readonly name = 'UndoUnavailableError';
}

/**
 * Puts the journal back as it was before the import, in one transaction, and forgets the snapshot.
 * Photos the import brought are swept; those of the snapshot are still on the device. `keep`: the
 * photos of saved drafts.
 */
export function undoImport(db: Database, storage: UndoStorage, photos: { store?: PhotoStore; keep?: ReadonlySet<string> } = {}, now = new Date()): void {
  const info = readImportUndo(storage, now);
  if (!info) throw new UndoUnavailableError('Kein Import zum Rückgängigmachen');
  const text = storage.read('snapshot');
  if (!text) throw new UndoUnavailableError('Stand vor dem Import fehlt');
  const snapshot = exportSchema.parse(migrateExportFormat(JSON.parse(text)));
  applyImport(db, snapshot, 'replace', photos);
  // Health days the import added stay (they are not part of the journal), but backups carry them
  // again only if they did before.
  updateSettings(db, {
    health_in_backup: info.healthInBackup,
    // A snapshot from before the time capsules does not know the field. A replace leaves it as it is
    // here, but an undo also takes the letters sealed since, so their year is open again.
    ...(snapshot.settings.capsule_new_year_done === undefined ? { capsule_new_year_done: null } : null),
  });
  discardImportUndo(storage);
}
