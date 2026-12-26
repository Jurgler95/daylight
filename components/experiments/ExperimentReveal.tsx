import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { AppText, Card } from '@/components/ui';
import { Sparks } from '@/components/ui/Sparks';
import { haptics } from '@/lib/haptics';
import { radius, spacing, useTheme } from '@/lib/theme';

/** The page has to be in view for this long before it starts. */
export const REVEAL_DELAY_MS = 400;
/** The bar fills for this long, then the sparks fly and the words appear. */
export const FILL_MS = 1200;
/** When the comparison may follow. */
export const REVEAL_MS = 2500;

/** `waiting` until somebody can see it, `running` once, `over` is the last picture and stays. */
export type RevealPhase = 'waiting' | 'running' | 'over';

/**
 * On the first look at a self-experiment that reached its last day: the bar fills up, sparks, and how
 * long it was kept up. Never a word about how the comparison turned out. Moves only in `running`;
 * with reduced motion the page goes straight to `over`.
 */
export function ExperimentReveal({ days, kept, phase, onEnd }: { days: number; kept: number; phase: RevealPhase; onEnd: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const last = phase === 'over' ? 1 : 0;
  const fill = useSharedValue(last);
  const check = useSharedValue(last);
  const words = useSharedValue(last);
  const burst = useSharedValue(last);

  useEffect(() => {
    if (phase === 'waiting') return;
    if (phase === 'over') {
      // Skipped or run to its end: everything stands in its last place.
      for (const value of [fill, check, words, burst]) value.value = 1;
      return;
    }
    fill.value = withTiming(1, { duration: FILL_MS, easing: Easing.inOut(Easing.cubic) });
    const full = setTimeout(() => {
      haptics.celebrate();
      check.value = withSpring(1, { damping: 9, stiffness: 180 });
      words.value = withTiming(1, { duration: 300 });
      burst.value = withTiming(1, { duration: REVEAL_MS - FILL_MS, easing: Easing.out(Easing.cubic) });
    }, FILL_MS);
    const end = setTimeout(onEnd, REVEAL_MS);
    return () => {
      clearTimeout(full);
      clearTimeout(end);
    };
    // Runs once per phase; `onEnd` only sets the phase.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  const checkStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, check.value * 2), transform: [{ scale: check.value }] }));
  const wordsStyle = useAnimatedStyle(() => ({ opacity: words.value }));

  return (
    // The words have their place from the start, so nothing moves when they appear.
    <Card tone="accent" style={styles.card}>
      <View style={styles.badge}>
        <Sparks burst={burst} style={styles.sparks} />
        <Animated.View style={[styles.check, { backgroundColor: colors.accent }, checkStyle]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Ionicons name="checkmark" size={32} color={colors.textOnAccent} />
        </Animated.View>
      </View>
      <View style={[styles.track, { backgroundColor: colors.surface }]}>
        <Animated.View style={[styles.fill, { backgroundColor: colors.accent }, fillStyle]} />
      </View>
      <Animated.View style={[styles.words, wordsStyle]} accessibilityLiveRegion="polite">
        <AppText variant="title" color={colors.accent} style={styles.center}>
          {t('experiments.done.finished', { count: days })}
        </AppText>
        {kept > 0 ? <AppText style={styles.center}>{t('experiments.done.kept', { count: kept })}</AppText> : null}
      </Animated.View>
    </Card>
  );
}

const BADGE = 56;
const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  badge: { width: BADGE, height: BADGE, alignItems: 'center', justifyContent: 'center' },
  sparks: { top: BADGE / 2 - 8, left: BADGE / 2 - 8 },
  check: { width: BADGE, height: BADGE, borderRadius: BADGE / 2, alignItems: 'center', justifyContent: 'center' },
  track: { alignSelf: 'stretch', height: 10, borderRadius: radius.sm, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.sm },
  words: { alignItems: 'center', gap: spacing.xs },
  center: { textAlign: 'center' },
});
