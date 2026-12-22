import type { PropsWithChildren, ReactNode } from 'react';
import { ScrollView, StyleSheet, type ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing } from '@/lib/theme';

/** An envelope in the middle of the sky with a few words below; scrolls when a low screen or large type needs it. */
export function EnvelopeStage({ envelope, wordsStyle, children }: PropsWithChildren<{ envelope: ReactNode; wordsStyle?: AnimatedStyle<ViewStyle> }>) {
  const insets = useSafeAreaInsets();
  // As much room below as the buttons take above, so the envelope looks centred.
  const room = 48 + spacing.md * 2;
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + room, paddingBottom: insets.bottom + room }]}>
      {/* Below the words, or the sunshine around it would wash them out. */}
      {envelope}
      <Animated.View style={[styles.words, wordsStyle]}>{children}</Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xxl, paddingHorizontal: spacing.xl },
  words: { alignItems: 'center', gap: spacing.sm, alignSelf: 'stretch' },
});
