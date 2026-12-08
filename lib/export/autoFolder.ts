import { Directory, File } from 'expo-file-system';

import type { BackupFolder } from './auto';
import { pickDirectory, writeBackupZip } from './files';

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
    write: async (name, mimeType, content) => {
      const file = directory.createFile(name, mimeType);
      // The ZIP natively off the JavaScript thread; the JSON alone is small.
      if (content.kind === 'zip') await writeBackupZip(file.uri, content.json, content.photos);
      else file.write(content.text);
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
