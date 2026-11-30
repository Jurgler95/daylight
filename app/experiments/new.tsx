import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { StartDateRow } from '@/components/experiments/StartDateRow';
import { AppText, Button, Card, Screen, SelectRow, TextField, ToggleRow } from '@/components/ui';
import { getDb } from '@/db';
import { createExperiment, updateExperiment } from '@/db/repositories/experiments';
import { formatDayMonth, formatLong, type DateString } from '@/lib/dates';
import { useToday } from '@/lib/dates/useToday';
import { experimentBaseline } from '@/lib/experiments/baseline';
import {
  answersOutside,
  cleanTitle,
  DEFAULT_EXPERIMENT_WEEKS,
  endFromStart,
  experimentLength,
  experimentState,
  beforeInOwnRun,
  isDuplicate,
  latestRun,
  newDatesProblem,
  newExperimentProblem,
  overlapsOwnRun,
  repeatLength,
  repeatStart,
  sameTitle,
  startBounds,
  TITLE_MAX_LENGTH,
  type ExperimentProblem,
} from '@/lib/experiments/rules';
import { useExperiment, useExperimentDays, useExperiments } from '@/lib/experiments/useExperiments';
import { lengthChoices } from '@/lib/experiments/view';
import { haptics } from '@/lib/haptics';
import { readInsightDays } from '@/lib/insights/useInsights';
import { mutate, useQuery } from '@/lib/store/dataVersion';
import { useTheme } from '@/lib/theme';

/**
 * `/experiments/new` sets up an experiment, `?id=` edits one, `?repeat=` sets up another run of one
 * that is over ("Noch einmal machen": same title, note and daily question, a new start). Title,
 * note and the daily question can always change; start and length only while it is planned or
 * running. A plain page in daylight, no dawn.
 */
export default function ExperimentFormScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ id?: string; repeat?: string }>();
  const today = useToday();
  const existing = useExperiment(params.id ? Number(params.id) : -1);
  const picked = useExperiment(!params.id && params.repeat ? Number(params.repeat) : -1);
  const experiments = useExperiments();
  // A repeat follows the latest run of its title, whichever run it was started from.
  const source = picked ? (latestRun(experiments, picked.title) ?? picked) : null;
  const answers = useExperimentDays(params.id ? Number(params.id) : -1);
  const editing = !!params.id;
  const initialDays = existing ? experimentLength(existing) : source ? repeatLength(source) : DEFAULT_EXPERIMENT_WEEKS * 7;
  const initialStart = (existing?.start_date ?? (source ? repeatStart(source, initialDays, today) : today)) as DateString;
  // What the form starts with, so leaving an untouched repeat asks nothing.
  const initial = existing ?? source;
  const initialTitle = initial?.title ?? '';
  const initialNote = initial?.note ?? '';
  const initialCheckIn = initial?.check_in ?? false;

  const [title, setTitle] = useState(initialTitle);
  const [note, setNote] = useState(initialNote);
  const [start, setStart] = useState<DateString>(initialStart);
  const [days, setDays] = useState(initialDays);
  const [checkIn, setCheckIn] = useState(initialCheckIn);
  const [tried, setTried] = useState(false);
  const navigation = useNavigation();
  // Set right before a deliberate exit (saved), so the guard below lets it through.
  const leaving = useRef(false);

  const datesOpen = !existing || experimentState(existing, today) !== 'over';
  const datesChanged = start !== initialStart || days !== initialDays;
  const datesProblem: ExperimentProblem | null = !existing
    ? newExperimentProblem({ title, start, days }, today)
    : cleanTitle(title) === null
      ? 'title'
      : datesChanged
        ? newDatesProblem(existing, { start, days }, today)
        : null;
  const bounds = startBounds(today);
  const end = datesOpen ? endFromStart(start, days) : (existing!.end_date as DateString);
  const problem =
    datesProblem ??
    (isDuplicate(experiments, { title, start_date: start }, existing?.id)
      ? 'duplicate'
      : (!existing || !sameTitle(existing, { title }) || datesChanged) && overlapsOwnRun(experiments, { title, start_date: start, end_date: end }, existing?.id)
        ? 'runOverlap'
        : null);
  // Before it is decided, not on the result page: with too few days before the start there is
  // nothing to compare with yet, and a later start gives the days before a chance to fill up.
  const entryDates = useQuery(() => new Set<string>(readInsightDays().map((day) => day.date)), []);
  const baseline = datesOpen && (!existing || experimentState(existing, today) === 'planned') ? experimentBaseline(entryDates, start, days, today) : null;
  const thin = baseline !== null && !baseline.enough;
  // "Davor" inside an earlier run of the same title compares run with run, not with the usual days.
  const beforeIsRun = datesOpen && beforeInOwnRun(experiments, { title, start, days }, existing?.id);
  const dirty = title !== initialTitle || note !== initialNote || checkIn !== initialCheckIn || datesChanged;

  usePreventRemove(dirty, ({ data }) => {
    if (leaving.current) {
      navigation.dispatch(data.action);
      return;
    }
    Alert.alert(existing ? t('entry.unsavedTitle') : t('experiments.form.discardTitle'), undefined, [
      { text: t('entry.keepEditing'), style: 'cancel' },
      { text: t('entry.discard'), style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  if (editing && !existing) {
    return (
      <Screen back title={t('experiments.form.editTitle')} backLabel={t('common.back')}>
        <AppText muted>{t('experiments.gone')}</AppText>
      </Screen>
    );
  }

  const save = () => {
    if (leaving.current) return;
    setTried(true);
    if (problem) {
      haptics.off();
      return;
    }
    // New dates remove the answers outside them, like "Jetzt beenden"; it says so first.
    if (existing && datesChanged && answersOutside(answers, { start_date: start, end_date: end }) > 0) {
      Alert.alert(t('experiments.datesAnswersTitle'), t('experiments.datesAnswersText', { title: cleanTitle(title) ?? existing.title, start: formatLong(start), end: formatLong(end) }), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('experiments.form.save'), style: 'destructive', onPress: write },
      ]);
      return;
    }
    write();
  };

  const write = () => {
    try {
      if (existing) {
        mutate(() =>
          updateExperiment(getDb(), existing.id, { title, note, check_in: checkIn, ...(datesChanged ? { dates: { start_date: start, days } } : {}) }, today),
        );
        haptics.confirm();
        leaving.current = true;
        router.back();
        return;
      }
      const created = mutate(() => createExperiment(getDb(), { title, note, start_date: start, days, check_in: checkIn }, today));
      haptics.confirm();
      leaving.current = true;
      router.replace({ pathname: '/experiments/[id]', params: { id: String(created.id) } });
    } catch (error) {
      Alert.alert(t('common.error'), error instanceof Error ? error.message : String(error));
    }
  };

  const lengthLabel = (value: number) =>
    value % 7 === 0 ? t('experiments.form.weeks', { count: value / 7 }) : t('experiments.form.days', { count: value });

  return (
    <Screen back title={t(existing ? 'experiments.form.editTitle' : source ? 'experiments.form.repeatTitle' : 'experiments.form.newTitle')} backLabel={t('common.back')}>
      <Card>
        <TextField
          label={t('experiments.form.titleLabel')}
          value={title}
          placeholder={t('experiments.form.titlePlaceholder')}
          maxLength={TITLE_MAX_LENGTH}
          onChangeText={setTitle}
        />
        <TextField label={t('experiments.form.noteLabel')} value={note} placeholder={t('experiments.form.notePlaceholder')} multiline onChangeText={setNote} />
        {source ? (
          <AppText variant="caption" muted>
            {t('experiments.form.repeatHint', { date: formatLong(source.end_date as DateString) })}
          </AppText>
        ) : null}
        {beforeIsRun ? (
          <AppText variant="caption" muted>
            {t('experiments.form.beforeIsRun')}
          </AppText>
        ) : null}
      </Card>
      <Card>
        <StartDateRow label={t('experiments.form.start')} value={start} min={bounds.min} max={bounds.max} disabled={!datesOpen} onChange={setStart} />
        {datesOpen ? (
          <SelectRow
            label={t('experiments.form.length')}
            value={String(days)}
            sections={[{ options: lengthChoices(initialDays).map((value) => ({ value: String(value), label: lengthLabel(value) })) }]}
            closeLabel={t('common.close')}
            onChange={(value) => setDays(Number(value))}
          />
        ) : null}
        <AppText variant="caption" muted>
          {datesOpen ? t('experiments.form.endsOn', { date: formatLong(end) }) : t('experiments.form.datesLocked', { date: formatLong(end) })}
        </AppText>
      </Card>
      {thin ? (
        <Card tone="muted">
          <AppText variant="label">{t('experiments.form.baselineTitle')}</AppText>
          <AppText muted>
            {baseline.days === 0 ? t('experiments.noBefore') : t('experiments.form.baselineFew', { count: baseline.days })}{' '}
            {t('experiments.form.baselineNeeded', { count: baseline.needed })}
          </AppText>
          {baseline.later ? (
            <>
              <Button
                variant="secondary"
                label={t('experiments.form.baselineLater', { date: formatDayMonth(baseline.later) })}
                onPress={() => setStart(baseline.later!)}
              />
              <AppText variant="caption" muted>
                {t('experiments.form.baselineLaterHint')}
              </AppText>
            </>
          ) : null}
        </Card>
      ) : null}
      {datesOpen ? (
        // Once it is over the editor asks no more (E17), so the switch would change nothing.
        <Card>
          <ToggleRow label={t('experiments.form.checkIn')} hint={t('experiments.form.checkInHint')} value={checkIn} onChange={setCheckIn} />
        </Card>
      ) : null}
      <AppText variant="caption" muted>
        {t('experiments.form.honest')}
      </AppText>
      {tried && problem ? (
        <AppText variant="caption" color={colors.danger} accessibilityLiveRegion="polite">
          {t(`experiments.problem.${problem}`)}
        </AppText>
      ) : null}
      <Button label={t(existing ? 'experiments.form.save' : thin ? 'experiments.form.createAnyway' : 'experiments.form.create')} onPress={save} />
    </Screen>
  );
}
