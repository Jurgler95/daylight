import { Ionicons } from '@expo/vector-icons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, PressableScale } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import type { IconName } from '@/lib/icons';
import { TOUCH_TARGET, spacing, useTheme } from '@/lib/theme';

interface LineProps {
  icon: IconName;
  title: string;
  detail?: string;
  /** What a screen reader says instead of `detail`, where that holds a sign like "Ø". */
  spokenDetail?: string;
  /** Something on the right before the chevron, e.g. a count. */
  trailing?: ReactNode;
}

/** A row naming an activity; tapping opens its detail page, from every card alike. */
export function ActivityLine({ activityId, ...line }: LineProps & { activityId: number }) {
  return <InsightLine {...line} onPress={() => router.push({ pathname: '/activity/[id]', params: { id: String(activityId) } })} />;
}

/** A row with an icon, a title and a detail that opens a detail page, like the activities on every card. */
export function InsightLine({ icon, title, detail, spokenDetail, trailing, onPress }: LineProps & { onPress: () => void }) {
  const said = spokenDetail ?? detail;
  const { colors } = useTheme();
  return (
    <PressableScale
      pressedScale={0.98}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={said ? `${title}. ${said}` : title}
      style={styles.row}
    >
      <View style={[styles.icon, { backgroundColor: colors.surfaceMuted }]}>
        <MaterialCommunityIcons name={icon} size={18} color={colors.text} />
      </View>
      <View style={styles.text}>
        <AppText variant="label">{title}</AppText>
        {detail ? (
          <AppText variant="caption" muted>
            {detail}
          </AppText>
        ) : null}
      </View>
      {trailing}
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </PressableScale>
  );
}

/** The same row without a page behind it: an icon, a title and a detail, read as one. */
export function InfoLine({ icon, title, detail }: { icon: IconName; title: string; detail: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessible accessibilityLabel={`${title}. ${detail}`}>
      <View style={[styles.icon, { backgroundColor: colors.surfaceMuted }]}>
        <MaterialCommunityIcons name={icon} size={18} color={colors.text} />
      </View>
      <View style={styles.text}>
        <AppText variant="label">{title}</AppText>
        <AppText variant="caption" muted>
          {detail}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: TOUCH_TARGET, paddingVertical: spacing.xs },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
});
