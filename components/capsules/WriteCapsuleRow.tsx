import { Ionicons } from '@expo/vector-icons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { AppText, PressableScale } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import { TOUCH_TARGET, spacing, useTheme } from '@/lib/theme';

/**
 * The quiet row "Einen Brief an dich schreiben", where the app looks back anyway: a year ago in
 * "Rückblick", a turning point just set, the end of a year's summary. Ask `useOffersCapsule` first.
 */
export function WriteCapsuleRow() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <PressableScale
      pressedScale={0.98}
      onPress={() => {
        haptics.tap();
        router.push('/capsule/new');
      }}
      accessibilityRole="button"
      style={styles.row}
    >
      <MaterialCommunityIcons name="email-outline" size={20} color={colors.accent} />
      <AppText variant="label" style={styles.text}>
        {t('capsules.today.write')}
      </AppText>
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: TOUCH_TARGET },
  text: { flex: 1 },
});
