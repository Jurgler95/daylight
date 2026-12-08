import { strFromU8, strToU8, Zip, ZipDeflate, ZipPassThrough } from 'fflate';

import type { PhotoStore } from '@/lib/photos/store';

import { parseImport } from './import';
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
export function readBackupArchive(files: ReadonlyMap<string, Uint8Array>): { payload: ExportPayload; photos: Map<string, Uint8Array> } {
  const json = files.get(ARCHIVE_JSON);
  if (!json) throw new BackupArchiveError(`${ARCHIVE_JSON} fehlt`);
  const photos = new Map<string, Uint8Array>();
  for (const [name, bytes] of files) {
    if (name.startsWith(ARCHIVE_PHOTOS) && name.length > ARCHIVE_PHOTOS.length) photos.set(name.slice(ARCHIVE_PHOTOS.length), bytes);
  }
  return { payload: parseImport(strFromU8(json)), photos };
}

/** Photos go into the ZIP in parts of this size, so one step of the CRC stays short on a phone. */
const PHOTO_PART = 128 * 1024;

/**
 * The archive as steps: it yields after the JSON and after each part of a photo, so the automatic
 * backup can pause between them and the app keeps answering taps. One photo in memory at a time.
 * Photos are stored as they are (JPEG does not shrink further), the JSON is compressed.
 */
export function* backupArchiveSteps(payload: ExportPayload, store: PhotoStore, write: (chunk: Uint8Array) => void): Generator<void, void> {
  let failure: Error | null = null;
  const zip = new Zip((error, chunk) => {
    if (error) failure = error;
    else write(chunk);
  });
  const json = new ZipDeflate(ARCHIVE_JSON, { level: 6 });
  zip.add(json);
  json.push(strToU8(JSON.stringify(payload, null, 2)), true);
  if (failure) throw failure;
  yield;
  for (const photo of payload.entry_photos) {
    // Looked up right before reading: a pause may lie between two photos.
    if (!store.has(photo.file_name)) continue;
    const bytes = store.read(photo.file_name);
    const file = new ZipPassThrough(ARCHIVE_PHOTOS + photo.file_name);
    zip.add(file);
    if (bytes.length === 0) file.push(bytes, true);
    for (let offset = 0; offset < bytes.length; offset += PHOTO_PART) {
      const end = Math.min(offset + PHOTO_PART, bytes.length);
      file.push(bytes.subarray(offset, end), end === bytes.length);
      if (failure) throw failure;
      yield;
    }
  }
  zip.end();
  if (failure) throw failure;
}

/** Streams the archive to `write` in chunks, all at once; the tests build their archives with it. */
export function writeBackupArchive(payload: ExportPayload, store: PhotoStore, write: (chunk: Uint8Array) => void): void {
  const steps = backupArchiveSteps(payload, store, write);
  while (!steps.next().done);
}

/** The archive as a fill for a file written in chunks, with `tick` between the steps (`slices.ts`). */
export function fillArchive(payload: ExportPayload, store: PhotoStore, tick: () => Promise<void>): (write: (chunk: Uint8Array) => void) => Promise<void> {
  return async (write) => {
    const steps = backupArchiveSteps(payload, store, write);
    while (!steps.next().done) await tick();
  };
}

export function archiveFileName(date: string): string {
  return `daylight-export-${date}.zip`;
}
