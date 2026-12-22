import { useTheme, withAlpha, type ColorScheme } from '@/lib/theme';

/**
 * Colours of the time capsules, a world of their own like `DAWN` for turning points: letter paper,
 * envelope and red wax on a dark fir green desk. Fixed, not part of the theme, one set per scheme.
 * `lib/theme/__tests__/contrast.test.ts` checks every pair that carries text.
 */
export const POST_LIGHT = {
  /** The desk, from top to bottom. */
  desk: '#12302B',
  deskLow: '#1D463D',
  /** Text straight on the desk. */
  onDesk: '#F6EFDD',
  onDeskSoft: '#C9D6CC',
  /** The chosen time, the ring while holding, main buttons on the desk. */
  brass: '#E9C46A',
  onBrass: '#24312D',
  paper: '#FBF5E6',
  /** Hairline around paper and envelope, folds. */
  paperLine: '#E3D8BD',
  ink: '#24312D',
  inkSoft: '#5A655F',
  stamp: '#35655C',
  /** "Still missing" on paper. */
  alert: '#A93423',
  /** Line around what is not chosen on the desk; its fill is `CHIP_ALPHA` white. */
  chipLine: '#C9D6CC',
  /** The chosen answer to a prediction, on paper. */
  choice: '#35655C',
  onChoice: '#FBF5E6',
  envelope: '#EADDC0',
  envelopeInside: '#D3C29C',
  onEnvelope: '#24312D',
  wax: '#C2402E',
  waxRim: '#A93423',
  /** The pressed disc in the seal, and the line around it. */
  waxDisc: '#A93423',
  waxMark: '#FFF3E4',
};

export type Post = { readonly [K in keyof typeof POST_LIGHT]: string };

export const POST_DARK: Post = {
  ...POST_LIGHT,
  desk: '#0B1F1B',
  deskLow: '#15342E',
  paper: '#2F312A',
  paperLine: '#4A4C42',
  ink: '#F1E9D6',
  inkSoft: '#B9B4A2',
  stamp: '#9DBDB4',
  alert: '#EE8B78',
  choice: '#9DBDB4',
  onChoice: '#2F312A',
  envelope: '#6A5F48',
  envelopeInside: '#5B513D',
  onEnvelope: '#F6EFDD',
  // Red wax hardly stands out from the dark envelope, hence the light rim.
  waxRim: '#F2A08E',
  waxDisc: '#C2402E',
};

/** Opacity of the white that fills chips and buttons on the desk. */
export const CHIP_ALPHA = 0.08;
export const CHIP_FILL = withAlpha('#FFFFFF', CHIP_ALPHA);

export function postOf(scheme: ColorScheme): Post {
  return scheme === 'dark' ? POST_DARK : POST_LIGHT;
}

export function usePost(): Post {
  return postOf(useTheme().scheme);
}

/**
 * The letter itself: Android's own serif, upright, the placeholder included, or the type would jump
 * with the first character.
 */
export const LETTER_TEXT = { fontFamily: 'serif', fontSize: 18, lineHeight: 28 } as const;
/** The date at the head of a letter. */
export const LETTER_DATE = { fontFamily: 'serif', fontSize: 14, lineHeight: 20 } as const;

/** From this system font size on, buttons stand below each other and the postmark above the text. */
export const LARGE_FONT_SCALE = 1.3;
/** Dates drawn onto the envelope and the postmark grow no further; the same date stands as text nearby. */
export const DRAWN_FONT_SCALE = 1.2;
