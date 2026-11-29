import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card } from '@/components/ui';
import { formatMonthInText, type DateString } from '@/lib/dates';
import { markSummarySeen } from '@/lib/summary/stored';
import { useSummaryForCard } from '@/lib/summary/useSummary';
import { spacing } from '@/lib/theme';

/**
 * "Deine November-Zusammenfassung ist fertig" (E3): from the 1st to the 14th of the month after,
 * the year from 20 December to 14 January. Only a cheap look at the cached entry days, never the
 * model (E13). Opening the summary or putting the card away keeps it away for that period; with
 * the summaries turned off it never comes (E10). The text tells nothing from the diary, so it
 * stays the same with the app lock on.
 */
export function SummaryCard({ today }: { today: DateString }) {
  const { t } = useTranslation();
  const period = useSummaryForCard(today);
  if (!period) return null;

  const title = period.kind === 'month' ? t('summary.card.month', { month: formatMonthInText(period.from) }) : t('summary.card.year', { year: period.year });
  const open = () => {
    markSummarySeen(period.key, today);
    router.push({ pathname: '/summary/[key]', params: { key: period.key } });
  };

  return (
    <Card tone="muted">
      <View style={styles.text}>
        <AppText variant="label">{title}</AppText>
        <AppText variant="caption" muted>
          {t('summary.card.body')}
        </AppText>
      </View>
      <View style={styles.actions}>
        <Button label={t('summary.card.open')} variant="secondary" onPress={open} />
        <Button label={t('summary.card.dismiss')} accessibilityHint={t('summary.card.dismissHint')} variant="ghost" onPress={() => markSummarySeen(period.key, today)} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  text: { gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
