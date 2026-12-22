import { typography, useTheme, type ColorScheme } from '@/lib/theme';

/**
 * Colours of the sky a letter travels through: a bright day, the counterpart to the night of a
 * turning point (`DAWN`), and a calm blue evening for the dark scheme. Only the envelope, its seal
 * and the two scenes use them; the pages for writing and reading take theirs from the theme.
 * `lib/theme/__tests__/contrast.test.ts` checks the text on every part of it.
 */
const day = {
  /** The sky from top to bottom, at `SKY_STOPS`. */
  sky: ['#74B4F6', '#A9D3FB', '#DCEEFF', '#FFF3CF'] as readonly [string, string, string, string],
  cloud: '#FFFFFF',
  /** The sunshine behind the envelope: nearly white, a real yellow turns the blue below it to grey. */
  glow: '#FFFAE6',
  /** Text straight on the sky. */
  text: '#13213A',
  textSoft: '#263A5C',
  envelope: '#FFFFFF',
  /** The flap and the lower fold, a breath of blue against the rest of the front. */
  envelopeFold: '#F1F7FF',
  envelopeInside: '#CFE2FA',
  envelopeEdge: '#9CC0EE',
  onEnvelope: '#13213A',
  /** The blank back of the folded letter. */
  paperBack: '#FFFFFF',
  /** The seal: a small sun with the spiral of the logo. */
  sun: '#FFC93C',
  sunEdge: '#E8920C',
  sunMark: '#6B3A00',
  /** What the sun sets free when it breaks. */
  light: '#FFEBA8',
  /** Shadows and the dark side of folded paper. */
  shade: '#0B2A55',
};

export type SkyColors = { readonly [K in keyof typeof day]: (typeof day)[K] };

export const SKY_LIGHT: SkyColors = day;

export const SKY_DARK: SkyColors = {
  sky: ['#14284C', '#1C3560', '#264470', '#2C4972'],
  cloud: '#7C9CCB',
  glow: '#F3E3C4',
  text: '#E9EFF9',
  textSoft: '#DFE6F3',
  // Paper in the evening: light enough to be the brightest thing, too dim to dazzle.
  envelope: '#BFD0E8',
  envelopeFold: '#CBD9ED',
  envelopeInside: '#8CA5C9',
  envelopeEdge: '#7F9AC2',
  onEnvelope: '#13213A',
  // Lighter than the card it is the back of, or it would look like a hole in the envelope.
  paperBack: '#3D5984',
  sun: '#F3BC45',
  sunEdge: '#C97F12',
  sunMark: '#5A3000',
  light: '#FFE9B0',
  shade: '#050D1C',
};

export const SKY_STOPS = [0, 0.42, 0.78, 1] as const;
/** The clouds let this much of the sky through at least. */
export const CLOUD_OPACITY: Record<ColorScheme, number> = { light: 0.7, dark: 0.16 };
/** The sunshine at its middle; it fades to nothing at its edge, see `glowAt`. */
export const GLOW_OPACITY: Record<ColorScheme, number> = { light: 0.95, dark: 0.2 };
/** Steps of the sunshine from its middle to its edge: distance and share of `GLOW_OPACITY`. */
export const GLOW_STEPS = [
  [0, 1],
  [0.35, 0.62],
  [0.65, 0.2],
  [1, 0],
] as const;

export function skyOf(scheme: ColorScheme): SkyColors {
  return scheme === 'dark' ? SKY_DARK : SKY_LIGHT;
}

export function useSky(): SkyColors {
  return skyOf(useTheme().scheme);
}

/** The letter itself: the app's own text, with a little more air between the lines. */
export const LETTER_TEXT = { ...typography.body, lineHeight: 25 } as const;

/** From this system font size on, the postmark stands above the text. */
export const LARGE_FONT_SCALE = 1.3;
/** Dates drawn onto the envelope and the postmark grow no further; the same date stands as text nearby. */
export const DRAWN_FONT_SCALE = 1.2;
