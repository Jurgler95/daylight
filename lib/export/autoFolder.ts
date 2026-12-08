import { Directory, File, Paths } from 'expo-file-system';

import type { BackupFolder } from './auto';
import { pickDirectory } from './files';

/** Bytes gathered before one write into the cache file. */
const WRITE_PART = 1024 * 1024;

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
      // Built in the app's cache in parts of about a megabyte, then copied into the picked folder
      // on a native thread: the ZIP never sits in memory as a whole and no call holds the app up.
      // Writing the folder's file in parts directly fails, expo-file-system loses its descriptor.
      // The copy takes the name, and with it the type, from the cache file.
      const built = new File(Paths.cache, name);
      if (built.exists) built.delete();
      try {
        let pending: Uint8Array[] = [];
        let size = 0;
        let started = false;
        const flush = () => {
          if (size === 0) return;
          const joined = new Uint8Array(size);
          let offset = 0;
          for (const chunk of pending) {
            joined.set(chunk, offset);
            offset += chunk.length;
          }
          built.write(joined, { append: started });
          started = true;
          pending = [];
          size = 0;
        };
        await fill((chunk) => {
          pending.push(chunk);
          size += chunk.length;
          if (size >= WRITE_PART) flush();
        });
        flush();
        await built.copy(directory);
      } finally {
        if (built.exists) built.delete();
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
