import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText, Card, Chip, PressableScale } from '@/components/ui';
import { formatLong, type DateString } from '@/lib/dates';
import { endOnDayBefore, experimentProgress } from '@/lib/experiments/rules';
import type { CheckInRow } from '@/lib/entry/useEntryEditor';
import { haptics } from '@/lib/haptics';
import { upper } from '@/lib/i18n/language';
import { TOUCH_TARGET, spacing, useTheme } from '@/lib/theme';

import { ExperimentProgressBar } from './ExperimentProgressBar';

interface Props {
  rows: CheckInRow[];
  date: DateString;
  onTap: (experimentId: number, kept: boolean) => void;
}

/**
 * "Kept today?" in the entry editor, one line per experiment that asks on the entry's day. A tap on
 * the picked answer takes it back. A "no" ends the experiment, so it asks first; the editor carries
 * it out only with "Speichern". The progress line counts up to the entry's day, not today, and opens
 * the comparison on top of the editor, so the draft is still there on the way back.
 */
export function CheckInCard({ rows, date, onTap }: Props) {
  const { t } = useTranslation();
  if (rows.length === 0) return null;

  const no = (row: CheckInRow) => {
    if (row.answer === false) return onTap(row.experiment.id, false);
    Alert.alert(
      t('experiments.checkIn.noTitle'),
      t('experiments.checkIn.noText', { title: row.experiment.title, date: formatLong(endOnDayBefore(row.experiment, date)) }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('experiments.checkIn.noConfirm'), style: 'destructive', onPress: () => onTap(row.experiment.id, false) },
      ],
    );
  };

  return (
    <Card>
      <AppText variant="caption" muted>
        {upper(t(rows.length > 1 ? 'experiments.title' : 'experiments.one'))}
      </AppText>
      {rows.map((row) => (
        <View key={row.experiment.id} style={styles.row}>
          <AppText variant="label">{t('experiments.checkIn.question', { title: row.experiment.title })}</AppText>
          <ProgressLink experiment={row.experiment} date={date} />
          <View style={styles.answers}>
            <Chip label={t('experiments.checkIn.yes')} selected={row.answer === true} onPress={() => onTap(row.experiment.id, true)} />
            <Chip label={t('experiments.checkIn.no')} selected={row.answer === false} onPress={() => no(row)} />
          </View>
          {row.endsOn ? (
            <AppText variant="caption" muted>
              {t('experiments.checkIn.endsOnSave', { date: formatLong(row.endsOn) })}
            </AppText>
          ) : null}
        </View>
      ))}
    </Card>
  );
}

/** "Tag 6 von 28" with the bar; a tap opens the experiment. */
function ProgressLink({ experiment, date }: { experiment: CheckInRow['experiment']; date: DateString }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { day, total } = experimentProgress(experiment, date);
  return (
    <PressableScale
      pressedScale={0.98}
      onPress={() => {
        haptics.tap();
        router.push({ pathname: '/experiments/[id]', params: { id: String(experiment.id) } });
      }}
      accessibilityRole="button"
      accessibilityLabel={t('experiments.today.a11y', { title: experiment.title, day, total })}
      style={styles.progress}
    >
      <AppText variant="caption" muted>
        {t('experiments.progress', { day, total })}
      </AppText>
      <View style={styles.bar}>
        <ExperimentProgressBar day={day} total={total} trackColor={colors.surfaceMuted} />
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm },
  answers: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  progress: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: TOUCH_TARGET },
  bar: { flex: 1 },
});
