import { strToU8, unzipSync, zipSync } from 'fflate';

import { createEntry } from '@/db/repositories/entries';
import { setPhotos } from '@/db/repositories/photos';
import * as settingsRepository from '@/db/repositories/settings';
import { getSettings, updateSettings } from '@/db/repositories/settings';
import { createTestDb } from '@/db/testDb';
import { memoryPhotoStore, type PhotoStore } from '@/lib/photos/store';

import {
  AUTO_BACKUP_CHANGE_DELAY_MS,
  AUTO_BACKUP_KEEP,
  AUTO_BACKUP_REPLACE_DELAY_MS,
  AUTO_BACKUP_RETRY_MS,
  autoBackupDelay,
  autoBackupDue,
  hasAutoBackups,
  autoBackupFileName,
  classifyAutoBackupError,
  folderLabel,
  FOLDER_MISSING,
  isAutoBackupName,
  pruneAutoBackups,
  runAutoBackup,
  type BackupContent,
  type BackupFolder,
} from '../auto';
import { readImportBytes } from '../pending';

const DIR = 'content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FDaylight';

/**
 * A folder in memory. It builds the ZIP with fflate from `store`, where the app's folder hands JSON
 * and photo names to the native module (`modules/daylight-backup`); `contents` keeps what it got.
 * `noRename` stands for a provider that cannot rename.
 */
function memoryFolder(initial: Record<string, Uint8Array> = {}, store: PhotoStore = memoryPhotoStore()) {
  const files = new Map(Object.entries(initial));
  const contents = new Map<string, BackupContent>();
  const folder: BackupFolder & { files: Map<string, Uint8Array>; contents: Map<string, BackupContent>; gone: boolean; full: boolean; noRename: boolean } = {
    files,
    contents,
    gone: false,
    full: false,
    noRename: false,
    exists: () => !folder.gone,
    list: () => {
      if (folder.gone) throw new Error('does not exist');
      return [...files.keys()];
    },
    size: (name) => files.get(name)?.length ?? null,
    write: async (name, content) => {
      contents.set(name, content);
      const bytes =
        content.kind === 'json'
          ? strToU8(content.text)
          : zipSync({ 'daylight.json': strToU8(content.json), ...Object.fromEntries(content.photos.map((photo) => [`photos/${photo}`, store.read(photo)])) }, { level: 0 });
      // Like a full disk: the file is created, then the write breaks off.
      files.set(name, bytes.slice(0, 10));
      if (folder.full) throw new Error('ENOSPC (No space left on device)');
      files.set(name, bytes);
    },
    rename: async (from, to) => {
      const bytes = files.get(from);
      if (!bytes) throw new Error(`${from} does not exist`);
      if (folder.noRename) throw new Error('Unsupported operation');
      if (files.has(to)) throw new Error(`Renamed to ${to} (1)`);
      files.delete(from);
      files.set(to, bytes);
      const content = contents.get(from);
      if (content) contents.set(to, content);
    },
    remove: (name) => void files.delete(name),
  };
  return folder;
}

function setup() {
  const db = createTestDb();
  createEntry(db, { date: '2026-09-01', time: '20:30', mood_id: 2, note: 'Ein guter Tag' });
  updateSettings(db, { auto_backup_dir: DIR });
  return db;
}

const at = (iso: string) => new Date(iso);

describe('autoBackupFileName', () => {
  it('names by local date and time and is recognised as our own', () => {
    const name = autoBackupFileName(new Date(2026, 8, 5, 7, 3), true);
    expect(name).toBe('daylight-auto-2026-09-05-0703.zip');
    expect(isAutoBackupName(name)).toBe(true);
    expect(isAutoBackupName(autoBackupFileName(new Date(2026, 8, 5, 21, 30), false))).toBe(true);
  });

  it('never takes other files for its own', () => {
    for (const name of ['daylight-export-2026-09-05.zip', 'daylight-auto-2026-09-05-0703 (1).zip', 'notes.txt', 'daylight-auto-2026-09-05-0703.zip.bak', 'Daylight-auto-2026-09-05-0703.zip']) {
      expect([name, isAutoBackupName(name)]).toEqual([name, false]);
    }
  });
});

describe('autoBackupDue', () => {
  const now = at('2026-09-15T18:00:00');
  it('needs a folder', () => {
    expect(autoBackupDue({ dir: null, lastAt: null, triedAt: null, error: null }, now)).toBe(false);
  });

  it('also runs again on a day that already has a backup, to replace it', () => {
    expect(autoBackupDue({ dir: DIR, lastAt: null, triedAt: null, error: null }, now)).toBe(true);
    expect(autoBackupDue({ dir: DIR, lastAt: at('2026-09-15T07:00:00').toISOString(), triedAt: null, error: null }, now)).toBe(true);
  });

  it('waits an hour after a failure', () => {
    const tried = new Date(now.getTime() - AUTO_BACKUP_RETRY_MS + 60_000).toISOString();
    expect(autoBackupDue({ dir: DIR, lastAt: null, triedAt: tried, error: 'x' }, now)).toBe(false);
    const longAgo = new Date(now.getTime() - AUTO_BACKUP_RETRY_MS).toISOString();
    expect(autoBackupDue({ dir: DIR, lastAt: null, triedAt: longAgo, error: 'x' }, now)).toBe(true);
  });
});

describe('autoBackupDelay', () => {
  const now = at('2026-09-15T18:00:00');
  it('writes the first backup of a day soon and waits longer before replacing it', () => {
    expect(autoBackupDelay(null, now)).toBe(AUTO_BACKUP_CHANGE_DELAY_MS);
    expect(autoBackupDelay(at('2026-09-14T23:00:00').toISOString(), now)).toBe(AUTO_BACKUP_CHANGE_DELAY_MS);
    expect(autoBackupDelay(at('2026-09-15T07:00:00').toISOString(), now)).toBe(AUTO_BACKUP_REPLACE_DELAY_MS);
    expect(autoBackupDelay('broken', now)).toBe(AUTO_BACKUP_CHANGE_DELAY_MS);
  });
});

describe('runAutoBackup', () => {
  it('does nothing while it is off', async () => {
    const db = createTestDb();
    const folder = memoryFolder();
    expect(await runAutoBackup({ db, folder, store: memoryPhotoStore(), appVersion: '1.0.0' })).toBe('off');
    expect(folder.files.size).toBe(0);
  });

  it('writes the same JSON backup as the manual one, readable by the import', async () => {
    const db = setup();
    const folder = memoryFolder();
    const now = at('2026-09-15T18:00:00');
    expect(await runAutoBackup({ db, folder, store: memoryPhotoStore(), appVersion: '1.0.0', now })).toBe('written');
    const [name] = [...folder.files.keys()];
    expect(name).toBe('daylight-auto-2026-09-15-1800.json');
    const pending = readImportBytes(name!, folder.files.get(name!)!);
    expect(pending.kind === 'json' && pending.payload.entries.map((entry) => entry.note)).toEqual(['Ein guter Tag']);
    expect(getSettings(db)).toMatchObject({ auto_backup_at: now.toISOString(), auto_backup_error: null });
    expect(getSettings(db).auto_backup_hash).toBeTruthy();
  });

  it('writes a ZIP with the photos as real files once there are photos', async () => {
    const db = setup();
    const entry = createEntry(db, { date: '2026-09-02', time: '20:30', mood_id: 3 });
    setPhotos(db, entry.id, ['photo-a.jpg']);
    const photo = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
    const store = memoryPhotoStore({ 'photo-a.jpg': photo });
    const folder = memoryFolder({}, store);
    await runAutoBackup({ db, folder, store, appVersion: '1.0.0', now: at('2026-09-15T18:00:00') });
    const [name] = [...folder.files.keys()];
    expect(name).toMatch(/\.zip$/);
    const files = unzipSync(folder.files.get(name!)!);
    expect(Object.keys(files).sort()).toEqual(['daylight.json', 'photos/photo-a.jpg']);
    expect(files['photos/photo-a.jpg']).toEqual(photo);
    const pending = readImportBytes(name!, folder.files.get(name!)!);
    expect(pending.kind === 'json' && pending.photos?.get('photo-a.jpg')).toEqual(photo);
  });

  it('hands the folder the photos still there, and the same JSON as the manual backup', async () => {
    const db = setup();
    const entry = createEntry(db, { date: '2026-09-02', time: '20:30', mood_id: 3 });
    // photo-b was deleted with its file meanwhile; the row may still be there for a moment.
    setPhotos(db, entry.id, ['photo-a.jpg', 'photo-b.jpg']);
    const store = memoryPhotoStore({ 'photo-a.jpg': new Uint8Array([1]) });
    const folder = memoryFolder({}, store);
    expect(await runAutoBackup({ db, folder, store, appVersion: '1.0.0', now: at('2026-09-15T18:00:00') })).toBe('written');
    const content = folder.contents.get('daylight-auto-2026-09-15-1800.zip');
    expect(content?.kind === 'zip' && content.photos).toEqual(['photo-a.jpg']);
    expect(content?.kind === 'zip' && JSON.parse(content.json).entries.length).toBe(2);
  });

  it('gives up halfway when it is no longer wanted, leaving neither a file nor an error', async () => {
    const db = setup();
    const entry = createEntry(db, { date: '2026-09-02', time: '20:30', mood_id: 3 });
    setPhotos(db, entry.id, ['photo-a.jpg']);
    const store = memoryPhotoStore({ 'photo-a.jpg': new Uint8Array(500_000) });
    const folder = memoryFolder({ 'daylight-auto-2026-09-14-1800.json': new Uint8Array([1]) }, store);
    let pauses = 0;
    const result = await runAutoBackup({
      db,
      folder,
      store,
      appVersion: '1.0.0',
      now: at('2026-09-15T18:00:00'),
      pause: async () => void (pauses += 1),
      // "Alle Daten löschen" while the JSON is still being checked.
      stillWanted: () => pauses < 2,
      sliceMs: 0,
    });
    expect(result).toBe('cancelled');
    expect([...folder.files.keys()]).toEqual(['daylight-auto-2026-09-14-1800.json']);
    expect(getSettings(db)).toMatchObject({ auto_backup_error: null, auto_backup_hash: null, auto_backup_at: null });
  });

  it('leaves no backup behind when "Alle Daten löschen" comes while the file is copied into the folder', async () => {
    const db = setup();
    const folder = memoryFolder();
    let deleted = false;
    const write = folder.write;
    folder.write = async (...args) => {
      await write(...args);
      // The copy into the folder has finished just as the journal is deleted.
      deleted = true;
    };
    const result = await runAutoBackup({ db, folder, store: memoryPhotoStore(), appVersion: '1.0.0', now: at('2026-09-15T18:00:00'), stillWanted: () => !deleted });
    expect(result).toBe('cancelled');
    expect([...folder.files.keys()]).toEqual([]);
    expect(getSettings(db)).toMatchObject({ auto_backup_error: null, auto_backup_hash: null });
  });

  it('back up, change, next day: the evening entry replaces the day\'s file and nothing lags behind', async () => {
    const db = setup();
    const folder = memoryFolder();
    const store = memoryPhotoStore();
    expect(await runAutoBackup({ db, folder, store, appVersion: '1.0.0', now: at('2026-09-15T08:00:00') })).toBe('written');
    createEntry(db, { date: '2026-09-15', time: '20:30', mood_id: 1, note: 'Abend' });
    expect(await runAutoBackup({ db, folder, store, appVersion: '1.0.0', now: at('2026-09-15T20:31:00') })).toBe('written');
    expect([...folder.files.keys()]).toEqual(['daylight-auto-2026-09-15-2031.json']);
    const pending = readImportBytes('x.json', folder.files.get('daylight-auto-2026-09-15-2031.json')!);
    expect(pending.kind === 'json' && pending.payload.entries.map((entry) => entry.note)).toContain('Abend');
    // Opening the app the next morning finds nothing new to save.
    expect(await runAutoBackup({ db, folder, store, appVersion: '1.0.0', now: at('2026-09-16T08:00:00') })).toBe('unchanged');
    expect(await runAutoBackup({ db, folder, store, appVersion: '1.0.0', now: at('2026-09-16T08:05:00'), force: true })).toBe('written');
    expect([...folder.files.keys()].sort()).toEqual(['daylight-auto-2026-09-15-2031.json', 'daylight-auto-2026-09-16-0805.json']);
  });

  it('keeps a finished backup when storing its success fails', async () => {
    const db = setup();
    const folder = memoryFolder();
    const spy = jest.spyOn(settingsRepository, 'updateSettings').mockImplementationOnce(() => {
      throw new Error('database is locked');
    });
    try {
      expect(await runAutoBackup({ db, folder, store: memoryPhotoStore(), appVersion: '1.0.0', now: at('2026-09-15T18:00:00') })).toBe('failed');
    } finally {
      spy.mockRestore();
    }
    const file = folder.files.get('daylight-auto-2026-09-15-1800.json');
    expect(file && readImportBytes('x.json', file).kind).toBe('json');
    expect(getSettings(db).auto_backup_error).toBe('database is locked');
  });

  it('a nearly empty journal on a new phone does not push the real backups out of an old folder', async () => {
    const db = setup();
    const big = new Uint8Array(50_000);
    const real = Array.from({ length: AUTO_BACKUP_KEEP }, (_, i) => `daylight-auto-2026-08-0${i + 1}-2100.json`);
    const folder = memoryFolder(Object.fromEntries(real.map((name) => [name, big])));
    const store = memoryPhotoStore();
    expect(await runAutoBackup({ db, folder, store, appVersion: '1.0.0', now: at('2026-09-15T18:00:00') })).toBe('written');
    expect(real.every((name) => folder.files.has(name))).toBe(true);
    // Day after day one real backup, the newest of them, stays on top of the latest seven.
    for (let day = 16; day <= 25; day++) {
      createEntry(db, { date: `2026-09-${day}`, time: '20:30', mood_id: 2 });
      await runAutoBackup({ db, folder, store, appVersion: '1.0.0', now: at(`2026-09-${day}T21:00:00`) });
    }
    const own = [...folder.files.keys()].filter(isAutoBackupName).sort();
    expect(own).toHaveLength(AUTO_BACKUP_KEEP + 1);
    expect(own[0]).toBe(real.at(-1));
  });

  it('does not replace a far larger backup of the same day, from the old phone', async () => {
    const db = setup();
    const folder = memoryFolder({ 'daylight-auto-2026-09-15-0700.zip': new Uint8Array(50_000) });
    await runAutoBackup({ db, folder, store: memoryPhotoStore(), appVersion: '1.0.0', now: at('2026-09-15T18:00:00') });
    expect([...folder.files.keys()].sort()).toEqual(['daylight-auto-2026-09-15-0700.zip', 'daylight-auto-2026-09-15-1800.json']);
  });

  it(`keeps the newest ${AUTO_BACKUP_KEEP} of its own and never touches other files`, async () => {
    const db = setup();
    const foreign = { 'urlaub.jpg': new Uint8Array([1]), 'daylight-export-2026-01-01.json': new Uint8Array([2]), 'daylight-auto-2026-01-01-0800 (1).zip': new Uint8Array([3]) };
    const folder = memoryFolder(foreign);
    const store = memoryPhotoStore();
    for (let day = 1; day <= AUTO_BACKUP_KEEP + 3; day++) {
      createEntry(db, { date: `2026-10-${String(day).padStart(2, '0')}`, time: '20:30', mood_id: 2 });
      expect(await runAutoBackup({ db, folder, store, appVersion: '1.0.0', now: new Date(2026, 9, day, 21, 0) })).toBe('written');
    }
    const own = [...folder.files.keys()].filter(isAutoBackupName).sort();
    expect(own).toHaveLength(AUTO_BACKUP_KEEP);
    expect(own[0]).toBe('daylight-auto-2026-10-04-2100.json');
    expect(own.at(-1)).toBe('daylight-auto-2026-10-10-2100.json');
    for (const name of Object.keys(foreign)) expect(folder.files.has(name)).toBe(true);
  });

  it('records a missing folder and leaves the app alone', async () => {
    const db = setup();
    const folder = memoryFolder();
    folder.gone = true;
    const now = at('2026-09-15T18:00:00');
    expect(await runAutoBackup({ db, folder, store: memoryPhotoStore(), appVersion: '1.0.0', now })).toBe('failed');
    expect(getSettings(db)).toMatchObject({ auto_backup_error: FOLDER_MISSING, auto_backup_tried_at: now.toISOString(), auto_backup_at: null });
    expect(classifyAutoBackupError(getSettings(db).auto_backup_error!)).toBe('folder');
    // Within the hour the next save does not try again; after it, a working folder clears the error.
    expect(await runAutoBackup({ db, folder, store: memoryPhotoStore(), appVersion: '1.0.0', now: at('2026-09-15T18:30:00') })).toBe('throttled');
    folder.gone = false;
    expect(await runAutoBackup({ db, folder, store: memoryPhotoStore(), appVersion: '1.0.0', now: at('2026-09-15T19:30:00') })).toBe('written');
    expect(getSettings(db).auto_backup_error).toBeNull();
  });

  it('removes a half written file when the disk is full and keeps the older backups', async () => {
    const db = setup();
    const folder = memoryFolder();
    const store = memoryPhotoStore();
    await runAutoBackup({ db, folder, store, appVersion: '1.0.0', now: at('2026-09-14T18:00:00') });
    createEntry(db, { date: '2026-09-15', time: '20:30', mood_id: 1 });
    folder.full = true;
    expect(await runAutoBackup({ db, folder, store, appVersion: '1.0.0', now: at('2026-09-15T21:00:00') })).toBe('failed');
    expect([...folder.files.keys()]).toEqual(['daylight-auto-2026-09-14-1800.json']);
    expect(classifyAutoBackupError(getSettings(db).auto_backup_error!)).toBe('space');
  });

  it('a second run within the same minute replaces its own file instead of adding a copy', async () => {
    const db = setup();
    const folder = memoryFolder();
    const now = at('2026-09-15T18:00:00');
    await runAutoBackup({ db, folder, store: memoryPhotoStore(), appVersion: '1.0.0', now, force: true });
    await runAutoBackup({ db, folder, store: memoryPhotoStore(), appVersion: '1.0.0', now, force: true });
    expect([...folder.files.keys()]).toEqual(['daylight-auto-2026-09-15-1800.json']);
  });

  it('writes under a name that is no backup and renames the file only once it is complete', async () => {
    const db = setup();
    const folder = memoryFolder();
    const seen: string[][] = [];
    const write = folder.write;
    folder.write = async (...args) => {
      await write(...args);
      seen.push([...folder.files.keys()]);
    };
    expect(await runAutoBackup({ db, folder, store: memoryPhotoStore(), appVersion: '1.0.0', now: at('2026-09-15T18:00:00') })).toBe('written');
    expect(seen).toEqual([['daylight-auto-2026-09-15-1800.json.part']]);
    expect(isAutoBackupName('daylight-auto-2026-09-15-1800.json.part')).toBe(false);
    expect([...folder.files.keys()]).toEqual(['daylight-auto-2026-09-15-1800.json']);
  });

  it('a run cut off halfway (the app swiped away) leaves no backup, and the next run removes what it left', async () => {
    const db = setup();
    // What the folder held after the app was killed while writing; the older backup is fine.
    const folder = memoryFolder({
      'daylight-auto-2026-09-14-1800.json': strToU8('{}'),
      'daylight-auto-2026-09-15-0800.zip.part': new Uint8Array([0x50, 0x4b]),
      'daylight-auto-2026-09-15-0800.zip (1).part': new Uint8Array([0x50, 0x4b]),
      'notes.part': new Uint8Array([1]),
    });
    expect(hasAutoBackups(memoryFolder({ 'daylight-auto-2026-09-15-0800.zip.part': new Uint8Array(1) }))).toBe(false);
    expect(pruneAutoBackups(folder)).toEqual([]);
    expect(await runAutoBackup({ db, folder, store: memoryPhotoStore(), appVersion: '1.0.0', now: at('2026-09-16T18:00:00') })).toBe('written');
    expect([...folder.files.keys()].sort()).toEqual(['daylight-auto-2026-09-14-1800.json', 'daylight-auto-2026-09-16-1800.json', 'notes.part']);
  });

  it('removes what a cut off run left even when nothing changed since', async () => {
    const db = setup();
    const folder = memoryFolder();
    await runAutoBackup({ db, folder, store: memoryPhotoStore(), appVersion: '1.0.0', now: at('2026-09-15T18:00:00') });
    folder.files.set('daylight-auto-2026-09-15-1900.json.part', new Uint8Array([1]));
    expect(await runAutoBackup({ db, folder, store: memoryPhotoStore(), appVersion: '1.0.0', now: at('2026-09-15T20:00:00') })).toBe('unchanged');
    expect([...folder.files.keys()]).toEqual(['daylight-auto-2026-09-15-1800.json']);
  });

  it('writes straight under the name where the folder cannot rename, with photos too', async () => {
    const db = setup();
    const entry = createEntry(db, { date: '2026-09-02', time: '20:30', mood_id: 3 });
    setPhotos(db, entry.id, ['photo-a.jpg']);
    const store = memoryPhotoStore({ 'photo-a.jpg': new Uint8Array([1, 2]) });
    const folder = memoryFolder({}, store);
    folder.noRename = true;
    expect(await runAutoBackup({ db, folder, store, appVersion: '1.0.0', now: at('2026-09-15T18:00:00') })).toBe('written');
    expect([...folder.files.keys()]).toEqual(['daylight-auto-2026-09-15-1800.zip']);
    const pending = readImportBytes('x.zip', folder.files.get('daylight-auto-2026-09-15-1800.zip')!);
    expect(pending.kind === 'json' && pending.photos?.size).toBe(1);
  });

  it('keeps the older backups when neither renaming nor writing straight works', async () => {
    const db = setup();
    const folder = memoryFolder();
    const store = memoryPhotoStore();
    await runAutoBackup({ db, folder, store, appVersion: '1.0.0', now: at('2026-09-14T18:00:00') });
    createEntry(db, { date: '2026-09-15', time: '20:30', mood_id: 1 });
    folder.noRename = true;
    const write = folder.write;
    folder.write = async (name, content) => {
      if (!name.endsWith('.part')) folder.full = true;
      await write(name, content);
    };
    expect(await runAutoBackup({ db, folder, store, appVersion: '1.0.0', now: at('2026-09-15T21:00:00') })).toBe('failed');
    expect([...folder.files.keys()]).toEqual(['daylight-auto-2026-09-14-1800.json']);
    expect(readImportBytes('x.json', folder.files.get('daylight-auto-2026-09-14-1800.json')!).kind).toBe('json');
  });
});

describe('hasAutoBackups', () => {
  it('finds our own backups in a folder, and nothing in one that is gone', () => {
    expect(hasAutoBackups(memoryFolder({ 'daylight-auto-2026-09-15-0700.zip': new Uint8Array(1) }))).toBe(true);
    expect(hasAutoBackups(memoryFolder({ 'daylight-export-2026-09-15.json': new Uint8Array(1) }))).toBe(false);
    const gone = memoryFolder({ 'daylight-auto-2026-09-15-0700.zip': new Uint8Array(1) });
    gone.gone = true;
    expect(hasAutoBackups(gone)).toBe(false);
  });
});

describe('pruneAutoBackups', () => {
  it('goes on when one old file will not go', () => {
    const names = Array.from({ length: 9 }, (_, i) => `daylight-auto-2026-10-0${i + 1}-0800.json`);
    const folder = memoryFolder(Object.fromEntries(names.map((name) => [name, new Uint8Array([1])])));
    const remove = folder.remove;
    folder.remove = (name) => {
      if (name === names[0]) throw new Error('busy');
      remove(name);
    };
    expect(pruneAutoBackups(folder, null, 7)).toEqual(names.slice(0, 2));
    expect(folder.files.has(names[0]!)).toBe(true);
    expect(folder.files.has(names[1]!)).toBe(false);
  });
});

describe('folderLabel', () => {
  it('reads the path out of a tree URI', () => {
    expect(folderLabel(DIR)).toBe('Documents/Daylight');
    expect(folderLabel('content://com.android.externalstorage.documents/tree/primary%3A')).toBe('primary');
    expect(folderLabel('content://x/tree/1234-ABCD%3ASync%2FDiary')).toBe('Sync/Diary');
    expect(folderLabel('weird')).toBe('weird');
  });
});
