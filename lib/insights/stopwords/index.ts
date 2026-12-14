import type { Language } from '@/lib/i18n/language';
import { fold } from '@/lib/search/fold';

import { DE } from './de';
import { EN } from './en';
import { ES } from './es';
import { FR } from './fr';
import { ID } from './id';
import { IT } from './it';
import { NL } from './nl';
import { PL } from './pl';
import { PT } from './pt';
import { TR } from './tr';

/**
 * Function words, auxiliaries and fillers that say nothing about a day, one list per language of the
 * app. All of them count at once, whatever language the app is set to: people write in more than
 * one. A word that means something in another of these languages stays off every list (each file
 * names the ones left out). Words shorter than `MIN_WORD_LENGTH` are dropped anyway.
 */
export const STOPWORDS_BY_LANGUAGE: Record<Language, string> = { de: DE, en: EN, es: ES, fr: FR, id: ID, it: IT, nl: NL, pl: PL, pt: PT, tr: TR };

/** Stored folded, like the words they are compared against, so "für" and "fur" are the same entry. */
export function stopwordsOf(text: string): string[] {
  return text.split(/\s+/).filter(Boolean).map(fold);
}

export const STOPWORDS: ReadonlySet<string> = new Set(Object.values(STOPWORDS_BY_LANGUAGE).flatMap(stopwordsOf));
