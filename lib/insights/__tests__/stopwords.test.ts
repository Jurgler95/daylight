import { CONTENT } from '@/lib/i18n/content';
import { LANGUAGES } from '@/lib/i18n/language';
import { activityName, defaultGroups, defaultMoods } from '@/lib/daylio/known';
import { fold } from '@/lib/search/fold';

import { dayTexts } from '../days';
import { noteStats } from '../notes';
import { STOPWORDS, STOPWORDS_BY_LANGUAGE, stopwordsOf } from '../stopwords';
import { setHiddenWordsSource, words } from '../words';
import { days, entry } from './fixtures';

const keys = (text: string) => [...words(text).keys()];

describe('fillers of every app language', () => {
  afterEach(() => setHiddenWordsSource(() => new Set()));

  it('has a list for each language, folded and of a real size', () => {
    expect(Object.keys(STOPWORDS_BY_LANGUAGE).sort()).toEqual([...LANGUAGES].sort());
    for (const language of LANGUAGES) {
      const list = stopwordsOf(STOPWORDS_BY_LANGUAGE[language]);
      expect([language, list.length >= 80]).toEqual([language, true]);
      for (const word of list) expect(word).toBe(fold(word));
    }
  });

  it('leaves the fillers of an English note out and keeps what it is about', () => {
    expect(keys("Today was a long day and the weather that we had was great, but I didn't sleep well with the baby")).toEqual([
      'long',
      'weather',
      'great',
      'sleep',
      'well',
      'baby',
    ]);
  });

  it('leaves the fillers of a French note out and keeps what it is about', () => {
    expect(keys("Aujourd'hui j'étais avec Marie pour une balade dans la forêt, mais elle était très fatiguée")).toEqual([
      'marie',
      'balade',
      'foret',
      'fatiguee',
    ]);
  });

  it('counts them out of every language at once, whatever the app is set to', () => {
    expect(keys('Hoy fui con mis amigos a la playa')).toEqual(['amigos', 'playa']);
    expect(keys('Oggi ero al mare con mia sorella')).toEqual(['mare', 'sorella']);
    expect(keys('Vandaag ben ik met mijn zus naar het strand geweest')).toEqual(['zus', 'strand']);
    expect(keys('Dzisiaj byłam bardzo zmęczona po pracy')).toEqual(['zmeczona', 'pracy']);
    expect(keys('Hoje eu fui com minha irmã para a praia')).toEqual(['irma', 'praia']);
    expect(keys('Bugün annemle birlikte parkta yürüdük')).toEqual(['annemle', 'birlikte', 'parkta', 'yuruduk']);
    expect(keys('Hari ini saya pergi ke pantai dengan keluarga')).toEqual(['pergi', 'pantai', 'keluarga']);
    expect(keys('Heute war ich mit der Familie im Wald')).toEqual(['familie', 'wald']);
  });

  it('keeps words that mean something in another language of the app', () => {
    for (const word of ['gift', 'rat', 'art', 'bad', 'kind', 'still', 'meer', 'haar', 'mai', 'prima', 'door', 'size', 'gun', 'sore', 'son', 'car', 'bien', 'bon', 'sono', 'hasta', 'weer', 'mal', 'ate']) {
      expect([word, STOPWORDS.has(word)]).toEqual([word, false]);
    }
  });

  // "okay" is a German filler from before the other languages ("war okay"), kept although a mood
  // carries the name in English.
  it('never takes the name of a mood, group or standard activity, in any language', () => {
    const names = LANGUAGES.flatMap((language) => [
      ...defaultMoods(language).map((mood) => mood.label),
      ...defaultGroups(language),
      ...Object.keys(CONTENT.fr.activities).map((key) => activityName(key as Parameters<typeof activityName>[0], language)),
    ]);
    const hits = names.filter((name) => {
      const parts = name.split(/[^A-Za-zÀ-ÖØ-öø-ÿĀ-ſ]+/).filter((part) => part.length >= 3);
      // A single word must never vanish; in a name of several words the small ones may.
      return parts.length === 1 && !['okay'].includes(fold(parts[0]!)) && STOPWORDS.has(fold(parts[0]!));
    });
    expect(hits).toEqual([]);
  });

  it('leaves the fillers out of the most frequent words, too', () => {
    const entries = [entry('2026-09-01', 4, [], 'The park with the dog'), entry('2026-09-02', 3, [], 'The dog and the park')];
    expect(noteStats(days(entries), dayTexts(entries)).top.map((row) => row.word).sort()).toEqual(['dog', 'park']);
  });
});
