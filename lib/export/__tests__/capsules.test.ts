import { strToU8, zipSync } from 'fflate';

import { createEntry, getSettings, listCapsules, listMoods, openCapsule, readCapsuleRows, sealCapsule, setAnswer, setOutcome, setPhotos, updateSettings, deferCapsule, type NewCapsule } from '@/db/repositories';
import { countRows, deleteAllData } from '@/db/repositories/maintenance';
import { createTestDb } from '@/db/testDb';
import type { DateString } from '@/lib/dates';
import i18n from '@/lib/i18n';
import { memoryPhotoStore, sweepPhotos } from '@/lib/photos/store';

import { writeBackupArchive } from '../archive';
import { runAutoBackup, type BackupContent, type BackupFolder } from '../auto';
import { applyImport, buildExport, parseImport, previewImport } from '../index';
import { importWithUndo } from '../importWithUndo';
import { photosToWrite, readImportBytes, readImportFile } from '../pending';
import type { ExportPayload } from '../schema';
import { lostText, summaryText, undoLossText } from '../summary';
import { capsulesChangedSince, readImportUndo, undoImport, undoPhotoNames, type UndoFile, type UndoStorage } from '../undo';

type Db = ReturnType<typeof createTestDb>;
const day = (value: string) => value as DateString;
const WRITTEN = day('2026-12-09');
const DUE = day('2027-12-09');
const SEALED_AT = '2026-12-09T20:00:00.000Z';
const OPENED_AT = '2027-12-09T18:00:00.000Z';
/** Stands out wherever it would turn up. */
const WORD = 'Xylophon';
const CSV = '﻿full_date,date,weekday,time,mood,activities,note_title,note\n2026-10-02,2. Oktober,Freitag,20:00,Gut,"Sport","",""';
const PHOTOS = { 'photo-e.jpg': new Uint8Array([9]), 'photo-a.jpg': new Uint8Array([1]), 'photo-b.jpg': new Uint8Array([2]) };

const seal = (db: Db, patch: Partial<NewCapsule> = {}, now = SEALED_AT, written = WRITTEN) =>
  sealCapsule(db, { body: `${WORD} am Morgen`, open_on: DUE, predictions: [], questions: [], photos: [], ...patch }, written, now);

/** A sealed letter with everything, an opened one with answers, and the answer to it. */
function journal() {
  const db = createTestDb();
  const store = memoryPhotoStore({ ...PHOTOS });
  const entry = createEntry(db, { date: '2026-09-01', time: '20:00', mood_id: listMoods(db)[0]!.id });
  setPhotos(db, entry.id, ['photo-e.jpg']);
  const sealed = seal(db, { predictions: [`${WORD} gelernt`, 'Umgezogen'], questions: [`Noch ${WORD}?`], photos: ['photo-b.jpg', 'photo-a.jpg'] });
  const old = seal(db, { body: 'Alt', open_on: day('2026-06-01'), predictions: ['Meer'], questions: ['Wie geht es dir?'] }, '2026-01-01T10:00:00.000Z', day('2026-01-01'));
  const opened = openCapsule(db, old.id, day('2026-06-02'), '2026-06-02T10:00:00.000Z');
  setOutcome(db, opened.predictions[0]!.id, 'different', '2026-06-02T10:01:00.000Z');
  setAnswer(db, opened.questions[0]!.id, 'Gut', '2026-06-02T10:02:00.000Z');
  const answer = seal(db, { body: 'Antwort', reply_to: old }, '2026-06-02T10:05:00.000Z', day('2026-06-02'));
  return { db, store, sealed, old, answer };
}

function zipOf(db: Db, store: ReturnType<typeof memoryPhotoStore>): Uint8Array {
  const chunks: Uint8Array[] = [];
  writeBackupArchive(buildExport(db, '1', 'X'), store, (chunk) => chunks.push(chunk));
  return Buffer.concat(chunks);
}

function memoryUndoStorage(): UndoStorage & { files: Map<UndoFile, string> } {
  const files = new Map<UndoFile, string>();
  return { files, read: (name) => files.get(name) ?? null, write: (name, text) => void files.set(name, text), remove: (name) => void files.delete(name) };
}

/** What an app version without letters would have written. */
function withoutCapsules(payload: ExportPayload): ExportPayload {
  const { time_capsules: _c, time_capsule_items: _i, time_capsule_photos: _p, ...rest } = payload;
  const { capsule_new_year_done: _y, ...settings } = rest.settings;
  return { ...rest, settings };
}

const openCapsuleItems = (db: Db, id: number) => ({ question: readCapsuleRows(db).items.find((item) => item.capsule_id === id && item.kind === 'question')!.id });

describe('time capsules in the backup', () => {
  it('make the file version 3, which an app without letters refuses instead of dropping them', () => {
    expect(buildExport(createTestDb(), '1').schema_version).toBe(2);
    const payload = buildExport(journal().db, '1');
    expect(payload.schema_version).toBe(3);
    expect(parseImport(JSON.stringify(payload)).time_capsules).toHaveLength(3);
    // 1.7.1 wrote letters under version 2.
    expect(parseImport(JSON.stringify({ ...payload, schema_version: 2 })).time_capsules).toHaveLength(3);
  });

  it('survive a ZIP backup and restoring it on another phone, files included, and stay sealed', () => {
    const { db, store, sealed } = journal();
    updateSettings(db, { capsule_new_year_done: 2027 });
    const before = buildExport(db, '1', 'X');

    const target = createTestDb();
    const targetStore = memoryPhotoStore();
    const file = readImportBytes('backup.zip', zipOf(db, store));
    expect(photosToWrite(file, targetStore).sort()).toEqual(['photo-a.jpg', 'photo-b.jpg', 'photo-e.jpg']);
    importWithUndo(target, file, { mode: 'replace', store: targetStore }, { storage: memoryUndoStorage(), appVersion: '1' });
    expect(buildExport(target, '1', 'X')).toEqual(before);
    expect(Object.fromEntries(targetStore.files)).toEqual(PHOTOS);
    expect(getSettings(target).capsule_new_year_done).toBe(2027);

    sweepPhotos(target, targetStore);
    expect(targetStore.files.size).toBe(3);
    expect(JSON.stringify(listCapsules(target))).not.toContain(WORD);
    // Two photos in the order they were sealed in.
    expect(openCapsule(target, sealed.id, DUE, OPENED_AT)).toMatchObject({ photos: ['photo-b.jpg', 'photo-a.jpg'], questions: [{ text: `Noch ${WORD}?`, answer: null }] });
  });

  it('go into the automatic backup, whose ZIP has the photos even when no entry has any', async () => {
    const db = createTestDb();
    const store = memoryPhotoStore({ ...PHOTOS });
    updateSettings(db, { auto_backup_dir: 'content://x' });
    const files = new Map<string, BackupContent>();
    const folder: BackupFolder = {
      exists: () => true,
      list: () => [...files.keys()],
      size: () => null,
      write: async (name, content) => void files.set(name, content),
      rename: async (from, to) => {
        files.set(to, files.get(from)!);
        files.delete(from);
      },
      remove: (name) => void files.delete(name),
    };
    const run = (minute: number) => runAutoBackup({ db, folder, store, appVersion: '1', now: new Date(2026, 11, 9, 20, minute), sliceMs: 0, pause: async () => undefined });
    expect(await run(0)).toBe('written');
    expect([...files.values()][0]!.kind).toBe('json');

    // A letter alone is a change worth a backup.
    const { id } = seal(db, { photos: ['photo-a.jpg'] });
    expect(await run(1)).toBe('written');
    const [name, content] = [...files][0]!;
    expect(name.endsWith('.zip')).toBe(true);
    if (content.kind !== 'zip') throw new Error('ZIP erwartet');
    expect(content.photos).toEqual(['photo-a.jpg']);

    const bytes = zipSync({ 'daylight.json': strToU8(content.json), 'photos/photo-a.jpg': store.read('photo-a.jpg') });
    const target = createTestDb();
    const targetStore = memoryPhotoStore();
    importWithUndo(target, readImportBytes(name, bytes), { mode: 'merge', store: targetStore }, { storage: memoryUndoStorage(), appVersion: '1' });
    expect(targetStore.list()).toEqual(['photo-a.jpg']);
    expect(openCapsule(target, id, DUE, OPENED_AT).body).toBe(`${WORD} am Morgen`);
  });

  it('come without a photo whose file is missing, instead of not at all', () => {
    const { db } = journal();
    const target = createTestDb();
    applyImport(target, parseImport(JSON.stringify(buildExport(db, '1'))), 'replace', { store: memoryPhotoStore({ 'photo-a.jpg': new Uint8Array([1]) }) });
    expect(readCapsuleRows(target).capsules).toHaveLength(3);
    expect(readCapsuleRows(target).photos.map((photo) => photo.file_name)).toEqual(['photo-a.jpg']);
  });

  it('are taken when they break the rules of today, links across insert blocks included', () => {
    const db = createTestDb();
    const base = buildExport(db, '1');
    const names = [1, 2, 3, 4].map((n) => `photo-${n}.jpg`);
    // 450 letters, each answering the next one, so every link points forward, some into a later block.
    const time_capsules = Array.from({ length: 450 }, (_, i) => ({
      id: i + 1, body: `Brief ${i}`, written_on: '2026-12-01', open_on: '2026-12-04', opened_at: null, deferred: false, reply_to: i < 449 ? i + 2 : 1, created_at: SEALED_AT, updated_at: SEALED_AT,
    }));
    const payload = parseImport(JSON.stringify({ ...base, time_capsules, time_capsule_items: [], time_capsule_photos: names.map((file_name, sort_order) => ({ capsule_id: 1, file_name, sort_order })) }));
    const store = () => memoryPhotoStore(Object.fromEntries(names.map((name) => [name, new Uint8Array([1])])));

    const replaced = createTestDb();
    applyImport(replaced, payload, 'replace', { store: store() });
    expect(readCapsuleRows(replaced).capsules.map((row) => row.reply_to)).toEqual(time_capsules.map((row) => row.reply_to));

    const merged = createTestDb();
    seal(merged, { body: 'Schon hier' });
    applyImport(merged, payload, 'merge', { store: store() });
    applyImport(merged, payload, 'merge', { store: store() });
    const rows = readCapsuleRows(merged);
    expect(rows.capsules).toHaveLength(451);
    expect(rows.photos).toHaveLength(4);
    const bodies = new Map(rows.capsules.map((row) => [row.id, row.body]));
    expect(rows.capsules.slice(1).map((row) => bodies.get(row.reply_to!))).toEqual(time_capsules.map((row) => `Brief ${row.reply_to - 1}`));
  });

  it('are refused with a message about the field, never with what is in it', () => {
    const { db } = journal();
    const good = JSON.parse(JSON.stringify(buildExport(db, '1')));
    const broken: ((payload: typeof good) => void)[] = [
      (p) => (p.time_capsules[0].body = { text: WORD }),
      (p) => (p.time_capsules[0].written_on = WORD),
      (p) => (p.time_capsules[0].open_on = '2020-01-01'),
      (p) => (p.time_capsules[1].opened_at = `2026-06-02T99:99:99 ${WORD}`),
      (p) => (p.time_capsules[0].reply_to = 99),
      (p) => (p.time_capsules[1].id = p.time_capsules[0].id),
      (p) => (p.time_capsule_items[0].kind = WORD),
      (p) => (p.time_capsule_items[0].outcome = WORD),
      (p) => (p.time_capsule_items[0].capsule_id = 99),
      (p) => (p.time_capsule_items[1].id = p.time_capsule_items[0].id),
      (p) => (p.time_capsule_photos[0].file_name = `../${WORD}`),
      (p) => (p.time_capsule_photos[0].capsule_id = 99),
      (p) => (p.time_capsule_photos[1].file_name = p.time_capsule_photos[0].file_name),
    ];
    for (const breakIt of broken) {
      const payload = JSON.parse(JSON.stringify(good));
      breakIt(payload);
      let message = '';
      try {
        parseImport(JSON.stringify(payload));
      } catch (error) {
        message = (error as Error).message;
      }
      expect(message).toContain('time_capsule');
      expect(message).not.toContain(WORD);
    }
  });
});

describe('merging time capsules', () => {
  it('twice adds nothing twice and rewrites the links to the ids here', () => {
    const { db, store } = journal();
    const target = createTestDb();
    const targetStore = memoryPhotoStore();
    seal(target, { body: 'Schon hier' });
    const zip = zipOf(db, store);
    for (let i = 0; i < 2; i++) importWithUndo(target, readImportBytes('b.zip', zip), { mode: 'merge', store: targetStore }, { storage: memoryUndoStorage(), appVersion: '1' });

    const rows = readCapsuleRows(target);
    expect(rows.capsules.map((row) => row.body)).toEqual(['Schon hier', `${WORD} am Morgen`, 'Alt', 'Antwort']);
    expect(rows.items).toHaveLength(5);
    expect(rows.photos).toHaveLength(2);
    expect(targetStore.files.size).toBe(3);
    expect(rows.capsules[3]!.reply_to).toBe(rows.capsules[2]!.id);
    expect(rows.capsules.map((row) => row.created_at).slice(1)).toEqual(readCapsuleRows(db).capsules.map((row) => row.created_at));
  });

  it('takes the further state, and the one here where both say something', () => {
    const items = { predictions: ['A', 'B'], questions: ['F', 'G'] };
    const [here, there] = [createTestDb(), createTestDb()];
    for (const db of [here, there]) seal(db, items);
    const answers = (db: Db) => readCapsuleRows(db).items.map((item) => item.outcome ?? item.answer);
    const opened = openCapsule(there, 1, DUE, OPENED_AT);
    setOutcome(there, opened.predictions[0]!.id, 'yes', OPENED_AT);
    setOutcome(there, opened.predictions[1]!.id, 'yes', OPENED_AT);
    setAnswer(there, opened.questions[0]!.id, 'dort', OPENED_AT);
    setAnswer(there, opened.questions[1]!.id, 'dort', OPENED_AT);
    const payload = parseImport(JSON.stringify(buildExport(there, '1')));

    // Opened there, only put away here.
    deferCapsule(here, 1, DUE, OPENED_AT);
    applyImport(here, payload, 'merge');
    expect(readCapsuleRows(here).capsules).toMatchObject([{ opened_at: OPENED_AT, deferred: true, updated_at: OPENED_AT }]);
    expect(answers(here)).toEqual(['yes', 'yes', 'dort', 'dort']);

    const both = createTestDb();
    seal(both, items);
    const own = openCapsule(both, 1, DUE, '2027-12-10T08:00:00.000Z');
    setOutcome(both, own.predictions[0]!.id, 'no', '2027-12-10T08:00:00.000Z');
    setAnswer(both, own.questions[0]!.id, 'hier', '2027-12-10T08:00:00.000Z');
    applyImport(both, payload, 'merge');
    expect(answers(both)).toEqual(['no', 'yes', 'hier', 'dort']);
    expect(readCapsuleRows(both).capsules).toMatchObject([{ opened_at: '2027-12-10T08:00:00.000Z', updated_at: '2027-12-10T08:00:00.000Z' }]);

    // The other way round: a sealed one from an older backup closes nothing.
    const sealed = createTestDb();
    seal(sealed, items);
    const before = readCapsuleRows(both);
    applyImport(both, parseImport(JSON.stringify(buildExport(sealed, '1'))), 'merge');
    expect(readCapsuleRows(both)).toEqual(before);
  });

  it('fills up photos to three and leaves out one that hangs on another letter', () => {
    const files = Object.fromEntries(['1', '2', '3', '4', '5'].map((n) => [`p${n}.jpg`, new Uint8Array([Number(n)])]));
    const [here, there] = [createTestDb(), createTestDb()];
    seal(here, { photos: ['p1.jpg', 'p2.jpg'] });
    seal(here, { body: 'Anderer', photos: ['p3.jpg'] });
    seal(there, { photos: ['p3.jpg', 'p4.jpg', 'p5.jpg'] });
    applyImport(here, parseImport(JSON.stringify(buildExport(there, '1'))), 'merge', { store: memoryPhotoStore(files) });
    expect(readCapsuleRows(here).photos.filter((photo) => photo.capsule_id === 1).map((photo) => [photo.file_name, photo.sort_order])).toEqual([['p1.jpg', 0], ['p2.jpg', 1], ['p4.jpg', 2]]);
  });

  it('keeps two letters that read the same', () => {
    const there = createTestDb();
    seal(there, { questions: ['Eins?'] });
    seal(there, { questions: ['Zwei?'] }, '2026-12-09T21:00:00.000Z');
    const here = createTestDb();
    seal(here, { questions: ['Zwei?'] }, '2026-12-09T21:00:00.000Z');
    const payload = parseImport(JSON.stringify(buildExport(there, '1')));
    for (let i = 0; i < 2; i++) applyImport(here, payload, 'merge');
    expect(readCapsuleRows(here).items.map((item) => [item.capsule_id, item.text])).toEqual([[1, 'Zwei?'], [2, 'Eins?']]);
  });
});

describe('replacing', () => {
  it('with a CSV keeps every letter with its photos and announces no loss', () => {
    const { db, store } = journal();
    const before = readCapsuleRows(db);
    importWithUndo(db, readImportFile('x.csv', CSV), { mode: 'replace', store }, { storage: memoryUndoStorage(), appVersion: '1' });
    expect(readCapsuleRows(db)).toEqual(before);
    sweepPhotos(db, store);
    expect(store.list().sort()).toEqual(['photo-a.jpg', 'photo-b.jpg']);
  });

  it('with a backup without letters deletes them, and the preview says so by number only', () => {
    const { db, store } = journal();
    const without = withoutCapsules(buildExport(createTestDb(), '1.7.0'));
    updateSettings(db, { capsule_new_year_done: 2027 });
    for (const payload of [without, { ...without, time_capsules: [], time_capsule_items: [], time_capsule_photos: [] }]) {
      const summary = previewImport(db, parseImport(JSON.stringify(payload)), { store });
      expect(summary).toMatchObject({ capsules: 0, capsulesLost: { unread: 2, opened: 1 } });
      expect(lostText(i18n.t, summary)).toBe('2 versiegelte Briefe gehen verloren, du hast sie noch nicht gelesen. 1 geöffneter Brief geht verloren.');
    }
    applyImport(db, parseImport(JSON.stringify(without)), 'replace', { store });
    expect(readCapsuleRows(db)).toEqual({ capsules: [], items: [], photos: [] });
    // Left as it is here: the file does not know the field.
    expect(getSettings(db).capsule_new_year_done).toBe(2027);
  });

  it('counts only what the file does not bring again', () => {
    const { db, store } = journal();
    const payload = parseImport(JSON.stringify(buildExport(db, '1')));
    expect(previewImport(db, payload, { store }).capsulesLost).toEqual({ unread: 0, opened: 0 });
    seal(db, { body: 'Danach' });
    expect(previewImport(db, payload, { store })).toMatchObject({ capsules: 3, capsulesLost: { unread: 1, opened: 0 }, photos: 3, newPhotos: 0 });
  });

  it('says before which letters go back to an older state, by number only', () => {
    const { db, store, sealed, old } = journal();
    const payload = parseImport(JSON.stringify(buildExport(db, '1')));
    expect(previewImport(db, payload, { store }).capsulesReset).toBe(0);
    // Opened here since the backup: a replace seals it again.
    const opened = openCapsule(db, sealed.id, DUE, OPENED_AT);
    expect(previewImport(db, payload, { store })).toMatchObject({ capsulesLost: { unread: 0, opened: 0 }, capsulesReset: 1 });
    // Changed answers count too, and a letter only once.
    setOutcome(db, opened.predictions[0]!.id, 'yes', OPENED_AT);
    setAnswer(db, openCapsuleItems(db, old.id).question, 'Besser', OPENED_AT);
    const summary = previewImport(db, payload, { store });
    expect(summary.capsulesReset).toBe(2);
    expect(lostText(i18n.t, summary)).toBe('2 Briefe, die du hier schon geöffnet oder beantwortet hast, sind danach wieder auf dem Stand der Sicherung.');
    // The other way round the file knows more. Only the answer it words differently is replaced.
    const newer = parseImport(JSON.stringify(buildExport(db, '1')));
    applyImport(db, payload, 'replace', { store });
    expect(previewImport(db, newer, { store }).capsulesReset).toBe(1);
  });

  it('names the photos a file mentions but does not bring', () => {
    const { db } = journal();
    const payload = parseImport(JSON.stringify(buildExport(db, '1')));
    const summary = previewImport(createTestDb(), payload, { store: memoryPhotoStore({ 'photo-a.jpg': PHOTOS['photo-a.jpg'] }) });
    expect(summary).toMatchObject({ photos: 1, missingPhotos: 2 });
    expect(summaryText(i18n.t, summary)).toContain('2 Fotos fehlen in der Datei und werden nicht übernommen.');
  });

  it('previews a backup that holds letters and no entry, without their words', () => {
    const db = createTestDb();
    seal(db, { questions: [WORD] });
    const payload = parseImport(JSON.stringify(buildExport(db, '1')));
    const target = createTestDb();
    const summary = previewImport(target, payload);
    expect(JSON.stringify(summary)).not.toContain(WORD);
    expect(summaryText(i18n.t, summary)).toBe('Die Datei enthält keine Einträge. Die Datei enthält 1 Brief an dich.');
    applyImport(target, payload, 'merge');
    expect(countRows(target).entries).toBe(0);
    expect(listCapsules(target)).toHaveLength(1);
  });
});

describe('undoing an import', () => {
  it('brings the letters back with their photos, which every cleanup spares until then', () => {
    const { db, store } = journal();
    const before = buildExport(db, '1', 'X');
    const other = createTestDb();
    seal(other, { body: 'Fremd', photos: ['photo-x.jpg'] });
    const storage = memoryUndoStorage();
    importWithUndo(db, readImportBytes('o.zip', zipOf(other, memoryPhotoStore({ 'photo-x.jpg': new Uint8Array([7]) }))), { mode: 'replace', store }, { storage, appVersion: '1' });
    expect(readCapsuleRows(db).capsules.map((row) => row.body)).toEqual(['Fremd']);
    sweepPhotos(db, store, undoPhotoNames(storage));
    expect(store.list().sort()).toEqual(['photo-a.jpg', 'photo-b.jpg', 'photo-e.jpg', 'photo-x.jpg']);

    undoImport(db, storage, { store });
    expect(buildExport(db, '1', 'X')).toEqual(before);
    expect(Object.fromEntries(store.files)).toEqual(PHOTOS);
  });

  it('counts letters written and letters opened since, not the import itself and not putting away', () => {
    const { db, store, sealed } = journal();
    const doneAt = '2027-12-01T00:00:00.000Z';
    expect(capsulesChangedSince(db, doneAt)).toEqual({ written: 0, changed: 0 });
    deferCapsule(db, sealed.id, DUE, '2027-12-09T08:00:00.000Z');
    expect(capsulesChangedSince(db, doneAt)).toEqual({ written: 0, changed: 0 });
    openCapsule(db, sealed.id, DUE, OPENED_AT);
    for (const body of ['Eins', 'Zwei', 'Drei']) seal(db, { body, open_on: day('2028-12-09') }, OPENED_AT, DUE);
    const lost = capsulesChangedSince(db, doneAt);
    expect(lost).toEqual({ written: 3, changed: 1 });
    expect(undoLossText(i18n.t, 0, lost)).toBe(
      '3 Briefe, die du seitdem geschrieben hast, gehen verloren. 1 Brief, den du seitdem geöffnet oder beantwortet hast, ist danach wieder auf dem alten Stand.',
    );
    expect(undoLossText(i18n.t, 0, { written: 0, changed: 0 })).toBe('Seitdem hast du keinen Eintrag und keinen Brief angelegt oder geändert.');

    // A merge that opens a letter here happened before `doneAt` and is no change of the person.
    const target = createTestDb();
    const storage = memoryUndoStorage();
    importWithUndo(target, readImportBytes('b.zip', zipOf(db, store)), { mode: 'merge', store: memoryPhotoStore() }, { storage, appVersion: '1', now: () => new Date('2027-12-20T00:00:00.000Z') });
    expect(capsulesChangedSince(target, '2027-12-20T00:00:00.000Z')).toEqual({ written: 0, changed: 0 });
  });

  it('still works with the files 1.7.0 left behind, restores the state without letters and says so before', () => {
    const { db, store } = journal();
    const now = new Date('2026-12-10T12:00:00.000Z');
    const doneAt = '2026-12-01T12:00:00.000Z';
    // Exactly the fields 1.7.0 wrote.
    const old = createTestDb();
    const entry = createEntry(old, { date: '2026-08-01', time: '20:00', mood_id: listMoods(old)[0]!.id });
    setPhotos(old, entry.id, ['photo-e.jpg']);
    const storage = memoryUndoStorage();
    storage.write('info', JSON.stringify({ version: 1, doneAt, fileName: 'alt.csv', added: 1, healthInBackup: false, photos: ['photo-e.jpg'] }));
    storage.write('snapshot', JSON.stringify(withoutCapsules(buildExport(old, '1.7.0'))));
    expect(readImportUndo(storage, now)?.fileName).toBe('alt.csv');

    // Two letters after the update to this version.
    deleteAllData(db);
    seal(db, { photos: ['photo-a.jpg'] });
    seal(db, { body: 'Zweiter' });
    updateSettings(db, { capsule_new_year_done: 2027 });
    const lost = capsulesChangedSince(db, doneAt);
    expect(lost).toEqual({ written: 2, changed: 0 });
    expect(undoLossText(i18n.t, 0, lost)).toBe('2 Briefe, die du seitdem geschrieben hast, gehen verloren.');

    undoImport(db, storage, { store }, now);
    expect(readCapsuleRows(db)).toEqual({ capsules: [], items: [], photos: [] });
    expect(countRows(db).entries).toBe(1);
    expect(store.list()).toEqual(['photo-e.jpg']);
    // The letter that settled the card of the new year is gone, so the card may come again.
    expect(getSettings(db).capsule_new_year_done).toBeNull();
  });
});
