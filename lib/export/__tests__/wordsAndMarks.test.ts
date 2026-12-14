import {
  createEntry,
  deleteEntry,
  hideWord,
  isDayMarked,
  listEntries,
  listHiddenWords,
  listMarkedDays,
  listMoods,
  setDayMarked,
  updateEntry,
} from '@/db/repositories';
import { clearJournal, deleteAllData } from '@/db/repositories/maintenance';
import { createTestDb } from '@/db/testDb';

import { applyImport, buildExport, parseImport, previewImport } from '../index';

type Db = ReturnType<typeof createTestDb>;

/** A journal with an entry on each of `days`, the words hidden and the days marked. */
function journal(days: string[], { hidden = [], marked = [] }: { hidden?: string[]; marked?: string[] } = {}): Db {
  const db = createTestDb();
  const mood = listMoods(db)[0]!.id;
  for (const date of days) createEntry(db, { date, time: '20:00', mood_id: mood, note: `Notiz ${date}` });
  for (const word of hidden) hideWord(db, word);
  for (const date of marked) setDayMarked(db, date, true);
  return db;
}

/** A backup from before hidden words and marked days. */
function olderBackup(db: Db): string {
  const { hidden_words: _w, marked_days: _m, ...rest } = buildExport(db, '1.6.1', 'X');
  return JSON.stringify(rest);
}

const words = (db: Db) => listHiddenWords(db).map((row) => row.spelling);

describe('marked days', () => {
  it('marks a day once, takes the mark off and lists them by date', () => {
    const db = journal(['2026-11-01', '2026-11-03']);
    setDayMarked(db, '2026-11-03', true);
    setDayMarked(db, '2026-11-01', true);
    setDayMarked(db, '2026-11-03', true);
    expect(listMarkedDays(db)).toEqual(['2026-11-01', '2026-11-03']);
    expect(isDayMarked(db, '2026-11-01')).toBe(true);
    setDayMarked(db, '2026-11-01', false);
    setDayMarked(db, '2026-11-05', false);
    expect(listMarkedDays(db)).toEqual(['2026-11-03']);
    expect(() => setDayMarked(db, '1.11.2026', true)).toThrow();
  });

  it('go with the last entry of their day, without asking, and stay while another is left', () => {
    const db = journal(['2026-11-01', '2026-11-01', '2026-11-02'], { marked: ['2026-11-01', '2026-11-02'] });
    const [first, second, third] = listEntries(db).sort((a, b) => a.id - b.id);
    deleteEntry(db, first!.id);
    expect(listMarkedDays(db)).toEqual(['2026-11-01', '2026-11-02']);
    deleteEntry(db, second!.id);
    expect(listMarkedDays(db)).toEqual(['2026-11-02']);
    // Moving the last entry away takes the mark off the day it left.
    updateEntry(db, third!.id, { date: '2026-11-04' });
    expect(listMarkedDays(db)).toEqual([]);
  });

  it('go with the journal: a replace clears them, "Alle Daten löschen" too', () => {
    const db = journal(['2026-11-01'], { marked: ['2026-11-01'] });
    clearJournal(db);
    expect(listMarkedDays(db)).toEqual([]);
    const again = journal(['2026-11-01'], { marked: ['2026-11-01'], hidden: ['Arbeit'] });
    deleteAllData(again);
    expect(listMarkedDays(again)).toEqual([]);
    expect(listHiddenWords(again)).toEqual([]);
  });
});

describe('hidden words and marked days in the JSON backup', () => {
  it('export holds both, sorted, with their creation time', () => {
    const payload = buildExport(journal(['2026-11-01', '2026-11-02'], { hidden: ['Müde', 'Arbeit'], marked: ['2026-11-02', '2026-11-01'] }), '1', 'X');
    expect(payload.hidden_words?.map(({ word, spelling }) => [word, spelling])).toEqual([
      ['arbeit', 'Arbeit'],
      ['mude', 'Müde'],
    ]);
    expect(payload.marked_days?.map((day) => day.date)).toEqual(['2026-11-01', '2026-11-02']);
    expect(payload.marked_days?.[0]?.created_at).toEqual(expect.any(String));
  });

  it('replace takes both lists of the backup and comes out the same again', () => {
    const backup = buildExport(journal(['2026-11-01', '2026-11-02'], { hidden: ['Arbeit'], marked: ['2026-11-02'] }), '1', 'X');
    const db = journal(['2026-05-05'], { hidden: ['Wetter'], marked: ['2026-05-05'] });
    applyImport(db, parseImport(JSON.stringify(backup)), 'replace');
    expect(words(db)).toEqual(['Arbeit']);
    expect(listMarkedDays(db)).toEqual(['2026-11-02']);
    expect(buildExport(db, '1', 'X')).toEqual(backup);
  });

  it('replace with empty lists leaves no word hidden and no day marked', () => {
    const backup = buildExport(journal(['2026-11-01']), '1', 'X');
    expect(backup.hidden_words).toEqual([]);
    expect(backup.marked_days).toEqual([]);
    const db = journal(['2026-05-05'], { hidden: ['Wetter'], marked: ['2026-05-05'] });
    applyImport(db, parseImport(JSON.stringify(backup)), 'replace');
    expect(words(db)).toEqual([]);
    expect(listMarkedDays(db)).toEqual([]);
  });

  it('merge keeps both lists, the spelling here wins, and marks land only on days with an entry', () => {
    const source = journal(['2026-11-01', '2026-11-02'], { hidden: ['ARBEIT', 'Wald'], marked: ['2026-11-01', '2026-11-02'] });
    const backup = buildExport(source, '1', 'X');
    // A mark of the backup on a day with no entry in it (a hand-made file) does not land.
    const payload = { ...backup, marked_days: [...backup.marked_days!, { date: '2026-11-09', created_at: 'X' }] };
    const db = journal(['2026-05-05', '2026-11-01'], { hidden: ['Arbeit'], marked: ['2026-05-05'] });
    applyImport(db, parseImport(JSON.stringify(payload)), 'merge');
    expect(words(db)).toEqual(['Arbeit', 'Wald']);
    expect(listMarkedDays(db)).toEqual(['2026-05-05', '2026-11-01', '2026-11-02']);
  });

  it('an older backup without them loads in both ways: the words here stay, the marks follow the journal', () => {
    for (const mode of ['replace', 'merge'] as const) {
      const older = olderBackup(journal(['2026-11-01']));
      const db = journal(['2026-05-05'], { hidden: ['Wetter'], marked: ['2026-05-05'] });
      const payload = parseImport(older);
      expect(payload.hidden_words).toBeUndefined();
      expect(payload.marked_days).toBeUndefined();
      applyImport(db, payload, mode);
      expect(words(db)).toEqual(['Wetter']);
      expect(listMarkedDays(db)).toEqual(mode === 'replace' ? [] : ['2026-05-05']);
    }
  });

  it('the preview reads a file with them like any other', () => {
    const payload = parseImport(JSON.stringify(buildExport(journal(['2026-11-01'], { hidden: ['Wald'], marked: ['2026-11-01'] }), '1', 'X')));
    expect(previewImport(createTestDb(), payload)).toMatchObject({ entries: 1, toAdd: 1 });
  });

  it('refuses a word or a day twice, and folds a word on the way in', () => {
    const payload = buildExport(journal(['2026-11-01'], { hidden: ['Wald'], marked: ['2026-11-01'] }), '1', 'X');
    expect(() => parseImport(JSON.stringify({ ...payload, hidden_words: [...payload.hidden_words!, { ...payload.hidden_words![0]!, word: 'WALD' }] }))).toThrow(/hidden_words/);
    expect(() => parseImport(JSON.stringify({ ...payload, marked_days: [...payload.marked_days!, ...payload.marked_days!] }))).toThrow(/marked_days/);
    expect(parseImport(JSON.stringify({ ...payload, hidden_words: [{ word: 'Wäld', spelling: 'Wäld', created_at: 'X' }] })).hidden_words?.[0]?.word).toBe('wald');
  });
});
