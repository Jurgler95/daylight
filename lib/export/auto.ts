import { getSettings, updateSettings } from '@/db/repositories/settings';
import type { Database } from '@/db/types';
import { toDateString } from '@/lib/dates';
import type { PhotoStore } from '@/lib/photos/store';

import { payloadPhotoNames, type ExportPayload } from './schema';
import { buildExport } from './serialize';
import { Cancelled, nextTurn, slicer, SLICE_MS } from './slices';

/**
 * The automatic backup: the same file as "Sicherung in Ordner speichern", written by the app itself
 * into a folder the user picked once. No background work: it runs when the app starts and after
 * changes (`useAutoBackup`), only when the data changed since the last one. One file per calendar
 * day: a later change on the same day replaces that day's file.
 */

/** How many automatic backups stay in the folder; older ones of our own go. */
export const AUTO_BACKUP_KEEP = 7;

/** After a failed attempt the next one waits this long, so a missing folder is not tried after every save. */
export const AUTO_BACKUP_RETRY_MS = 60 * 60 * 1000;

/** The first backup of a day follows a change after a few seconds (an entry, then its photo, make one run). */
export const AUTO_BACKUP_CHANGE_DELAY_MS = 3000;

/**
 * Replacing the day's file waits a minute after the last change, so a few edits in a row rewrite
 * the file (with photos the whole ZIP) once. When the app goes to the background it runs at once.
 */
export const AUTO_BACKUP_REPLACE_DELAY_MS = 60 * 1000;

/**
 * An old backup more than this many times the size of the new one is spared when the folder is
 * tidied: on a new phone, the nearly empty journal before the import must not push the real ones out.
 */
export const AUTO_BACKUP_SHRINK_FACTOR = 2;

/** Stored as the error when the folder is gone or the app lost its permission for it. */
export const FOLDER_MISSING = 'folder-missing';

/** `daylight-auto-YYYY-MM-DD-HHmm.zip` or `.json`. Only names like this (and their `.part`) are ever deleted. */
const OWN_NAME = /^daylight-auto-\d{4}-\d{2}-\d{2}-\d{4}\.(zip|json)$/;

export function isAutoBackupName(name: string): boolean {
  return OWN_NAME.test(name);
}

/**
 * A run writes under `<name>.part` and renames the file once it is complete, so a run cut off
 * halfway (the app swiped away) never leaves a file that looks like a backup. What such a run
 * leaves behind goes at the start of the next one.
 */
export function isPartialAutoBackupName(name: string): boolean {
  return name.startsWith('daylight-auto-') && name.endsWith('.part');
}

/** Local date and time in the name, so the files sort by age and read well in any file manager. */
export function autoBackupFileName(at: Date, zip: boolean): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `daylight-auto-${toDateString(at)}-${pad(at.getHours())}${pad(at.getMinutes())}.${zip ? 'zip' : 'json'}`;
}

/** The calendar day in one of our names, `YYYY-MM-DD`. */
function dayOfName(name: string): string {
  return name.slice('daylight-auto-'.length, 'daylight-auto-'.length + 10);
}

/**
 * What one backup file holds: without photos the JSON, with photos the JSON and the names of the
 * photo files for a ZIP (`daylight.json` plus `photos/`), which the folder writes natively.
 */
export type BackupContent = { kind: 'json'; text: string } | { kind: 'zip'; json: string; photos: string[] };

/** The picked folder, as far as the backup needs it. The app uses Android's storage access (`autoFolder.ts`), tests a map. */
export interface BackupFolder {
  /** False when the folder is gone or no longer granted. */
  exists(): boolean;
  /** Names of the files directly inside. */
  list(): string[];
  /** Size in bytes, or null when unknown. */
  size(name: string): number | null;
  /** Creates the file `name` and writes `content` into it; the type follows from the extension. */
  write(name: string, content: BackupContent): Promise<void>;
  /** Renames a file; throws when the folder cannot (some providers do not support it) or the name is taken. */
  rename(from: string, to: string): Promise<void>;
  remove(name: string): void;
}

/** Whether the folder already holds automatic backups, perhaps from another phone. */
export function hasAutoBackups(folder: BackupFolder): boolean {
  try {
    return folder.list().some(isAutoBackupName);
  } catch {
    return false;
  }
}

/** Characters of the JSON hashed between two checks of the slice. */
const HASH_PART = 32 * 1024;

/** FNV-1a over the JSON: cheap, and enough to tell whether anything changed. */
async function fingerprint(payload: ExportPayload, tick: () => Promise<void>): Promise<string> {
  const { exported_at: _e, ...data } = payload;
  const text = JSON.stringify(data);
  await tick();
  let hash = 0x811c9dc5;
  for (let start = 0; start < text.length; start += HASH_PART) {
    const end = Math.min(start + HASH_PART, text.length);
    for (let i = start; i < end; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    await tick();
  }
  return `${(hash >>> 0).toString(16)}-${text.length}`;
}

export interface AutoBackupState {
  dir: string | null;
  lastAt: string | null;
  triedAt: string | null;
  error: string | null;
}

/**
 * Pure throttle before any work: a folder is set and the last failure is an hour old. Whether the
 * data changed is checked afterwards, against the fingerprint.
 */
export function autoBackupDue(state: AutoBackupState, now: Date): boolean {
  if (!state.dir) return false;
  if (state.error && state.triedAt) {
    const tried = Date.parse(state.triedAt);
    if (!Number.isNaN(tried) && now.getTime() - tried < AUTO_BACKUP_RETRY_MS) return false;
  }
  return true;
}

/** How long a run waits after a change: short for the day's first backup, longer when it replaces one. */
export function autoBackupDelay(lastAt: string | null, now: Date): number {
  const last = lastAt ? new Date(lastAt) : null;
  const today = !!last && !Number.isNaN(last.getTime()) && toDateString(last) === toDateString(now);
  return today ? AUTO_BACKUP_REPLACE_DELAY_MS : AUTO_BACKUP_CHANGE_DELAY_MS;
}

/** Of the files about to go, the one to spare: the largest, if it is far larger than the new backup. */
function sparedForSize(folder: BackupFolder, doomed: string[], written: string): string | null {
  const reference = folder.size(written);
  if (!reference) return null;
  let spared: string | null = null;
  let largest = 0;
  for (const name of doomed) {
    const size = folder.size(name) ?? 0;
    if (size >= largest) {
      largest = size;
      spared = name;
    }
  }
  return largest > reference * AUTO_BACKUP_SHRINK_FACTOR ? spared : null;
}

/**
 * Tidies our own backups after `written`: the earlier files of its day go, and of the other days
 * the newest `keep` stay. One old file far larger than `written` is spared (a journal that shrank,
 * usually a new phone before the import), so at most `keep + 1` remain. Anything else in the folder
 * is never touched.
 */
export function pruneAutoBackups(folder: BackupFolder, written: string | null = null, keep = AUTO_BACKUP_KEEP): string[] {
  const own = folder.list().filter(isAutoBackupName).sort();
  const sameDay = written ? own.filter((name) => name !== written && dayOfName(name) === dayOfName(written)) : [];
  const rest = own.filter((name) => !sameDay.includes(name));
  const doomed = [...sameDay, ...rest.slice(0, Math.max(0, rest.length - keep))];
  const spared = written && doomed.length > 0 ? sparedForSize(folder, doomed, written) : null;
  const old = doomed.filter((name) => name !== spared);
  for (const name of old) {
    try {
      folder.remove(name);
    } catch {
      // A file that will not go stays until the next run; the new backup is written either way.
    }
  }
  return old;
}

/** Without photos the JSON, with photos a ZIP of the JSON and the photo files still there. */
export function backupContent(payload: ExportPayload, store: PhotoStore): BackupContent {
  const json = JSON.stringify(payload, null, 2);
  const photos = payloadPhotoNames(payload);
  if (photos.length === 0) return { kind: 'json', text: json };
  return { kind: 'zip', json, photos: photos.filter((name) => store.has(name)) };
}

function removeQuietly(folder: BackupFolder, name: string): void {
  try {
    if (folder.list().includes(name)) folder.remove(name);
  } catch {
    // The folder itself is the problem; nothing more to tidy.
  }
}

/** What runs cut off halfway left behind (`isPartialAutoBackupName`); one that will not go stays until the next run. */
function removePartials(folder: BackupFolder): void {
  for (const name of folder.list().filter(isPartialAutoBackupName)) {
    try {
      folder.remove(name);
    } catch {
      // Not a backup by its name, so it does no harm meanwhile.
    }
  }
}

/** `cancelled`: given up halfway (`stillWanted`), with nothing left behind in the folder. */
export type AutoBackupResult = 'off' | 'throttled' | 'unchanged' | 'written' | 'failed' | 'cancelled';

export interface AutoBackupOptions {
  db: Database;
  folder: BackupFolder;
  store: PhotoStore;
  appVersion: string;
  now?: Date;
  /** "Jetzt sichern": skips the wait after a failure and the unchanged check. */
  force?: boolean;
  /** How a run pauses between slices; `nextTurn` (none in the background) unless a test says otherwise. */
  pause?: () => Promise<void>;
  /** Checked after every pause: false gives the run up (the database or the folder changed meanwhile). */
  stillWanted?: () => boolean;
  /** Length of a slice; tests pass 0 to pause after every step. */
  sliceMs?: number;
}

/**
 * One run. Never throws: a failure is stored in the settings for "Automatische Sicherung" to show,
 * and the app carries on. The new file is complete before old ones, today's earlier one among them,
 * are deleted. The ZIP with the photos is written natively off the JavaScript thread (`autoFolder.ts`),
 * and the fingerprint of the JSON in slices of `SLICE_MS` (`slices.ts`), so the app stays usable.
 * The file is written as `….part` and renamed once complete.
 */
export async function runAutoBackup({
  db,
  folder,
  store,
  appVersion,
  now = new Date(),
  force = false,
  pause = nextTurn,
  stillWanted = () => true,
  sliceMs = SLICE_MS,
}: AutoBackupOptions): Promise<AutoBackupResult> {
  const settings = getSettings(db);
  const state: AutoBackupState = {
    dir: settings.auto_backup_dir,
    lastAt: settings.auto_backup_at,
    triedAt: settings.auto_backup_tried_at,
    error: settings.auto_backup_error,
  };
  if (!state.dir) return 'off';
  if (!force && !autoBackupDue(state, now)) return 'throttled';
  const at = now.toISOString();

  /** The file being written, removed again if the write breaks off. */
  let name: string | null = null;
  let written: string | null = null;
  try {
    if (!folder.exists()) throw new Error(FOLDER_MISSING);
    removePartials(folder);
    const tick = slicer(pause, stillWanted, sliceMs);
    const payload = buildExport(db, appVersion, at);
    await tick();
    const hash = await fingerprint(payload, tick);
    if (!force && hash === settings.auto_backup_hash && !state.error) return 'unchanged';
    const content = backupContent(payload, store);
    const fileName = autoBackupFileName(now, content.kind === 'zip');
    const part = `${fileName}.part`;
    name = part;
    await folder.write(part, content);
    // The copy into the folder takes a while: "Alle Daten löschen" meanwhile leaves no backup of the
    // journal just deleted, and the closed database is not asked to store anything.
    if (!stillWanted()) throw new Cancelled();
    // A run within the same minute ("Jetzt sichern" twice) replaces its own file instead of getting
    // " (1)". Only this one goes before the rename: the same day's older ones are tidied afterwards.
    if (folder.list().includes(fileName)) folder.remove(fileName);
    try {
      await folder.rename(part, fileName);
    } catch {
      // A provider that cannot rename: written straight under its name, as before the `.part`.
      name = fileName;
      removeQuietly(folder, part);
      await folder.write(fileName, content);
    }
    // Complete now: from here on no failure may delete it.
    name = null;
    written = fileName;
    updateSettings(db, { auto_backup_at: at, auto_backup_tried_at: at, auto_backup_error: null, auto_backup_hash: hash });
  } catch (error) {
    // Half a file is worse than none: it would look like a backup and fail on restore.
    if (name) removeQuietly(folder, name);
    // Given up on purpose: the database may be gone already, and there is no failure to show.
    if (error instanceof Cancelled) return 'cancelled';
    const message = error instanceof Error ? error.message : String(error);
    try {
      updateSettings(db, { auto_backup_tried_at: at, auto_backup_error: message.slice(0, 300) || 'unknown' });
    } catch {
      // Even the settings could not be written; the next start tries again.
    }
    return 'failed';
  }
  try {
    pruneAutoBackups(folder, written);
  } catch {
    // Old files staying a little longer is harmless.
  }
  return 'written';
}

export type AutoBackupError = 'folder' | 'space' | 'other';

/** What the settings screen says about a stored error. */
export function classifyAutoBackupError(message: string): AutoBackupError {
  if (message === FOLDER_MISSING || /permission|denied|securityexception|not found|does not exist|no such/i.test(message)) return 'folder';
  if (/ENOSPC|no space|not enough space|storage full|disk full/i.test(message)) return 'space';
  return 'other';
}

/**
 * Readable folder name from a tree URI of Android's folder picker:
 * `content://…/tree/primary%3ADocuments%2FDaylight` becomes `Documents/Daylight`.
 */
export function folderLabel(uri: string): string {
  const match = /\/tree\/([^/]+)/.exec(uri);
  if (!match?.[1]) return uri;
  let id: string;
  try {
    id = decodeURIComponent(match[1]);
  } catch {
    return uri;
  }
  const colon = id.indexOf(':');
  const path = colon >= 0 ? id.slice(colon + 1) : id;
  return path || id.replace(/:$/, '');
}
