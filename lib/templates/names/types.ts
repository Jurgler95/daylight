/**
 * The words of the group templates (`../catalog.ts`), one file per language next to this one. Plain and
 * neutral: they say what was, without a diagnosis, a judgement or a promise. No name may be one the app
 * already knows in any language (`../__tests__/names.test.ts`), or an import would mix the two up.
 */

export type TemplateKey = 'body' | 'energy' | 'senses' | 'overwhelm' | 'rest' | 'food' | 'chores' | 'media';

export type TemplateActivityKey =
  | 'headache'
  | 'migraine'
  | 'backPain'
  | 'neckPain'
  | 'stomachAche'
  | 'nausea'
  | 'tense'
  | 'racingHeart'
  | 'dizziness'
  | 'exhausted'
  | 'rested'
  | 'energetic'
  | 'overload'
  | 'soundSensitive'
  | 'lightSensitive'
  | 'touchSensitive'
  | 'meltdown'
  | 'shutdown'
  | 'masking'
  | 'stimming'
  | 'hyperfocus'
  | 'stuck'
  | 'routineDisrupted'
  | 'withdrawal'
  | 'break'
  | 'walk'
  | 'freshAir'
  | 'meditation'
  | 'breathing'
  | 'stretching'
  | 'warmBath'
  | 'music'
  | 'alone'
  | 'nothingPlanned'
  | 'saidNo'
  | 'cooked'
  | 'ateTogether'
  | 'onTheGo'
  | 'ordered'
  | 'fruitVegetables'
  | 'sweets'
  | 'ateLate'
  | 'newFood'
  | 'coffee'
  | 'tea'
  | 'alcohol'
  | 'tidied'
  | 'cleaned'
  | 'laundry'
  | 'dishes'
  | 'trash'
  | 'paperwork'
  | 'bills'
  | 'appointment'
  | 'repaired'
  | 'plants'
  | 'parcel'
  | 'socialMedia'
  | 'news'
  | 'series'
  | 'shortVideos'
  | 'podcast'
  | 'audiobook'
  | 'chatted'
  | 'videoCall'
  | 'onlineShopping'
  | 'phoneInBed'
  | 'phoneAway'
  | 'screenFree';

export interface TemplateNames {
  /** The name the group gets, and one sentence about it for the overview. */
  groups: Record<TemplateKey, { name: string; text: string }>;
  activities: Record<TemplateActivityKey, string>;
}
