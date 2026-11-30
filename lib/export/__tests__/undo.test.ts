import { createEntry, createExperiment, getSettings, listExperiments, listHealthDays, listMoods, replaceHealthDays, setPhotos, updateEntry, updateSettings } from '@/db/repositories';
import { countRows } from '@/db/repositories/maintenance';
import { createTestDb } from '@/db/testDb';
import type { DateString } from '@/lib/dates';
import { memoryPhotoStore, sweepPhotos } from '@/lib/photos/store';

import { writeBackupArchive } from '../archive';
import { importWithUndo } from '../importWithUndo';
import { readImportBytes, readImportFile } from '../pending';
import { buildExport } from '../serialize';
import {
  entriesChangedSince,
  readImportUndo,
  removeImportUndo,
  saveImportUndo,
  tidyImportUndo,
  undoImport,
  undoPhotoNames,
  UndoUnavailableError,
  UNDO_MAX_AGE_DAYS,
  type UndoFile,
  type UndoStorage,
} from '../undo';

function memoryUndoStorage(): UndoStorage & { files: Map<UndoFile, string>; failWrite?: UndoFile; failRemove?: UndoFile } {
  const files = new Map<UndoFile, string>();
  const storage: UndoStorage & { files: Map<UndoFile, string>; failWrite?: UndoFile; failRemove?: UndoFile } = {
    files,
    read: (name) => files.get(name) ?? null,
    write: (name, text) => {
      if (storage.failWrite === name) throw new Error('voll');
      files.set(name, text);
    },
    remove: (name) => {
      if (storage.failRemove === name) throw new Error('gesperrt');
      files.delete(name);
    },
  };
  return storage;
}

const CSV = '﻿full_date,date,weekday,time,mood,activities,note_title,note\n2026-10-02,2. Oktober,Freitag,20:00,Gut,"Sport","",""\n2026-10-01,1. Oktober,Donnerstag,20:00,Mies,"","",""';

function journal() {
  const db = createTestDb();
  const store = memoryPhotoStore({ 'photo-a.jpg': new Uint8Array([1]) });
  const mood = listMoods(db)[0]!.id;
  const first = createEntry(db, { date: '2026-09-01', time: '20:00', mood_id: mood, note: 'Eins' });
  setPhotos(db, first.id, ['photo-a.jpg']);
  return { db, store, mood };
}

/** A Daylight backup of another journal, as a ZIP with one photo of its own. */
function otherBackup(prepare?: (db: ReturnType<typeof createTestDb>) => void): Uint8Array {
  const other = createTestDb();
  const otherStore = memoryPhotoStore({ 'photo-b.jpg': new Uint8Array([2]) });
  const entry = createEntry(other, { date: '2026-08-01', time: '09:00', mood_id: listMoods(other)[0]!.id });
  setPhotos(other, entry.id, ['photo-b.jpg']);
  prepare?.(other);
  const chunks: Uint8Array[] = [];
  writeBackupArchive(buildExport(other, '1.0.0', 'X'), otherStore, (chunk) => chunks.push(chunk));
  return Buffer.concat(chunks);
}

const undoOptions = (storage: UndoStorage) => ({ storage, appVersion: '1.0.0' });

describe('import undo', () => {
  it('takes a merged CSV import back out', () => {
    const { db, store } = journal();
    const storage = memoryUndoStorage();
    const before = buildExport(db, '1.0.0', 'X');
    expect(importWithUndo(db, readImportFile('export.csv', CSV), { mode: 'merge', store }, undoOptions(storage))).toEqual({ added: 2, undoable: true });
    expect(countRows(db).entries).toBe(3);
    expect(readImportUndo(storage)?.fileName).toBe('export.csv');

    undoImport(db, storage, { store });
    expect(buildExport(db, '1.0.0', 'X')).toEqual(before);
    expect(readImportUndo(storage)).toBeNull();
    expect(storage.files.size).toBe(0);
  });

  it('brings back what a replace deleted, photo files and experiments included, and sweeps what the import brought', () => {
    const { db, store } = journal();
    createExperiment(db, { title: 'Kein Kaffee', start_date: '2026-08-20', days: 14, check_in: true }, '2026-09-01' as DateString);
    updateSettings(db, { first_day_of_week: 0 });
    const before = buildExport(db, '1.0.0', 'X');

    const storage = memoryUndoStorage();
    importWithUndo(db, readImportBytes('backup.zip', otherBackup()), { mode: 'replace', store }, undoOptions(storage));
    expect(listExperiments(db)).toHaveLength(0);
    expect(getSettings(db).first_day_of_week).toBe(1);
    // The old photo is no entry's any more, but the import's cleanup and every later one spare it.
    expect([...store.files.keys()].sort()).toEqual(['photo-a.jpg', 'photo-b.jpg']);
    sweepPhotos(db, store, undoPhotoNames(storage));
    expect(store.files.has('photo-a.jpg')).toBe(true);

    undoImport(db, storage, { store });
    expect(buildExport(db, '1.0.0', 'X')).toEqual(before);
    expect(listExperiments(db).map((experiment) => experiment.title)).toEqual(['Kein Kaffee']);
    expect([...store.files.keys()]).toEqual(['photo-a.jpg']);
  });

  it('switches health data in backups back off when the import had switched it on', () => {
    const { db, store } = journal();
    const bytes = otherBackup((other) => {
      replaceHealthDays(other, '2026-08-01', '2026-08-01', [{ date: '2026-08-01', steps: 5000, sleep_minutes: 420, resting_hr: null, exercise_minutes: null }]);
      updateSettings(other, { health_in_backup: true });
    });
    const storage = memoryUndoStorage();
    importWithUndo(db, readImportBytes('backup.zip', bytes), { mode: 'merge', store }, undoOptions(storage));
    expect(getSettings(db).health_in_backup).toBe(true);

    undoImport(db, storage, { store });
    expect(getSettings(db).health_in_backup).toBe(false);
    // The health days themselves are no part of the journal and stay.
    expect(listHealthDays(db)).toHaveLength(1);
  });

  it('keeps no undo, not even an older one, when it cannot be saved', () => {
    const { db, store } = journal();
    const storage = memoryUndoStorage();
    importWithUndo(db, readImportFile('first.csv', CSV), { mode: 'merge', store }, undoOptions(storage));
    storage.failWrite = 'snapshot';
    const second = CSV.replace('2026-10-02', '2026-10-05');
    expect(importWithUndo(db, readImportFile('second.csv', second), { mode: 'merge', store }, undoOptions(storage))).toEqual({ added: 1, undoable: false });
    expect(readImportUndo(storage)).toBeNull();
  });

  it('offers nothing after the app ended between the two files, and tidies the leftover', () => {
    const { db, store } = journal();
    const storage = memoryUndoStorage();
    importWithUndo(db, readImportFile('first.csv', CSV), { mode: 'merge', store }, undoOptions(storage));
    // The second import's snapshot is written, its info is not: the first info must not stay beside it.
    storage.failWrite = 'info';
    expect(() => saveImportUndo(storage, buildExport(db, '1.0.0'), { doneAt: new Date().toISOString(), fileName: 'x', added: 1, healthInBackup: false })).toThrow('voll');
    expect(readImportUndo(storage)).toBeNull();
    expect(storage.files.has('snapshot')).toBe(true);
    tidyImportUndo(storage);
    expect(storage.files.size).toBe(0);
  });

  it('says so when "Alle Daten löschen" cannot remove the snapshot', () => {
    const { db } = journal();
    const storage = memoryUndoStorage();
    saveImportUndo(storage, buildExport(db, '1.0.0'), { doneAt: new Date().toISOString(), fileName: 'x', added: 1, healthInBackup: false });
    storage.failRemove = 'snapshot';
    expect(() => removeImportUndo(storage)).toThrow('gesperrt');
    expect(storage.files.has('info')).toBe(false);
    storage.failRemove = undefined;
    removeImportUndo(storage);
    expect(storage.files.size).toBe(0);
  });

  it('counts the entries changed after the import', () => {
    const { db, mood } = journal();
    const doneAt = new Date(Date.now() - 60_000).toISOString();
    expect(entriesChangedSince(db, doneAt)).toBe(1);
    expect(entriesChangedSince(db, new Date(Date.now() + 60_000).toISOString())).toBe(0);
    const later = createEntry(db, { date: '2026-09-03', time: '08:00', mood_id: mood });
    updateEntry(db, later.id, { note: 'Neu' });
    expect(entriesChangedSince(db, doneAt)).toBe(2);
  });

  it('is gone after a month, and then spares no photo', () => {
    const { db } = journal();
    const storage = memoryUndoStorage();
    const doneAt = new Date('2026-11-01T10:00:00Z');
    saveImportUndo(storage, buildExport(db, '1.0.0'), { doneAt: doneAt.toISOString(), fileName: 'x.csv', added: 1, healthInBackup: false });
    const inTime = new Date(doneAt.getTime() + (UNDO_MAX_AGE_DAYS - 1) * 86_400_000);
    const late = new Date(doneAt.getTime() + (UNDO_MAX_AGE_DAYS + 1) * 86_400_000);
    expect(readImportUndo(storage, inTime)?.fileName).toBe('x.csv');
    expect(readImportUndo(storage, late)).toBeNull();
    expect(undoPhotoNames(storage, late).size).toBe(0);
    expect(() => undoImport(db, storage, {}, late)).toThrow(UndoUnavailableError);
    tidyImportUndo(storage, inTime);
    expect(storage.files.size).toBe(2);
    tidyImportUndo(storage, late);
    expect(storage.files.size).toBe(0);
  });

  it('offers nothing for a broken or missing file', () => {
    const { db } = journal();
    const storage = memoryUndoStorage();
    expect(readImportUndo(storage)).toBeNull();
    storage.write('info', '{"version":1');
    expect(readImportUndo(storage)).toBeNull();
    tidyImportUndo(storage);
    expect(storage.files.size).toBe(0);
    // Info without its snapshot: nothing is touched.
    storage.write('info', JSON.stringify({ version: 1, doneAt: new Date().toISOString(), fileName: 'x', added: 1, photos: [], healthInBackup: false }));
    expect(() => undoImport(db, storage)).toThrow(UndoUnavailableError);
    expect(countRows(db).entries).toBe(1);
  });
});
