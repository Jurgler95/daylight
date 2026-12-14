import { getDb } from '@/db';
import { hideWord, listHiddenWords, showWord } from '@/db/repositories/hiddenWords';
import type { HiddenWord } from '@/db/schema';
import { cached, mutate, useQuery } from '@/lib/store/dataVersion';

import { setHiddenWordsSource } from './words';

/** Every hidden word, read once per data version. */
export function readHiddenWords(): HiddenWord[] {
  return cached('hiddenWords', () => listHiddenWords(getDb()));
}

/** The folded forms `words` leaves out besides the fillers. */
function hiddenWordKeys(): ReadonlySet<string> {
  return cached('hiddenWordKeys', () => new Set(readHiddenWords().map((row) => row.word)));
}

/**
 * Lets `words` read the hidden words from the database. Once on start, after the migrations: every
 * read after it follows the data version, so an import or "Alle Daten löschen" needs nothing more.
 */
export function connectHiddenWords(): void {
  setHiddenWordsSource(hiddenWordKeys);
}

/** For the list under "Mehr", A to Z as shown. */
export function useHiddenWords(): HiddenWord[] {
  return useQuery(() => [...readHiddenWords()].sort((a, b) => a.spelling.localeCompare(b.spelling)), []);
}

/** "Wort ausblenden": the word leaves every word list, insights and summaries work themselves out again. */
export function hideFromWords(spelling: string): void {
  mutate(() => hideWord(getDb(), spelling));
}

/** Brings a hidden word back. */
export function showInWords(word: string): void {
  mutate(() => showWord(getDb(), word));
}
