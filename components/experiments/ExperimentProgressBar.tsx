import { StyleSheet, View } from 'react-native';

import { radius, useTheme } from '@/lib/theme';

/** The thin bar next to "Tag 5 von 14". The track color depends on the card it lies on. */
export function ExperimentProgressBar({ day, total, trackColor }: { day: number; total: number; trackColor: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.track, { backgroundColor: trackColor }]}>
      <View style={[styles.fill, { backgroundColor: colors.accent, width: `${Math.round((day / total) * 100)}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: radius.sm, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.sm },
});
