import type { Database } from '@/db';
import { createEntry, hideWord, listHiddenWords, listMoods, showWord } from '@/db/repositories';
import { deleteAllData } from '@/db/repositories/maintenance';
import { createTestDb } from '@/db/testDb';
import { useDataVersion } from '@/lib/store/dataVersion';

import { dayTexts } from '../days';
import { connectHiddenWords, hideFromWords, readHiddenWords, showInWords } from '../hiddenWords';
import { noteStats } from '../notes';
import { noteWords, setHiddenWordsSource, wordDetail, words } from '../words';
import { days, entry } from './fixtures';

let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));

/** Five good days with "Sonne" and "Arbeit", four others with "Streit" and "Arbeit". */
const entries = [
  entry('2026-09-01', 5, [], 'Sonne Arbeit'),
  entry('2026-09-02', 4, [], 'Sonne Arbeit'),
  entry('2026-09-03', 4, [], 'Sonne'),
  entry('2026-09-04', 4, [], 'Arbeit'),
  entry('2026-09-06', 3, [], 'Streit Arbeit'),
  entry('2026-09-07', 2, [], 'Streit Arbeit'),
  entry('2026-09-08', 3, [], 'Streit Arbeit'),
];

describe('hidden words in the word lists', () => {
  afterEach(() => setHiddenWordsSource(() => new Set()));

  it('treats a hidden word like a filler and brings it back once shown again', () => {
    let hidden = new Set(['sonne']);
    setHiddenWordsSource(() => hidden);
    expect([...words('Sonne und Wald').keys()]).toEqual(['wald']);
    expect(noteWords(days(entries), dayTexts(entries)).good).toEqual([]);
    expect(noteStats(days(entries), dayTexts(entries)).top.map((row) => row.word)).toEqual(['Arbeit', 'Streit']);
    expect(wordDetail(days(entries), dayTexts(entries), 'Sonne', []).days).toEqual([]);

    hidden = new Set();
    expect([...words('Sonne und Wald').keys()]).toEqual(['sonne', 'wald']);
    expect(noteWords(days(entries), dayTexts(entries)).good.map((stat) => stat.word)).toEqual(['Sonne']);
    expect(noteStats(days(entries), dayTexts(entries)).top.map((row) => row.word)).toEqual(['Arbeit', 'Sonne', 'Streit']);
  });
});

describe('hidden words in the database', () => {
  beforeEach(() => {
    mockDb = createTestDb();
    useDataVersion.getState().bump();
    connectHiddenWords();
  });
  afterEach(() => setHiddenWordsSource(() => new Set()));

  it('stores a word once, folded, in the spelling it was shown in', () => {
    hideWord(mockDb!, 'Müde');
    hideWord(mockDb!, 'mude');
    hideWord(mockDb!, ' Arbeit ');
    expect(listHiddenWords(mockDb!).map(({ word, spelling }) => [word, spelling])).toEqual([
      ['arbeit', 'Arbeit'],
      ['mude', 'Müde'],
    ]);
    showWord(mockDb!, 'MÜDE');
    expect(listHiddenWords(mockDb!).map((row) => row.word)).toEqual(['arbeit']);
    expect(() => hideWord(mockDb!, '  ')).toThrow();
  });

  it('reaches the word lists on the next data version and leaves them again when shown', () => {
    expect([...words('Sonne und Wald').keys()]).toEqual(['sonne', 'wald']);
    hideFromWords('Sonne');
    expect(readHiddenWords().map((row) => row.spelling)).toEqual(['Sonne']);
    expect([...words('Sonne und Wald').keys()]).toEqual(['wald']);
    showInWords('sonne');
    expect([...words('Sonne und Wald').keys()]).toEqual(['sonne', 'wald']);
  });

  it('stay when entries go, and go with "Alle Daten löschen"', () => {
    const mood = listMoods(mockDb!)[0]!.id;
    createEntry(mockDb!, { date: '2026-09-01', time: '20:00', mood_id: mood, note: 'Sonne' });
    hideWord(mockDb!, 'Sonne');
    deleteAllData(mockDb!);
    expect(listHiddenWords(mockDb!)).toEqual([]);
  });
});
