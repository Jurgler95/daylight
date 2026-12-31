import { currentLanguage, LANGUAGES, type Language } from '@/lib/i18n/language';
import type { IconName } from '@/lib/icons';
import { fold } from '@/lib/search/fold';

import { names as de } from './names/de';
import { names as en } from './names/en';
import { names as es } from './names/es';
import { names as fr } from './names/fr';
import { names as id } from './names/id';
import { names as it } from './names/it';
import { names as nl } from './names/nl';
import { names as pl } from './names/pl';
import { names as pt } from './names/pt';
import { names as tr } from './names/tr';
import type { TemplateActivityKey, TemplateKey, TemplateNames } from './names/types';

export type { TemplateActivityKey, TemplateKey } from './names/types';

export interface GroupTemplate {
  key: TemplateKey;
  activities: readonly { key: TemplateActivityKey; icon: IconName }[];
}

/**
 * Ready-made groups under "Aktivitäten und Gruppen". Taking one over makes an ordinary group with
 * ordinary activities (`addTemplate` in `db/repositories/templates.ts`); from then on they are the
 * user's own and keep their names when the app's language changes.
 */
export const GROUP_TEMPLATES: readonly GroupTemplate[] = [
  {
    key: 'body',
    activities: [
      { key: 'headache', icon: 'head-alert-outline' },
      { key: 'migraine', icon: 'head-flash-outline' },
      { key: 'backPain', icon: 'seat-recline-normal' },
      { key: 'neckPain', icon: 'account-alert-outline' },
      { key: 'stomachAche', icon: 'stomach' },
      { key: 'nausea', icon: 'emoticon-sick-outline' },
      { key: 'tense', icon: 'arm-flex-outline' },
      { key: 'racingHeart', icon: 'heart-pulse' },
      { key: 'dizziness', icon: 'rotate-orbit' },
      { key: 'exhausted', icon: 'battery-low' },
      { key: 'rested', icon: 'spa-outline' },
      { key: 'energetic', icon: 'battery-high' },
    ],
  },
  {
    key: 'senses',
    activities: [
      { key: 'overload', icon: 'waveform' },
      { key: 'soundSensitive', icon: 'ear-hearing' },
      { key: 'lightSensitive', icon: 'lightbulb-on-outline' },
      { key: 'touchSensitive', icon: 'hand-back-left-outline' },
      { key: 'meltdown', icon: 'fire' },
      { key: 'shutdown', icon: 'power-sleep' },
      { key: 'masking', icon: 'drama-masks' },
      { key: 'stimming', icon: 'infinity' },
      { key: 'hyperfocus', icon: 'target' },
      { key: 'stuck', icon: 'lock-outline' },
      { key: 'routineDisrupted', icon: 'calendar-remove-outline' },
      { key: 'withdrawal', icon: 'home-heart' },
    ],
  },
  {
    key: 'rest',
    activities: [
      { key: 'break', icon: 'pause-circle-outline' },
      { key: 'walk', icon: 'walk' },
      { key: 'freshAir', icon: 'leaf' },
      { key: 'meditation', icon: 'meditation' },
      { key: 'breathing', icon: 'lungs' },
      { key: 'stretching', icon: 'yoga' },
      { key: 'warmBath', icon: 'bathtub-outline' },
      { key: 'music', icon: 'music-note-outline' },
      { key: 'alone', icon: 'account-outline' },
      { key: 'nothingPlanned', icon: 'calendar-outline' },
      { key: 'saidNo', icon: 'shield-outline' },
    ],
  },
  {
    key: 'food',
    activities: [
      { key: 'cooked', icon: 'chef-hat' },
      { key: 'ateTogether', icon: 'food-outline' },
      { key: 'onTheGo', icon: 'hamburger' },
      { key: 'ordered', icon: 'pizza' },
      { key: 'fruitVegetables', icon: 'food-apple-outline' },
      { key: 'sweets', icon: 'cookie-outline' },
      { key: 'ateLate', icon: 'weather-night' },
      { key: 'newFood', icon: 'star-shooting-outline' },
      { key: 'coffee', icon: 'coffee' },
      { key: 'tea', icon: 'tea-outline' },
      { key: 'alcohol', icon: 'glass-wine' },
    ],
  },
  {
    key: 'chores',
    activities: [
      { key: 'tidied', icon: 'basket-outline' },
      { key: 'cleaned', icon: 'broom' },
      { key: 'laundry', icon: 'washing-machine' },
      { key: 'dishes', icon: 'dishwasher' },
      { key: 'trash', icon: 'trash-can-outline' },
      { key: 'paperwork', icon: 'file-document-outline' },
      { key: 'bills', icon: 'credit-card-outline' },
      { key: 'appointment', icon: 'calendar-check-outline' },
      { key: 'repaired', icon: 'tools' },
      { key: 'plants', icon: 'watering-can-outline' },
      { key: 'parcel', icon: 'package-variant-closed' },
    ],
  },
  {
    key: 'media',
    activities: [
      { key: 'socialMedia', icon: 'thumb-up-outline' },
      { key: 'news', icon: 'newspaper-variant-outline' },
      { key: 'series', icon: 'television-classic' },
      { key: 'shortVideos', icon: 'video-outline' },
      { key: 'podcast', icon: 'podcast' },
      { key: 'audiobook', icon: 'headphones' },
      { key: 'chatted', icon: 'message-outline' },
      { key: 'videoCall', icon: 'phone-in-talk-outline' },
      { key: 'onlineShopping', icon: 'shopping-outline' },
      { key: 'phoneInBed', icon: 'cellphone' },
      { key: 'phoneAway', icon: 'cellphone-off' },
      { key: 'screenFree', icon: 'candle' },
    ],
  },
];

export const TEMPLATE_NAMES: Record<Language, TemplateNames> = { de, en, es, fr, id, it, nl, pl, pt, tr };

export function findTemplate(key: string | undefined): GroupTemplate | undefined {
  return GROUP_TEMPLATES.find((template) => template.key === key);
}

export function templateGroup(key: TemplateKey, language: Language = currentLanguage()): { name: string; text: string } {
  return TEMPLATE_NAMES[language].groups[key];
}

export function templateActivityName(key: TemplateActivityKey, language: Language = currentLanguage()): string {
  return TEMPLATE_NAMES[language].activities[key];
}

const GROUP_BY_NAME = new Map(LANGUAGES.flatMap((language) => GROUP_TEMPLATES.map(({ key }) => [fold(templateGroup(key, language).name), key] as const)));

const ACTIVITY_BY_NAME = new Map(
  LANGUAGES.flatMap((language) => GROUP_TEMPLATES.flatMap(({ activities }) => activities.map((activity) => [fold(templateActivityName(activity.key, language)), activity] as const))),
);

/** The template whose group is called `name` in any language: a group keeps its name when the app's language changes. */
export function templateKeyOf(name: string): TemplateKey | null {
  return GROUP_BY_NAME.get(fold(name.trim())) ?? null;
}

/** The template activity called `name` in any language. */
export function templateActivityKeyOf(name: string): TemplateActivityKey | null {
  return ACTIVITY_BY_NAME.get(fold(name.trim()))?.key ?? null;
}

/**
 * Whether an activity looks as a template made it: its name in any language and still its icon. Nothing
 * stores where an activity came from, so this is a guess: one typed by hand counts as a template's when
 * the user gave it the very same name and icon, and a template's one as the user's own once its icon changed.
 */
export function isTemplateActivity(activity: { name: string; icon?: string }): boolean {
  return ACTIVITY_BY_NAME.get(fold(activity.name.trim()))?.icon === activity.icon;
}
