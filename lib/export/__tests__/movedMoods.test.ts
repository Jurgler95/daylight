import { createEntry, createMood, listEntryDetails, listMoods, updateMood } from '@/db/repositories';
import { addPhotos, allPhotoFileNames } from '@/db/repositories/photos';
import { createTestDb } from '@/db/testDb';
import type { Database } from '@/db/types';
import { applyLanguage } from '@/lib/i18n';

import { mergeImport } from '../merge';
import { applyImport, buildExport, parseImport, previewImport } from '../index';

/** Merging a backup made before the level of a mood was changed. */
const backup = (db: Database) => parseImport(JSON.stringify(buildExport(db, '1')));
const labels = (db: Database) => listMoods(db).map((mood) => `${mood.level}:${mood.label}`);
const DEFAULTS = ['5:Super', '4:Gut', '3:Ok', '2:Schlecht', '1:Mies'];

function journal() {
  const db = createTestDb();
  const content = createMood(db, { label: 'Zufrieden', level: 4 });
  for (const day of ['01', '02', '03']) createEntry(db, { date: `2026-03-${day}`, time: '20:00', mood_id: content.id });
  return { db, content: content.id };
}

describe('merging a backup from before a change of level', () => {
  afterEach(() => applyLanguage('de'));

  it('finds every entry again and keeps the new level', () => {
    const { db, content } = journal();
    const payload = backup(db);
    updateMood(db, content, { level: 2 });
    expect(previewImport(db, payload)).toMatchObject({ toAdd: 0, duplicates: 3, newMoods: 0 });
    expect(applyImport(db, payload, 'merge')).toEqual({ added: 0, duplicates: 3 });
    expect(labels(db)).toEqual([...DEFAULTS, '2:Zufrieden']);
    expect(listEntryDetails(db).map((entry) => entry.level)).toEqual([2, 2, 2]);
  });

  it('adds what is missing here to the moved mood', () => {
    const { db, content } = journal();
    const other = journal();
    createEntry(other.db, { date: '2026-03-04', time: '20:00', mood_id: other.content });
    updateMood(db, content, { level: 2 });
    expect(applyImport(db, backup(other.db), 'merge')).toEqual({ added: 1, duplicates: 3 });
    expect(listEntryDetails(db).map((entry) => entry.mood_id)).toEqual([content, content, content, content]);
  });

  it('swallows no entry of another mood at the same minute that now shares the level', () => {
    const { db, content } = journal();
    const other = journal();
    const bad = listMoods(other.db).find((mood) => mood.label === 'Schlecht')!;
    createEntry(other.db, { date: '2026-03-01', time: '20:00', mood_id: bad.id });
    updateMood(db, content, { level: 2 });
    expect(applyImport(db, backup(other.db), 'merge')).toEqual({ added: 1, duplicates: 3 });
    const here = listMoods(db).find((mood) => mood.label === 'Schlecht')!;
    expect(listEntryDetails(db).filter((entry) => entry.mood_id === here.id)).toHaveLength(1);
  });

  it('keeps a mood of the same name from another journal apart, with all its entries', () => {
    const { db, content } = journal();
    updateMood(db, content, { level: 2 });
    const other = createTestDb();
    const theirs = createMood(other, { label: 'Zufrieden', level: 4 });
    createEntry(other, { date: '2026-05-01', time: '08:00', mood_id: theirs.id });
    expect(applyImport(db, backup(other), 'merge')).toEqual({ added: 1, duplicates: 0 });
    expect(labels(db)).toEqual([...DEFAULTS, '2:Zufrieden', '4:Zufrieden']);
    expect(listEntryDetails(db).find((entry) => entry.date === '2026-05-01')?.level).toBe(4);
  });

  it('finds a moved standard mood of a backup in another language', () => {
    const db = createTestDb();
    const gut = listMoods(db).find((mood) => mood.label === 'Gut')!;
    createEntry(db, { date: '2026-03-01', time: '20:00', mood_id: gut.id });
    const payload = backup(db);
    payload.moods.find((mood) => mood.label === 'Gut')!.label = 'Good';
    updateMood(db, gut.id, { level: 3 });
    expect(applyImport(db, payload, 'merge')).toEqual({ added: 0, duplicates: 1 });
    expect(listMoods(db)).toHaveLength(5);
  });

  it('hangs the photos of the backup on the entries that are here', () => {
    const { db, content } = journal();
    const other = journal();
    addPhotos(other.db, listEntryDetails(other.db).find((entry) => entry.date === '2026-03-02')!.id, ['a.jpg']);
    updateMood(db, content, { level: 2 });
    mergeImport(db, backup(other.db));
    expect([...allPhotoFileNames(db)]).toEqual(['a.jpg']);
    expect(listEntryDetails(db)).toHaveLength(3);
  });
});
