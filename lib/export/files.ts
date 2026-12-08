import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { withLockSuspended } from '@/lib/lock/store';

import type { FillChunks } from './auto';

/** Native side of export/import. Everything stays on the device unless the user shares. */

/** No app on the device takes a share; screens show `common.shareUnavailable` for it. */
export class ShareUnavailableError extends Error {
  constructor() {
    super('Sharing is not available on this device');
    this.name = 'ShareUnavailableError';
  }
}

/** The system folder picker could not be opened or failed; not a cancel. */
export class FolderPickerError extends Error {
  constructor(cause: unknown) {
    super(`Folder picker failed: ${describeCause(cause)}`);
    this.name = 'FolderPickerError';
  }
}

/** A folder was picked, but the file could not be written into it. */
export class FolderWriteError extends Error {
  constructor(cause: unknown) {
    super(`Writing to the picked folder failed: ${describeCause(cause)}`);
    this.name = 'FolderWriteError';
  }
}

/** The text an alert shows for a failed share or folder save, translated where the cause is known. */
export function exportErrorMessage(error: unknown, t: (key: string) => string): string {
  if (error instanceof ShareUnavailableError) return t('common.shareUnavailable');
  if (error instanceof FolderPickerError) return t('common.folderPickerFailed');
  if (error instanceof FolderWriteError) return t('common.folderWriteFailed');
  return error instanceof Error ? error.message.slice(0, 300) : String(error);
}

function describeCause(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/**
 * expo-file-system rejects a cancelled picker with `PickerCancelledException`. Its code is inferred
 * from the class name, which R8 shortens in release builds (seen as `ERR_Z`), so the message counts too.
 */
const PICKER_CANCELLED = 'ERR_PICKER_CANCELLED';
const PICKER_CANCELLED_MESSAGE = 'The file picker was cancelled by the user';

function isPickerCancel(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  return code === PICKER_CANCELLED || (typeof message === 'string' && message.includes(PICKER_CANCELLED_MESSAGE));
}

/**
 * Storage Access Framework: the user picks a folder (e.g. Downloads). Returns null when cancelled.
 * Any other failure throws `FolderPickerError`, so the screen says so instead of doing nothing:
 * the picker once stayed shut after Android recreated the activity (plugins/withSyncHostDestroy.js).
 */
export async function pickDirectory(): Promise<Directory | null> {
  try {
    return await withLockSuspended(() => Directory.pickDirectoryAsync());
  } catch (error) {
    if (isPickerCancel(error)) return null;
    console.warn('Folder picker failed', error);
    throw new FolderPickerError(error);
  }
}

/** Writes into a picked folder; a failure becomes `FolderWriteError`. */
function writeToFolder(write: () => void): void {
  try {
    write();
  } catch (error) {
    console.warn('Writing to the picked folder failed', error);
    throw new FolderWriteError(error);
  }
}

function cacheFile(name: string): File {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  return file;
}

export async function shareText(name: string, mimeType: string, content: string): Promise<void> {
  const file = cacheFile(name);
  file.write(content);
  if (!(await Sharing.isAvailableAsync())) throw new ShareUnavailableError();
  await withLockSuspended(() => Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name }));
}

/**
 * Saves into a folder the user picks; returns false when cancelled. Throws `FolderPickerError` or
 * `FolderWriteError` on failure.
 */
export async function saveToPickedDirectory(name: string, mimeType: string, content: string): Promise<boolean> {
  const directory = await pickDirectory();
  if (!directory) return false;
  writeToFolder(() => directory.createFile(name, mimeType).write(content));
  return true;
}

/** Like `shareText`, for binary content handed over as base64 (a rendered PNG). */
export async function shareBase64(name: string, mimeType: string, base64: string): Promise<void> {
  const file = cacheFile(name);
  file.write(base64, { encoding: 'base64' });
  if (!(await Sharing.isAvailableAsync())) throw new ShareUnavailableError();
  await withLockSuspended(() => Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name }));
}

/** Like `saveToPickedDirectory`, for binary content handed over as base64 (a rendered PNG). */
export async function saveBase64ToPickedDirectory(name: string, mimeType: string, base64: string): Promise<boolean> {
  const directory = await pickDirectory();
  if (!directory) return false;
  writeToFolder(() => directory.createFile(name, mimeType).write(base64, { encoding: 'base64' }));
  return true;
}

/** Bytes gathered before one append to the file. */
const WRITE_PART = 4 * 1024 * 1024;

/**
 * Writes a file in chunks into the cache, or into `folder` there, gathering them so the disk sees
 * few large appends instead of thousands of small ones. The file is never in memory as a whole.
 */
export async function cacheFileFrom(name: string, fill: FillChunks, folder: Directory = Paths.cache): Promise<File> {
  if (!folder.exists) folder.create({ intermediates: true });
  const file = new File(folder, name);
  if (file.exists) file.delete();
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
    file.write(joined, { append: started });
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
  if (!started) file.write(new Uint8Array(0));
  return file;
}

/**
 * `name`, or `name (2)`, `name (3)` … when the folder already has a file of that name, as Android's
 * own file creation does: a second backup on the same day never replaces the first.
 */
export function freeName(directory: Directory, name: string): string {
  const taken = new Set(directory.list().map((item) => item.name));
  if (!taken.has(name)) return name;
  const dot = name.lastIndexOf('.');
  const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  for (let n = 2; ; n++) {
    const candidate = `${stem} (${n})${extension}`;
    if (!taken.has(candidate)) return candidate;
  }
}

export async function shareBinary(name: string, mimeType: string, fill: FillChunks): Promise<void> {
  const file = await cacheFileFrom(name, fill);
  if (!(await Sharing.isAvailableAsync())) throw new ShareUnavailableError();
  await withLockSuspended(() => Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name }));
}

/** Like `saveToPickedDirectory`, for a file built in chunks (the backup ZIP). */
export async function saveBinaryToPickedDirectory(name: string, _mimeType: string, fill: FillChunks): Promise<boolean> {
  const directory = await pickDirectory();
  if (!directory) return false;
  let built: File | null = null;
  try {
    built = await cacheFileFrom(freeName(directory, name), fill);
    // Copied on a native thread, so a large backup does not hold the app up. Writing the folder's
    // file in parts fails (expo-file-system loses its descriptor), so it is built in the cache first.
    // The copy takes the name, and with it the type, from the cache file.
    await built.copy(directory);
  } catch (error) {
    console.warn('Writing to the picked folder failed', error);
    throw new FolderWriteError(error);
  } finally {
    if (built?.exists) built.delete();
  }
  return true;
}

/**
 * What the import picker offers: backups (JSON, ZIP) and CSV under the names Android's providers use
 * for them, no photos or other documents. `application/octet-stream` stays for files a provider does
 * not know, such as another app's backup or a JSON from a messenger download.
 */
export const IMPORT_MIME_TYPES = [
  'application/json',
  'text/json',
  'text/csv',
  'text/comma-separated-values',
  'text/x-csv',
  'application/csv',
  'application/vnd.ms-excel',
  'text/plain',
  'application/zip',
  'application/x-zip-compressed',
  'application/octet-stream',
];

/** Lets the user pick a file to import and returns its name and bytes, or null when cancelled. */
export async function pickImportFile(): Promise<{ name: string; bytes: Uint8Array } | null> {
  const result = await withLockSuspended(() =>
    DocumentPicker.getDocumentAsync({
      type: IMPORT_MIME_TYPES,
      copyToCacheDirectory: true,
      multiple: false,
    }),
  );
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;
  const file = new File(asset.uri);
  const bytes = await file.bytes();
  // The picker's cache copy holds a whole journal; it is read now and not needed again.
  if (file.exists) file.delete();
  return { name: asset.name, bytes };
}

/**
 * Deletes a file another module left behind (the PDF `expo-print` writes to `cache/Print/`) once
 * its content is read. Never throws: the cache is cleared on "Alle Daten löschen" anyway.
 */
export function discardFile(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Gone already, or not ours to delete; "Alle Daten löschen" clears the folder.
  }
}

/** Cache folder where the automatic backup builds its file; emptied at the start of every run. */
export const AUTO_BACKUP_CACHE = 'AutoBackup';

/**
 * Cache folders where the pickers, the image manipulator and the PDF printer leave copies of what
 * passed through, and the automatic backup's own.
 */
const COPY_FOLDERS = ['ImagePicker', 'ImageManipulator', 'DocumentPicker', 'Print', AUTO_BACKUP_CACHE];

/**
 * "Alle Daten löschen": the exports shared from the cache (`daylight-…`) and the copies the pickers
 * left there go too, so no journal or photo survives outside the database and the photo folder.
 */
export function deleteCachedCopies(): void {
  for (const item of Paths.cache.list()) {
    const ours = item instanceof File ? item.name.startsWith('daylight-') : COPY_FOLDERS.includes(item.name);
    if (!ours) continue;
    try {
      item.delete();
    } catch {
      // Android clears the cache on its own sooner or later; one stuck file must not stop the rest.
    }
  }
}
