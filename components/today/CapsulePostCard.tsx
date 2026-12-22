import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { MiniEnvelope } from '@/components/capsules/MiniEnvelope';
import { LARGE_FONT_SCALE } from '@/components/capsules/sky';
import { AppText, Button, Card } from '@/components/ui';
import { getDb } from '@/db';
import { deferCapsule } from '@/db/repositories/capsules';
import { useWaitingCapsules } from '@/lib/capsules/useCapsules';
import { formatDayMonthYear, type DateString } from '@/lib/dates';
import { mutate } from '@/lib/store/dataVersion';
import { spacing } from '@/lib/theme';

/**
 * "Post von dir": a letter to oneself has arrived. One card however many there are; several lead to
 * the list. "Später lesen" puts them away without a further reminder, they stay under "Zeitkapseln".
 */
export function CapsulePostCard({ today }: { today: DateString }) {
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const waiting = useWaitingCapsules(today);
  const first = waiting[0];
  if (!first) return null;

  const several = waiting.length > 1;
  const open = () => router.push(several ? '/more/capsules' : { pathname: '/capsule/[id]', params: { id: String(first.id) } });
  const later = () => mutate(() => getDb().transaction((tx) => waiting.forEach((capsule) => deferCapsule(tx, capsule.id, today))));

  return (
    <Card>
      <View style={styles.head}>
        <MiniEnvelope width={48} />
        <View style={styles.text}>
          <AppText variant="headline" accessibilityRole="header">
            {several ? t('capsules.today.several', { count: waiting.length }) : t('capsules.notify.title')}
          </AppText>
          <AppText muted>{several ? t('capsules.today.severalBody') : t('capsules.notify.body', { date: formatDayMonthYear(first.written_on) })}</AppText>
        </View>
      </View>
      <View style={[styles.actions, fontScale >= LARGE_FONT_SCALE && styles.stacked]}>
        <Button label={t('capsules.letter.openAction')} onPress={open} />
        <Button label={t('capsules.today.later')} accessibilityHint={t('capsules.today.laterHint')} variant="ghost" onPress={later} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  text: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  stacked: { flexDirection: 'column', flexWrap: 'nowrap' },
});
