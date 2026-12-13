import { strFromU8 } from 'fflate';
import { create } from 'zustand';

import type { Database } from '@/db/types';
import { applyDaylioImport, type ImportMode } from '@/lib/daylio/apply';
import { DAYLIO_BACKUP_ENTRY, openZipFiles, parseDaylioBackupFiles } from '@/lib/daylio/backup';
import { parseDaylioCsv, type ParsedDaylio } from '@/lib/daylio/parse';
import type { ImportChoices } from '@/lib/daylio/plan';
import { writePhotos, type PhotoStore } from '@/lib/photos/store';
import { isPixelsBackup, parsePixels } from '@/lib/pixels/parse';

import { isBackupArchive, readBackupArchive } from './archive';
import { detectFormat } from './detect';
import { applyImport, parseImport, parseImportValue } from './import';
import { ImportFormatError, type ImportFormatCode } from './migrateFormat';
import type { ExportPayload } from './schema';
import { memorySource, sourceIsZip, type ByteSource } from './zipReader';

/**
 * A picked file, parsed and validated, waiting in the import preview. `csv` covers every file of
 * another app (Daylio's CSV and `.daylio` backup, a Pixels backup), all read into the same records;
 * `json` a Daylight backup, with photos when it was a ZIP.
 */
export type PendingImport = (
  | { kind: 'csv'; name: string; parsed: ParsedDaylio }
  | { kind: 'json'; name: string; payload: ExportPayload; photos?: ReadonlyMap<string, Uint8Array> }
) & {
  /** Closes the picked file the photos are still read from; called once the import is done with it. */
  dispose?: () => void;
};

export class UnknownFormatError extends Error {
  override readonly name = 'UnknownFormatError';
}

/**
 * The text for a file that could not be read, one message style for every case: a file that is no
 * backup at all, one from a newer app version, and everything else (broken JSON, a backup that fails
 * validation, a damaged ZIP or CSV) as damaged. Raw parser messages never reach the screen.
 */
export function importErrorKey(error: unknown): `settings.importError.${ImportFormatCode}` {
  if (error instanceof UnknownFormatError) return 'settings.importError.notBackup';
  if (error instanceof ImportFormatError) return `settings.importError.${error.code}`;
  return 'settings.importError.damaged';
}

/** Like `readImportFile`, for the raw bytes: a ZIP is a Daylio or Daylight backup, anything else is text. */
export function readImportBytes(name: string, bytes: Uint8Array): PendingImport {
  return readImportSource(name, memorySource(bytes));
}

/**
 * Like `readImportBytes`, for a file read piece by piece. Of a ZIP only the directory and the data
 * file are read now; its photos stay in the file until the import writes them, one at a time.
 */
export function readImportSource(name: string, source: ByteSource): PendingImport {
  if (!sourceIsZip(source)) return readImportFile(name, strFromU8(source.read(0, source.size)));
  const files = openZipFiles(source);
  if (files.has(DAYLIO_BACKUP_ENTRY)) return { kind: 'csv', name, parsed: parseDaylioBackupFiles(files) };
  if (!isBackupArchive(files)) throw new UnknownFormatError(name);
  const { payload, photos } = readBackupArchive(files);
  return { kind: 'json', name, payload, photos };
}

/** JSON of any shape; whatever does not parse goes on to `parseImport`, which says why. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text.startsWith('\uFEFF') ? text.slice(1) : text);
  } catch {
    return null;
  }
}

/** Detects the format and parses the whole file. Throws on anything unreadable; never touches the database. */
export function readImportFile(name: string, text: string): PendingImport {
  const format = detectFormat(text);
  if (format === 'json' || format === 'json-list') {
    // A Pixels backup is JSON too; it is told apart by its shape, never by the name.
    const value = parseJson(text);
    if (isPixelsBackup(value)) return { kind: 'csv', name, parsed: parsePixels(value) };
    if (format === 'json-list') throw new UnknownFormatError(name);
    // Unreadable JSON goes through `parseImport` once more, so the error is the one it always was.
    return { kind: 'json', name, payload: value === null ? parseImport(text) : parseImportValue(value) };
  }
  if (format === 'daylio-csv') return { kind: 'csv', name, parsed: parseDaylioCsv(text) };
  throw new UnknownFormatError(name);
}

export interface ApplyOptions {
  mode: ImportMode;
  choices?: ImportChoices;
  skipErrors?: boolean;
  /** Where photos go; without one, a file's photos are left out. */
  store?: PhotoStore;
  /** Photo files the cleanup after the import must leave, those of saved drafts (`savedDraftPhotos`). */
  keep?: ReadonlySet<string>;
}

/** Writes a pending import in one transaction and returns how many entries were added. */
export function applyPendingImport(db: Database, file: PendingImport, options: ApplyOptions): number {
  if (file.kind === 'json') return applyImport(db, file.payload, options.mode, { store: options.store, files: file.photos, keep: options.keep }).added;
  return applyDaylioImport(db, file.parsed, options).added;
}

/** Hands the parsed file from "Mehr" to the preview screen. A file it lets go of is closed. */
export const usePendingImport = create<{ file: PendingImport | null; set: (file: PendingImport | null) => void }>((set, get) => ({
  file: null,
  set: (file) => {
    const previous = get().file;
    if (previous && previous !== file) previous.dispose?.();
    set({ file });
  },
}));

/** The photos of a pending import that are not on the device yet, each once, in the order of the file. */
export function photosToWrite(file: PendingImport, store: PhotoStore): string[] {
  const names =
    file.kind === 'csv'
      ? file.parsed.entries.flatMap((entry) => entry.photos).filter((name) => file.parsed.photoFiles?.has(name))
      : file.payload.entry_photos.map((photo) => photo.file_name).filter((name) => file.photos?.has(name));
  return [...new Set(names)].filter((name) => !store.has(name));
}

/** Gives the screen a moment to draw, so a long run of work shows progress instead of freezing. */
export const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Writes the photos of a pending import one at a time, yielding about every frame so the screen can
 * show `onProgress`. The import that follows finds them in place and only writes the entries. Stops
 * without error once `cancelled` says so; what was written by then is swept by the caller.
 */
export async function writePendingPhotos(
  file: PendingImport,
  store: PhotoStore,
  options: { onProgress?: (done: number, total: number) => void; cancelled?: () => boolean; frameMs?: number } = {},
): Promise<boolean> {
  const files = file.kind === 'csv' ? file.parsed.photoFiles : file.photos;
  const names = photosToWrite(file, store);
  const frameMs = options.frameMs ?? 16;
  options.onProgress?.(0, names.length);
  let since = Date.now();
  for (let index = 0; index < names.length; index++) {
    if (options.cancelled?.()) return false;
    writePhotos(store, files!, [names[index]!]);
    if (Date.now() - since >= frameMs || index === names.length - 1) {
      options.onProgress?.(index + 1, names.length);
      await yieldToUi();
      since = Date.now();
    }
  }
  return !options.cancelled?.();
}
