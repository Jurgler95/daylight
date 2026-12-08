import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText, Card, PressableScale } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import { INSIGHT_MINIMUMS } from '@/lib/insights/readiness';
import { TOUCH_TARGET, spacing, useTheme } from '@/lib/theme';

/**
 * Under today's entries in the first week, in place of "Wendepunkt setzen" and "Selbstversuch
 * starten": both only make sense with weeks of entries, and on day one they read as homework. One
 * quiet line says what the next days bring instead, the same count as the card on "Einblicke", and
 * leads there.
 */
export function FirstWeekCard({ days }: { days: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const missing = Math.max(0, INSIGHT_MINIMUMS.diaryDays - days);
  if (missing === 0) return null;

  return (
    <Card tone="muted">
      <PressableScale
        pressedScale={0.98}
        onPress={() => {
          haptics.tap();
          router.navigate('/insights');
        }}
        accessibilityRole="button"
        style={styles.row}
      >
        <Ionicons name="analytics-outline" size={20} color={colors.accent} />
        <View style={styles.text}>
          <AppText variant="label">{t('insights.ready.missing', { count: missing })}</AppText>
          <AppText variant="caption" muted>
            {t('insights.ready.body')}
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
      </PressableScale>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: TOUCH_TARGET },
  text: { flex: 1, gap: 2 },
});
