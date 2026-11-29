import glyphMap from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json';

import type { IconName } from './index';

/** The family name the icon font is loaded under (`Font.loadAsync` in `useAppBootstrap`). */
export const ICON_FONT_FAMILY = 'material-community';

const glyphs = glyphMap as Record<string, number>;

/**
 * The character of a MaterialCommunityIcons glyph, for drawing an icon as text inside an SVG that
 * is turned into a picture (story cards). Empty for an unknown name.
 */
export function iconGlyph(name: IconName | string): string {
  const code = glyphs[name];
  return typeof code === 'number' ? String.fromCodePoint(code) : '';
}
