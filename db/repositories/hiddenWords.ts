import { asc, eq } from 'drizzle-orm';

import { fold } from '@/lib/search/fold';

import { hiddenWords, type HiddenWord } from '../schema';
import type { Database } from '../types';
import { assertName } from '../validate';

/** Words taken out of every word list ("Wort ausblenden"), by their folded form. */
export function listHiddenWords(db: Database): HiddenWord[] {
  return db.select().from(hiddenWords).orderBy(asc(hiddenWords.word)).all();
}

/** Hides a word in the spelling it was shown in. Hiding it again, in any spelling, changes nothing. */
export function hideWord(db: Database, spelling: string): void {
  const clean = assertName(spelling, 'word');
  db.insert(hiddenWords).values({ word: fold(clean), spelling: clean }).onConflictDoNothing().run();
}

/** Brings a hidden word back into the word lists; any spelling of it will do. */
export function showWord(db: Database, word: string): void {
  db.delete(hiddenWords).where(eq(hiddenWords.word, fold(word.trim()))).run();
}
