import { File, Paths } from 'expo-file-system';

import { capsuleDraftPhotos } from '@/lib/capsules/draft';
import { capsuleDraftStorage } from '@/lib/capsules/draftFile';
import { fileDraftStorage } from '@/lib/entry/draftFile';
import { savedDraftPhotos } from '@/lib/entry/savedDrafts';

import { undoPhotoNames, type UndoFile, type UndoStorage } from './undo';

/**
 * The import undo in the app's private document folder, next to the photos and drafts. Nothing
 * else can read it, and with `allowBackup` off it never leaves the phone.
 */
const NAMES: Record<UndoFile, string> = { info: 'import-undo-info.json', snapshot: 'import-undo.json' };

const file = (name: UndoFile) => new File(Paths.document, NAMES[name]);

export const fileUndoStorage: UndoStorage = {
  read: (name) => {
    const f = file(name);
    return f.exists ? f.textSync() : null;
  },
  write: (name, text) => {
    const f = file(name);
    if (f.exists) f.delete();
    f.write(text);
  },
  remove: (name) => {
    const f = file(name);
    if (f.exists) f.delete();
  },
};

/** Photo files every cleanup must leave: those of saved drafts, of entries and of letters, and those an import undo would bring back. */
export function keptPhotoNames(): Set<string> {
  return new Set([...savedDraftPhotos(fileDraftStorage), ...capsuleDraftPhotos(capsuleDraftStorage), ...undoPhotoNames(fileUndoStorage)]);
}
