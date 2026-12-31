import glyphMap from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json';

import { knownActivityKey, knownMoodLevel, standardGroupKey } from '@/lib/daylio/known';
import { LANGUAGES } from '@/lib/i18n/language';
import { ICON_SECTIONS } from '@/lib/icons/catalog';
import { fold } from '@/lib/search/fold';

import { GROUP_TEMPLATES, isTemplateActivity, matchTemplateActivity, templateActivityName, templateGroup, templateKeyOf } from '../catalog';

const activityKeys = GROUP_TEMPLATES.flatMap((template) => template.activities.map((activity) => activity.key));

describe('group templates', () => {
  it('brings eight groups and every activity once', () => {
    expect(GROUP_TEMPLATES.map((template) => template.activities.length)).toEqual([9, 3, 8, 4, 11, 11, 11, 12]);
    expect(new Set(activityKeys).size).toBe(69);
  });

  it('uses icons the font has and the picker offers, each once per group', () => {
    const offered = ICON_SECTIONS.flatMap((section) => section.icons);
    for (const template of GROUP_TEMPLATES) {
      const icons = template.activities.map((activity) => activity.icon);
      expect(icons.filter((icon) => !(icon in glyphMap) || !offered.includes(icon))).toEqual([]);
      expect(new Set(icons).size).toBe(icons.length);
    }
  });

  it('never uses a name the app knows in any language, for the import would mix the two up', () => {
    const clashes = LANGUAGES.flatMap((language) => [
      ...activityKeys.map((key) => templateActivityName(key, language)).filter((name) => knownActivityKey(name) !== null || LANGUAGES.some((l) => knownMoodLevel(name, l) !== null)),
      ...GROUP_TEMPLATES.map(({ key }) => templateGroup(key, language).name).filter((name) => standardGroupKey(name, LANGUAGES) !== null),
    ].map((name) => `${language}: ${name}`));
    expect(clashes).toEqual([]);
  });

  it('means one thing by each name across all languages', () => {
    for (const language of LANGUAGES) {
      for (const key of activityKeys) expect([language, matchTemplateActivity({ name: templateActivityName(key, language) }, language)]).toMatchObject([language, { key, inLanguage: true }]);
      for (const { key } of GROUP_TEMPLATES) expect([language, templateKeyOf(templateGroup(key, language).name)]).toEqual([language, key]);
      const names = activityKeys.map((key) => fold(templateActivityName(key, language)));
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it('has clean texts without dashes', () => {
    for (const language of LANGUAGES) {
      const texts = [...activityKeys.map((key) => templateActivityName(key, language)), ...GROUP_TEMPLATES.flatMap(({ key }) => Object.values(templateGroup(key, language)))];
      expect(texts.filter((text) => text === '' || text !== text.trim() || /[–—|]/.test(text))).toEqual([]);
    }
  });

  it('tells an activity from a template from one typed by hand', () => {
    expect(isTemplateActivity({ name: 'Kaffee', icon: 'coffee' })).toBe(true);
    expect(isTemplateActivity({ name: 'Coffee', icon: 'coffee' })).toBe(true);
    expect(isTemplateActivity({ name: 'Kaffee', icon: 'tag-outline' })).toBe(false);
    expect(isTemplateActivity({ name: 'Töpfern', icon: 'coffee' })).toBe(false);
    expect(isTemplateActivity({ name: 'Töpfern' })).toBe(false);
  });
});
