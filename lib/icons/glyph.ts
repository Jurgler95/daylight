import glyphMap from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json';

import type { IconName } from './index';

/** The family name the icon font is loaded under (`Font.loadAsync` in `useAppBootstrap`). */
export const ICON_FONT_FAMILY = 'material-community';

/**
 * Read from the glyph map itself rather than through `iconGlyphs()` in `./font`: that one loads the
 * icon component and its font, which pure modules and Jest (where the component is mocked) do
 * without. Both read the same map of `@expo/vector-icons`.
 */
const glyphs = glyphMap as Record<string, number>;

/**
 * The character of a MaterialCommunityIcons glyph, for drawing an icon as text inside an SVG that
 * is turned into a picture (story cards). Empty for an unknown name.
 */
export function iconGlyph(name: IconName | string): string {
  const code = glyphs[name];
  return typeof code === 'number' ? String.fromCodePoint(code) : '';
}
