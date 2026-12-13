import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { withLockSuspended } from '@/lib/lock/store';
import { filePhotoStore, photoUri } from '@/lib/photos/fileStore';
import DaylightBackup from '@/modules/daylight-backup';

import { writeArchiveParts } from './archive';
import type { ByteSource } from './zipReader';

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

/**
 * Writes a backup ZIP into `target` (a `content://` document or a `file://` path) natively, off the
 * JavaScript thread (`modules/daylight-backup`): `json` as `daylight.json`, the named photos under
 * `photos/`. A year of photos used to hold the app up for many seconds in JavaScript. Where the module
 * is missing (Expo Go, iOS, a desktop build) the same ZIP is built in JavaScript and written at once.
 */
export async function writeBackupZip(target: string, json: string, photos: readonly string[]): Promise<void> {
  if (DaylightBackup) {
    await DaylightBackup.writeZip(target, json, photos.map(photoUri));
    return;
  }
  const chunks: Uint8Array[] = [];
  writeArchiveParts(json, photos, filePhotoStore, (chunk) => chunks.push(chunk));
  const bytes = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  // A folder picked through Android's storage access can only be written as a whole.
  new File(target).write(bytes);
}

/**
 * Renames a file in its folder and resolves with the name it has afterwards (a provider may add
 * " (1)"). Natively for a folder picked through Android's storage access; elsewhere only `file://`.
 */
export async function renameFile(file: File, name: string): Promise<string> {
  if (DaylightBackup) return DaylightBackup.rename(file.uri, name);
  file.rename(name);
  return file.name;
}

/** Shares a backup ZIP, built natively in the cache. */
export async function shareBackupZip(name: string, json: string, photos: readonly string[]): Promise<void> {
  const file = cacheFile(name);
  file.create();
  await writeBackupZip(file.uri, json, photos);
  if (!(await Sharing.isAvailableAsync())) throw new ShareUnavailableError();
  await withLockSuspended(() => Sharing.shareAsync(file.uri, { mimeType: 'application/zip', dialogTitle: name }));
}

/**
 * Like `saveToPickedDirectory`, for a backup ZIP, written natively straight into the picked folder.
 * Android numbers a second file of the same name itself. A file that breaks off is removed again.
 */
export async function saveBackupZipToPickedDirectory(name: string, json: string, photos: readonly string[]): Promise<boolean> {
  const directory = await pickDirectory();
  if (!directory) return false;
  let file: File | null = null;
  try {
    file = directory.createFile(name, 'application/zip');
    await writeBackupZip(file.uri, json, photos);
  } catch (error) {
    console.warn('Writing to the picked folder failed', error);
    try {
      if (file?.exists) file.delete();
    } catch {
      // Half a file the folder will not give back; the error below says the save failed.
    }
    throw new FolderWriteError(error);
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

/**
 * A picked file, read piece by piece: a backup with years of photos can be hundreds of MB, more
 * than fits into memory at once. `dispose` closes it and deletes the picker's copy, which holds a
 * whole journal; the pending import calls it once it is done with the file.
 */
export interface PickedFile {
  name: string;
  source: ByteSource;
  dispose(): void;
}

/** Lets the user pick a file to import, or null when cancelled. */
export async function pickImportFile(): Promise<PickedFile | null> {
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
  const dispose = () => discardFile(asset.uri);
  try {
    const handle = file.open(FileMode.ReadOnly);
    const size = handle.size ?? file.size;
    const source: ByteSource = {
      size,
      read: (offset, length) => {
        handle.offset = offset;
        return handle.readBytes(length);
      },
    };
    return {
      name: asset.name,
      source,
      dispose: () => {
        try {
          handle.close();
        } catch {
          // Closed already.
        }
        dispose();
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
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

/**
 * At start no import is open, so a copy the document picker left belongs to none: the app ended
 * over an import preview (the copy stays until import or leaving, it is read from as needed). A
 * whole backup can be hundreds of MB.
 */
export function deletePickedCopies(): void {
  try {
    const folder = new Directory(Paths.cache, 'DocumentPicker');
    if (folder.exists) folder.delete();
  } catch {
    // Android clears the cache on its own sooner or later.
  }
}

/** Cache folders where the pickers, the image manipulator and the PDF printer leave copies of what passed through. */
const COPY_FOLDERS = ['ImagePicker', 'ImageManipulator', 'DocumentPicker', 'Print'];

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
