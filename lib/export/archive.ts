import { strFromU8, strToU8, Zip, ZipDeflate, ZipPassThrough } from 'fflate';

import type { PhotoStore } from '@/lib/photos/store';

import { parseImport } from './import';
import { selectFiles } from './zipReader';
import type { ExportPayload } from './schema';

/**
 * A backup with photos is a ZIP: the JSON as `daylight.json`, every photo under `photos/`. Without
 * photos the backup stays a plain JSON file, as it always was.
 */

export const ARCHIVE_JSON = 'daylight.json';
export const ARCHIVE_PHOTOS = 'photos/';

export class BackupArchiveError extends Error {
  override readonly name = 'BackupArchiveError';
}

export function isBackupArchive(files: ReadonlyMap<string, Uint8Array>): boolean {
  return files.has(ARCHIVE_JSON);
}

/** The JSON validated as always, plus the photo bytes by file name. */
export function readBackupArchive(files: ReadonlyMap<string, Uint8Array>): { payload: ExportPayload; photos: ReadonlyMap<string, Uint8Array> } {
  const json = files.get(ARCHIVE_JSON);
  if (!json) throw new BackupArchiveError(`${ARCHIVE_JSON} fehlt`);
  // Read lazily when the archive is: each photo only once the import writes it.
  const photos = selectFiles(files, (name) => (name.startsWith(ARCHIVE_PHOTOS) && name.length > ARCHIVE_PHOTOS.length ? name.slice(ARCHIVE_PHOTOS.length) : null));
  return { payload: parseImport(strFromU8(json)), photos };
}

/**
 * Streams the archive to `write` in chunks, one photo in memory at a time. Photos are stored as they
 * are (JPEG does not shrink further), the JSON is compressed. On Android the app writes the same
 * layout natively (`modules/daylight-backup`); this is the way where that module is missing.
 */
export function writeBackupArchive(payload: ExportPayload, store: PhotoStore, write: (chunk: Uint8Array) => void): void {
  const photos = payload.entry_photos.map((photo) => photo.file_name).filter((name) => store.has(name));
  writeArchiveParts(JSON.stringify(payload, null, 2), photos, store, write);
}

/** Like `writeBackupArchive`, from the JSON already written and the names of the photos to take along. */
export function writeArchiveParts(json: string, photos: readonly string[], store: PhotoStore, write: (chunk: Uint8Array) => void): void {
  let failure: Error | null = null;
  const zip = new Zip((error, chunk) => {
    if (error) failure = error;
    else write(chunk);
  });
  const entry = new ZipDeflate(ARCHIVE_JSON, { level: 6 });
  zip.add(entry);
  entry.push(strToU8(json), true);
  for (const name of photos) {
    if (!store.has(name)) continue;
    const file = new ZipPassThrough(ARCHIVE_PHOTOS + name);
    zip.add(file);
    file.push(store.read(name), true);
  }
  zip.end();
  if (failure) throw failure;
}

export function archiveFileName(date: string): string {
  return `daylight-export-${date}.zip`;
}
