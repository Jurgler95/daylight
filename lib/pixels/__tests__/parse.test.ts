import '@/lib/i18n';
import { createActivity, listActivities, listEntryDetails, listGroups, listMoods } from '@/db/repositories';
import { createEntry } from '@/db/repositories/entries';
import { createTestDb } from '@/db/testDb';
import { applyPendingImport, readImportBytes, readImportFile } from '@/lib/export/pending';
import { previewDaylioImport } from '@/lib/daylio/apply';

import { isPixelsBackup, parsePixels, pixelsDate, pixelsLevel, PIXELS_TIME } from '../parse';

/** Current shape (2025): one item per day, `scores` with one value per mood of the day. */
const CURRENT = [
  {
    date: '2025-03-01',
    type: 'Mood',
    scores: [4],
    notes: 'Spaziergang am Fluss\nschön',
    isHighlighted: true,
    tags: [
      { type: 'Emotions', entries: ['happy', 'calm'] },
      { type: 'Hobbys', entries: ['Töpfern'] },
    ],
  },
  { date: '2025-03-02', type: 'Mood', scores: [2, 5], notes: '', isHighlighted: false, tags: [] },
  { date: '2025-03-03', type: 'Mood', scores: [], notes: 'Nur eine Notiz', isHighlighted: false, tags: [] },
  { date: '2025-3-4', type: 'Mood', scores: [9], notes: '', isHighlighted: false, tags: [] },
  { date: 'gestern', type: 'Mood', scores: [3], notes: '', isHighlighted: false, tags: [] },
];

/** Older shape (2022): `entries` per day, each with a `value`. */
const OLDER = [
  { date: '2022-01-05', entries: [{ type: 'Mood', value: 1, notes: 'Krank', isHighlighted: false, tags: [{ type: 'Health', entries: ['sick'] }] }] },
  { date: '2022-1-6', entries: [{ type: 'Mood', value: 3, notes: '', isHighlighted: false, tags: [] }] },
];

describe('Pixels backup', () => {
  it('is told apart from other JSON by its shape', () => {
    expect(isPixelsBackup(CURRENT)).toBe(true);
    expect(isPixelsBackup(OLDER)).toBe(true);
    expect(isPixelsBackup({ app: 'daylight', moods: [], entries: [] })).toBe(false);
    expect(isPixelsBackup([])).toBe(false);
    expect(isPixelsBackup([{ name: 'x' }])).toBe(false);
  });

  it('reads dates and scores', () => {
    expect(pixelsDate('2025-3-4')).toBe('2025-03-04');
    expect(pixelsDate('2025-03-04T00:00:00.000Z')).toBe('2025-03-04');
    expect(pixelsDate('2025-02-30')).toBeNull();
    expect(pixelsLevel(5)).toBe(5);
    expect(pixelsLevel('3')).toBe(3);
    expect(pixelsLevel(0)).toBeNull();
    expect(pixelsLevel(2.5)).toBeNull();
  });

  it('turns every score into an entry, with note and tags on the first, and reports the rest', () => {
    const parsed = parsePixels(CURRENT);
    expect(parsed.entries.map((entry) => [entry.date, entry.time, entry.mood, entry.note, entry.activities])).toEqual([
      ['2025-03-01', PIXELS_TIME, 'Gut', 'Spaziergang am Fluss\nschön', ['happy', 'calm', 'Töpfern']],
      ['2025-03-02', '20:00', 'Schlecht', null, []],
      ['2025-03-02', '20:01', 'Super', null, []],
    ]);
    expect(parsed.entries[0]?.activityGroups).toEqual({ happy: 'Emotions', calm: 'Emotions', topfern: 'Hobbys' });
    expect(parsed.warnings).toEqual([{ line: 3, code: 'noMood', value: '2025-03-03' }]);
    expect(parsed.unit).toBe('day');
    expect(parsed.errors).toEqual([
      { line: 4, code: 'mood', value: '9' },
      { line: 5, code: 'date', value: 'gestern' },
    ]);
  });

  it('reads the older shape', () => {
    const parsed = parsePixels(OLDER);
    expect(parsed.entries.map((entry) => [entry.date, entry.mood, entry.note, entry.activities])).toEqual([
      ['2022-01-05', 'Mies', 'Krank', ['sick']],
      ['2022-01-06', 'Ok', null, []],
    ]);
    expect(parsed.errors).toEqual([]);
  });
});

describe('Pixels import', () => {
  const text = JSON.stringify(CURRENT.slice(0, 2));

  it('comes in through the same import as every other file, groups from the file, and only once', () => {
    const db = createTestDb();
    const file = readImportFile('PIXELS-BACKUP.json', text);
    expect(file.kind).toBe('csv');
    if (file.kind !== 'csv') return;
    const plan = previewDaylioImport(db, file.parsed);
    // A standard group of another language lands on this journal's ("Emotions" is "Gefühle"), an unknown one is created.
    expect(Object.fromEntries(plan.activities.map((activity) => [activity.name, activity.group]))).toEqual({ happy: 'Gefühle', calm: 'Gefühle', Töpfern: 'Hobbys' });
    expect(plan.newGroups).toEqual(['Hobbys']);

    expect(applyPendingImport(db, file, { mode: 'merge' })).toBe(3);
    const entries = listEntryDetails(db);
    expect(entries.map((entry) => [entry.date, entry.time, entry.level])).toEqual([
      ['2025-03-01', '20:00', 4],
      ['2025-03-02', '20:00', 2],
      ['2025-03-02', '20:01', 5],
    ]);
    expect(listGroups(db).map((group) => group.name)).toContain('Hobbys');
    expect(listMoods(db)).toHaveLength(5);
    // A second import of the same file adds nothing.
    expect(applyPendingImport(db, readImportFile('PIXELS-BACKUP.json', text), { mode: 'merge' })).toBe(0);
  });

  it('lands on activities the journal already has, whatever group the file names', () => {
    const db = createTestDb();
    const work = listGroups(db).find((group) => group.name === 'Arbeit')!;
    createActivity(db, { group_id: work.id, name: 'Töpfern', icon: 'tag-outline' });
    createEntry(db, { date: '2025-01-01', time: '08:00', mood_id: listMoods(db)[0]!.id });
    applyPendingImport(db, readImportFile('p.json', text), { mode: 'merge' });
    expect(listActivities(db).filter((activity) => activity.name === 'Töpfern')).toHaveLength(1);
    expect(listGroups(db).map((group) => group.name)).not.toContain('Hobbys');
  });

  it('reads a file with a byte order mark and through the byte path', () => {
    const file = readImportBytes('p.json', Buffer.from(`﻿${text}`, 'utf8'));
    expect(file.kind).toBe('csv');
  });

  it('turns down a list that is no Pixels backup', () => {
    expect(() => readImportFile('x.json', '[{"name":"x"}]')).toThrow('x.json');
  });
});
