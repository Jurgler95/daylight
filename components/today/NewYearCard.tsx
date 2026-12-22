import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { MiniEnvelope } from '@/components/capsules/MiniEnvelope';
import { AppText, Button, Card } from '@/components/ui';
import { newYearGreeting } from '@/lib/capsules/rules';
import { useNewYearCardDue } from '@/lib/capsules/useCapsules';
import { formatDayMonthYear, type DateString } from '@/lib/dates';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { spacing } from '@/lib/theme';

/**
 * "Ein Brief ins neue Jahr?", from 26 December to 6 January. Away for that year once it was put away
 * or a letter was sealed in these days (`sealCapsule`), and never in the diary's first week.
 */
export function NewYearCard({ today }: { today: DateString }) {
  const { t } = useTranslation();
  const update = useSettingsStore((s) => s.update);
  const due = useNewYearCardDue(today);
  const greeting = newYearGreeting(today);
  if (!greeting || !due) return null;

  return (
    <Card>
      <View style={styles.head}>
        <MiniEnvelope width={48} />
        <View style={styles.text}>
          <AppText variant="headline" accessibilityRole="header">
            {t('capsules.newYear.title')}
          </AppText>
          <AppText muted>{t('capsules.newYear.body', { year: greeting.year, date: formatDayMonthYear(greeting.openOn) })}</AppText>
        </View>
      </View>
      <View style={styles.actions}>
        <Button label={t('capsules.newYear.write')} variant="secondary" onPress={() => router.push('/capsule/new')} />
        <Button
          label={t('capsules.newYear.dismiss')}
          accessibilityHint={t('capsules.newYear.dismissHint')}
          variant="ghost"
          onPress={() => update({ capsule_new_year_done: greeting.year })}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  text: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
});
