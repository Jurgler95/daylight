import { createContext, use, type PropsWithChildren } from 'react';
import { StyleSheet, type ViewProps } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';

import { CARD_OPACITY, radius, spacing, useTheme, withAlpha, type Theme } from '@/lib/theme';

interface Props extends PropsWithChildren<ViewProps> {
  tone?: 'surface' | 'accent' | 'muted';
}

/**
 * Turned on for a screen whose cards come and go with the selection (Today, the day editor):
 * a new card rises in and a leaving one fades. Off everywhere else, so long lists never animate
 * while scrolling. The other cards deliberately do not glide into their new places: on Android a
 * layout transition left cards drawn at their old position when a card above grew (a new chip row),
 * so they overlapped and their buttons could not be tapped (GitHub issue #7).
 */
export const CardMotion = createContext(false);

/** The rounded frame of a card, for a view that looks like one without being one (the top of a summary). */
export const CARD_FRAME = { borderRadius: radius.lg, borderWidth: 1.5 } as const;

/** A warm outline gives every card a cheerful edge on the cream page; accent cards get a blue one. */
export function cardOutline(colors: Theme['colors'], tone: 'surface' | 'accent' | 'muted' = 'surface'): string {
  return tone === 'accent' ? withAlpha(colors.accent, 0.25) : withAlpha(colors.border, 0.9);
}

const ENTER = FadeInDown.duration(180);
const EXIT = FadeOut.duration(100);

export function Card({ tone = 'surface', style, children, ...rest }: Props) {
  const { colors } = useTheme();
  const motion = use(CardMotion);
  const background =
    tone === 'accent' ? colors.accentSoft : tone === 'muted' ? colors.surfaceMuted : colors.surface;
  const outline = cardOutline(colors, tone);
  return (
    <Animated.View
      {...rest}
      entering={motion ? ENTER : undefined}
      exiting={motion ? EXIT : undefined}
      // Slightly translucent, so the logo backdrop shows through; `contrast.test.ts` checks text on the result.
      style={[styles.card, { backgroundColor: withAlpha(background, CARD_OPACITY), borderColor: outline }, style]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { ...CARD_FRAME, padding: spacing.lg, gap: spacing.sm },
});
