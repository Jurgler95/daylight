import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppearance } from '@/lib/seasons/useDesign';
import { useTheme, withAlpha } from '@/lib/theme';

import { LogoBackdrop, SeasonScatter } from './LogoBackdrop';

/** The glow at the top of a page, in the colour of the seasonal design while one is on. */
export function PageGlow() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const glow = useAppearance()?.glow ?? colors.glow;
  return <LinearGradient pointerEvents="none" colors={[glow, withAlpha(glow, 0)]} style={[styles.glow, { height: insets.top + 320 }]} />;
}

/**
 * What lies behind every page, over its background colour: a sky blue glow fades in from the top edge,
 * so every page starts a little sunnier, with the logo and the motifs of the season strewn over it.
 * Decorative only.
 */
export function PageGround() {
  return (
    <>
      <PageGlow />
      <LogoBackdrop />
      <SeasonScatter />
    </>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute', top: 0, left: 0, right: 0 },
});
