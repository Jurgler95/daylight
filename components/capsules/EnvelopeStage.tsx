import type { PropsWithChildren, ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing } from '@/lib/theme';

/** An envelope in the middle of the desk with a few words below; scrolls when a low screen or large type needs it. */
export function EnvelopeStage({ envelope, children }: PropsWithChildren<{ envelope: ReactNode }>) {
  const insets = useSafeAreaInsets();
  // As much room below as the buttons take above, so the envelope looks centred.
  const room = 48 + spacing.md * 2;
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + room, paddingBottom: insets.bottom + room }]}>
      {envelope}
      <View style={styles.words}>{children}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xxl, paddingHorizontal: spacing.xl },
  words: { alignItems: 'center', gap: spacing.sm, alignSelf: 'stretch' },
});
