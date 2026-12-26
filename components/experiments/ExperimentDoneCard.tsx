import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card } from '@/components/ui';
import { getDb } from '@/db';
import { markExperimentSeen } from '@/db/repositories/experiments';
import type { DateString } from '@/lib/dates';
import { experimentLength } from '@/lib/experiments/rules';
import { useFinishedExperiment } from '@/lib/experiments/useExperiments';
import { mutate } from '@/lib/store/dataVersion';
import { spacing, useTheme } from '@/lib/theme';

import { ExperimentProgressBar } from './ExperimentProgressBar';

/**
 * The card on "Heute" once an experiment is over (`finishedToShow` in `lib/experiments/view.ts`), one
 * after the other when there are several. One that reached its last day gets a coloured card with a
 * full bar, which never says how the comparison turned out; one a "no" ended gets a quiet one.
 * Opening the comparison marks it seen, and so does "Schließen".
 */
export function ExperimentDoneCard({ today }: { today: DateString }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const finished = useFinishedExperiment(today);
  if (!finished) return null;
  const { experiment, kind, enough } = finished;
  const { id, title } = experiment;
  const days = experimentLength(experiment);
  const early = kind === 'early';

  const actions = (
    <View style={styles.actions}>
      {/* Only names a comparison when there is one. */}
      <Button
        label={t(enough ? 'experiments.done.open' : 'experiments.done.view')}
        variant={early ? 'secondary' : 'primary'}
        onPress={() => router.push({ pathname: '/experiments/[id]', params: { id: String(id) } })}
      />
      <Button label={t('common.close')} variant="ghost" onPress={() => mutate(() => markExperimentSeen(getDb(), id))} />
    </View>
  );

  if (early) {
    return (
      <Card tone="muted">
        <AppText variant="headline" accessibilityRole="header">
          {t('experiments.done.title', { title })}
        </AppText>
        <AppText color={colors.textMuted}>{t('experiments.done.early', { count: days })}</AppText>
        {actions}
      </Card>
    );
  }
  return (
    <Card tone="accent">
      <View style={styles.head}>
        <Ionicons name="checkmark-circle" size={36} color={colors.accent} importantForAccessibility="no" />
        <View style={styles.words}>
          <AppText variant="headline" color={colors.accent} accessibilityRole="header">
            {t('experiments.done.finished', { count: days })}
          </AppText>
          <AppText>{t(kind === 'result' ? 'experiments.done.ready' : 'experiments.done.ranThrough', { title })}</AppText>
        </View>
      </View>
      <ExperimentProgressBar day={days} total={days} trackColor={colors.surface} />
      {actions}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  words: { flex: 1, gap: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
