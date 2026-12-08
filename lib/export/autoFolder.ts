import { Directory, File, Paths } from 'expo-file-system';

import type { BackupFolder } from './auto';
import { AUTO_BACKUP_CACHE, cacheFileFrom, pickDirectory } from './files';

/**
 * The automatic backup's folder through Android's storage access. The picker takes a lasting
 * permission for it (expo-file-system calls `takePersistableUriPermission`), so the saved URI
 * still works after a restart, until the user revokes it or deletes the folder.
 */
export function storageFolder(uri: string): BackupFolder {
  const directory = new Directory(uri);
  const files = (): File[] => directory.list().filter((item): item is File => item instanceof File);
  return {
    exists: () => {
      try {
        return directory.exists;
      } catch {
        return false;
      }
    },
    list: () => files().map((file) => file.name),
    size: (name) => files().find((file) => file.name === name)?.size || null,
    write: async (name, _mimeType, fill) => {
      // Built in its own cache folder, emptied first: a run Android ended halfway leaves its part
      // there, and the next run removes it. Then copied into the picked folder on a native thread
      // (see `saveBinaryToPickedDirectory`), taking name and type from the cache file.
      const work = new Directory(Paths.cache, AUTO_BACKUP_CACHE);
      if (work.exists) work.delete();
      try {
        const built = await cacheFileFrom(name, fill, work);
        await built.copy(directory);
      } finally {
        if (work.exists) work.delete();
      }
    },
    remove: (name) => {
      files()
        .find((file) => file.name === name)
        ?.delete();
    },
  };
}

/** Lets the user pick the folder; returns its URI, or null when cancelled. Throws `FolderPickerError` on failure. */
export async function pickBackupFolder(): Promise<string | null> {
  const directory = await pickDirectory();
  return directory ? directory.uri : null;
}
