import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText, PressableScale } from '@/components/ui';
import type { CapsuleHead } from '@/db/repositories/capsules';
import { capsuleState, openedOn } from '@/lib/capsules/rules';
import { formatDayMonthYear, type DateString } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { TOUCH_TARGET, spacing, useTheme } from '@/lib/theme';

import { MiniEnvelope } from './MiniEnvelope';

/** One letter as a row that opens it, in the list and on its day: when it was written and how it stands. Never any content. */
export function CapsuleRow({ capsule, today }: { capsule: CapsuleHead; today: DateString }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const label = t('capsules.list.letter', { date: formatDayMonthYear(capsule.written_on) });
  const second =
    capsule.opened_at !== null
      ? t('capsules.list.openedOn', { date: formatDayMonthYear(openedOn({ opened_at: capsule.opened_at })) })
      : capsuleState(capsule, today) === 'due'
        ? t('capsules.letter.tapHere')
        : t('capsules.opensOn', { date: formatDayMonthYear(capsule.open_on) });
  return (
    <PressableScale
      pressedScale={0.98}
      onPress={() => {
        haptics.tap();
        router.push({ pathname: '/capsule/[id]', params: { id: String(capsule.id) } });
      }}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${second}`}
      style={styles.row}
    >
      <MiniEnvelope open={capsule.opened_at !== null} />
      <View style={styles.text}>
        <AppText variant="label">{label}</AppText>
        <AppText variant="caption" muted>
          {second}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, minHeight: TOUCH_TARGET + 16, paddingVertical: spacing.xs },
  text: { flex: 1, gap: 2 },
});
