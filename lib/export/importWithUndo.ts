import { getSettings } from '@/db/repositories/settings';
import type { Database } from '@/db/types';

import { applyPendingImport, type ApplyOptions, type PendingImport } from './pending';
import { payloadPhotoNames } from './schema';
import { buildExport } from './serialize';
import { discardImportUndo, saveImportUndo, type UndoStorage } from './undo';

/**
 * An import that can be undone: the journal as it was is built before anything is written, its
 * photo files are spared by the import's cleanup, and once the import went through it is kept for
 * "Rückgängig" (`undo.ts`). `keep` in the options: photos every cleanup must leave (drafts, an
 * earlier undo); the snapshot's are added here.
 */
export function importWithUndo(
  db: Database,
  file: PendingImport,
  options: ApplyOptions,
  undo: { storage: UndoStorage; appVersion: string; now?: () => Date },
): { added: number; undoable: boolean } {
  const before = buildExport(db, undo.appVersion);
  const healthInBackup = getSettings(db).health_in_backup;
  const keep = new Set([...(options.keep ?? []), ...payloadPhotoNames(before)]);
  const added = applyPendingImport(db, file, { ...options, keep });
  try {
    saveImportUndo(undo.storage, before, { doneAt: (undo.now?.() ?? new Date()).toISOString(), fileName: file.name, added, healthInBackup });
    return { added, undoable: true };
  } catch {
    // The import went through; it just cannot be undone. An older undo would skip this import, so it goes too.
    discardImportUndo(undo.storage);
    return { added, undoable: false };
  }
}
