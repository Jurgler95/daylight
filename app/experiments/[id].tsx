import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import { ExperimentReveal, REVEAL_DELAY_MS, type RevealPhase } from '@/components/experiments/ExperimentReveal';
import { ActivityLine } from '@/components/insights/ActivityLine';
import { InsightCard } from '@/components/insights/InsightCard';
import { LevelBar } from '@/components/insights/LevelBar';
import { MoodLineChart } from '@/components/insights/MoodLineChart';
import { StatTile } from '@/components/insights/StatTile';
import { UsualRows } from '@/components/insights/UsualRows';
import { ValueRow } from '@/components/insights/ValueRow';
import { AppText, Card, EmptyState, ListRow, Screen } from '@/components/ui';
import { getDb } from '@/db';
import { deleteExperiment, endExperiment, markExperimentSeen } from '@/db/repositories/experiments';
import type { Experiment } from '@/db/schema';
import { activityLabel, levelMood } from '@/lib/catalog/catalog';
import { useCatalog } from '@/lib/catalog/useCatalog';
import { formatLong, formatRange, formatShortWithYear, type DateString } from '@/lib/dates';
import { useToday } from '@/lib/dates/useToday';
import type { AfterwardsReady, CheckInCounts, ExperimentComparison } from '@/lib/experiments/compare';
import { celebrates } from '@/lib/experiments/finish';
import type { RunSummary } from '@/lib/experiments/runs';
import { canEndEarly, endOnDayBefore, experimentLength, experimentState, latestRun } from '@/lib/experiments/rules';
import { useExperiment, useExperimentComparison, useExperiments } from '@/lib/experiments/useExperiments';
import { experimentStatus, verdictSentences, verdictShort } from '@/lib/experiments/view';
import { formatMetric } from '@/lib/health/format';
import { formatDecimal, formatPercent, formatSigned, moodSeries, windowLength, type UsualCounts } from '@/lib/insights';
import { readInsightDays } from '@/lib/insights/useInsights';
import type { IconName } from '@/lib/icons';
import { haptics } from '@/lib/haptics';
import { useLockStore } from '@/lib/lock/store';
import { formatScaleValue } from '@/lib/scales/format';
import { mutate, useQuery } from '@/lib/store/dataVersion';
import { screensCovered, useOverlayStore } from '@/lib/store/overlays';
import { spacing } from '@/lib/theme';
import { MIN_SIDE_DAYS } from '@/lib/turning/compare';
import { ExperimentRow } from '@/components/experiments/ExperimentRow';

/**
 * One experiment: the days before it next to the days in it. Numbers and the course show at once;
 * whether a difference goes beyond the usual ups and downs only once it is over. The first look at
 * one that reached its last day begins with a short celebration (`ExperimentReveal`).
 */
export default function ExperimentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // A notification may name another one while this is open: that one starts from its own beginning.
  return <Detail key={id} id={Number(id)} />;
}

function Detail({ id }: { id: number }) {
  const { t } = useTranslation();
  const today = useToday();
  const experiment = useExperiment(id);
  const result = useExperimentComparison(id, today);
  const experiments = useExperiments();
  const over = !!result && result.comparison.state === 'over';

  // A notification opens this page below the lock screen, and with a delayed lock even before the
  // lock closes (`leftAt` still stands then). A sheet left open on "Heute" or the question about a
  // started entry may lie over it too. Only what somebody can see counts as seen.
  const focused = useIsFocused();
  const open = useLockStore((s) => !s.locked && s.leftAt === null) && focused;
  const covered = useOverlayStore(screensCovered);
  const visible = open && !covered;
  const reduceMotion = useReducedMotion();
  const [phase, setPhase] = useState<RevealPhase>('waiting');
  const due = !!experiment && celebrates(experiment, today);
  const waiting = due && phase === 'waiting';
  const start = () => {
    if (reduceMotion) haptics.confirm();
    setPhase(reduceMotion ? 'over' : 'running');
  };
  // The pause lets a sheet leave, and keeps still when closing it opens another screen.
  useEffect(() => {
    if (!waiting || !visible) return;
    const timer = setTimeout(start, REVEAL_DELAY_MS);
    return () => clearTimeout(timer);
    // `start` depends on `reduceMotion` alone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, visible, reduceMotion]);

  // Seen once it is over and opened: in an effect, and only while still unseen, or every visit
  // would write and read everything again. A celebration has begun by then, so it does not vanish
  // with the mark, and leaving the app in the middle does not bring it back.
  const unseen = over && experiment?.result_seen === false;
  const markable = unseen && (phase !== 'waiting' || (visible && !due));
  useEffect(() => {
    if (markable && experiment) mutate(() => markExperimentSeen(getDb(), experiment.id));
  }, [markable, experiment]);

  if (!experiment || !result) {
    return (
      <Screen back title={t('experiments.one')} backLabel={t('common.back')}>
        <EmptyState icon="flask-outline" label={t('experiments.gone')} />
      </Screen>
    );
  }

  const comparison = result.comparison;
  // "Noch einmal machen" from any run that is over, but only while no run of the title is planned or
  // running; the form then follows the latest run.
  const latest = latestRun(experiments, experiment.title) ?? experiment;
  const repeatable = over && experimentState(latest, today) === 'over';
  const endDate = endOnDayBefore(experiment, today);
  // "Jetzt beenden" removes the answers after the new end, today's among them; it says so first.
  const dropsAnswers = result.checkIn.lastAnswered !== null && result.checkIn.lastAnswered > endDate;
  const end = () =>
    Alert.alert(t('experiments.endTitle'), t(dropsAnswers ? 'experiments.endTextAnswers' : 'experiments.endText', { title: experiment.title, date: formatLong(endDate) }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('experiments.endConfirm'), style: 'destructive', onPress: () => mutate(() => endExperiment(getDb(), experiment.id, today)) },
    ]);
  const remove = () =>
    Alert.alert(t('experiments.deleteTitle'), t('experiments.deleteText', { title: experiment.title }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('experiments.delete'),
        style: 'destructive',
        onPress: () => {
          mutate(() => deleteExperiment(getDb(), experiment.id));
          router.back();
        },
      },
    ]);

  const page = (
    <>
      <Head experiment={experiment} today={today} />
      <Body experiment={experiment} comparison={comparison} />
      <AfterwardsBlock comparison={comparison} />
      {comparison.state !== 'planned' && (experiment.check_in || result.checkIn.answered > 0) ? <CheckInBlock counts={result.checkIn} over={comparison.state === 'over'} /> : null}
      {result.runs.length > 0 ? <RunsBlock runs={result.runs} today={today} /> : null}
      <Card>
        <ListRow
          icon="create-outline"
          label={t('experiments.edit')}
          onPress={() => router.push({ pathname: '/experiments/new', params: { id: String(experiment.id) } })}
        />
        {canEndEarly(experiment, today) ? <ListRow icon="stop-circle-outline" label={t('experiments.end')} onPress={end} /> : null}
        {repeatable ? (
          <ListRow
            icon="repeat-outline"
            label={t('experiments.repeat')}
            onPress={() => router.push({ pathname: '/experiments/new', params: { repeat: String(latest.id) } })}
          />
        ) : null}
        <ListRow icon="trash-outline" label={t('experiments.delete')} destructive onPress={remove} />
      </Card>
    </>
  );
  // Waiting and running hold the comparison back; without a celebration it is there right away.
  const celebrating = phase !== 'waiting';
  const hidden = phase === 'running' || waiting;
  return (
    <View style={styles.fill}>
      <Screen back eyebrow={t('experiments.one')} title={experiment.title} backLabel={t('common.back')}>
        {due || celebrating ? <ExperimentReveal days={comparison.total} kept={result.checkIn.kept} phase={phase} onEnd={() => setPhase('over')} /> : null}
        {hidden ? null : (
          <Animated.View entering={celebrating && !reduceMotion ? FadeIn.duration(400) : undefined} style={styles.page}>
            {page}
          </Animated.View>
        )}
      </Screen>
      {/* A tap that gets here proves nothing lies over the page, so it also starts what still waits. */}
      {phase === 'running' || (waiting && open) ? (
        <Pressable testID="skip-reveal" style={StyleSheet.absoluteFill} onPress={waiting ? start : () => setPhase('over')} accessible={false} importantForAccessibility="no" />
      ) : null}
    </View>
  );
}

function Head({ experiment, today }: { experiment: Experiment; today: DateString }) {
  const { t } = useTranslation();
  const status = experiment.ended_early ? t('experiments.done.early', { count: experimentLength(experiment) }) : experimentStatus(t, experiment, today);
  return (
    <Card>
      <AppText variant="label">{formatRange(experiment.start_date as DateString, experiment.end_date as DateString)}</AppText>
      <AppText muted>{status}</AppText>
      {experiment.note ? <AppText>{experiment.note}</AppText> : null}
    </Card>
  );
}

/** The comparison itself, or one honest line why there is none yet. */
function Body({ experiment, comparison }: { experiment: Experiment; comparison: ExperimentComparison }) {
  const { t } = useTranslation();
  const catalog = useCatalog();
  const { before, during, mood } = comparison;
  const series = useQuery(
    () => (before && during && comparison.enough ? moodSeries(readInsightDays(), { from: before.from, to: during.to }) : []),
    [comparison],
  );

  if (comparison.state === 'planned') {
    return (
      <Card tone="muted">
        <AppText muted>{t('experiments.planned', { date: formatLong(experiment.start_date as DateString) })}</AppText>
      </Card>
    );
  }
  if (comparison.tooShort) {
    return (
      <Card tone="muted">
        <AppText muted>{t('experiments.tooShort', { count: comparison.total, min: MIN_SIDE_DAYS })}</AppText>
      </Card>
    );
  }
  if (!comparison.enough || !before || !during || !mood) {
    return (
      <Card tone="muted">
        <AppText muted>
          {before
            ? t(comparison.state === 'over' ? 'experiments.fewOver' : 'experiments.few', {
                before: comparison.beforeDays,
                during: comparison.duringDays,
                min: MIN_SIDE_DAYS,
              })
            : t('experiments.noBefore')}
        </AppText>
      </Card>
    );
  }

  const over = comparison.state === 'over';
  const moodLabel = (level: Parameters<typeof levelMood>[1]) => levelMood(catalog, level).label;
  const titles = (list: readonly { title: string }[]) => list.map((other) => other.title).join(', ');

  return (
    <>
      <View style={styles.tiles}>
        <StatTile label={t('experiments.before')} value={formatDecimal(mood.before, 2)} hint={t('experiments.daysWithEntries', { count: comparison.beforeDays })} />
        <StatTile
          label={t('experiments.during')}
          value={formatDecimal(mood.during, 2)}
          hint={`${formatSigned(mood.during - mood.before, 2)} · ${t('experiments.daysWithEntries', { count: comparison.duringDays })}`}
        />
      </View>
      <Card tone="muted">
        <AppText>
          {over
            ? t('experiments.sentence', { count: windowLength(before), during: formatDecimal(mood.during), before: formatDecimal(mood.before) })
            : t('experiments.sentenceRunning', {
                elapsed: comparison.elapsed,
                total: comparison.total,
                during: formatDecimal(mood.during),
                before: formatDecimal(mood.before),
              })}
        </AppText>
        {over ? verdictSentences(t, mood.verdict).map((line) => <AppText key={line}>{line}</AppText>) : <AppText>{t('experiments.interim')}</AppText>}
        <AppText variant="caption" muted>
          {t('experiments.windows', {
            beforeFrom: formatShortWithYear(before.from),
            beforeTo: formatShortWithYear(before.to),
            duringFrom: formatShortWithYear(during.from),
            duringTo: formatShortWithYear(during.to),
          })}
        </AppText>
        {comparison.overlapDuring.length > 0 ? (
          <AppText variant="caption" muted>
            {t('experiments.overlapDuring', { titles: titles(comparison.overlapDuring) })}
          </AppText>
        ) : null}
        {comparison.overlapBefore.length > 0 ? (
          <AppText variant="caption" muted>
            {t('experiments.overlapBefore', { titles: titles(comparison.overlapBefore) })}
          </AppText>
        ) : null}
        {comparison.seasons ? (
          <AppText variant="caption" muted>
            {t('experiments.seasons')}
          </AppText>
        ) : null}
        {comparison.regression ? (
          <AppText variant="caption" muted>
            {t('experiments.regression')}
          </AppText>
        ) : null}
        {comparison.judged > 1 ? (
          <AppText variant="caption" muted>
            {t('experiments.noise.many')}
          </AppText>
        ) : null}
        <AppText variant="caption" muted>
          {t('experiments.noCause')}
        </AppText>
      </Card>

      <InsightCard title={t('experiments.trend')}>
        <MoodLineChart
          points={series}
          window={{ from: before.from, to: during.to }}
          mean={null}
          iconFor={(level) => levelMood(catalog, level).icon}
          marks={[during.from]}
          title={t('experiments.trend')}
        />
      </InsightCard>

      <InsightCard title={t('experiments.levels')}>
        <LevelBar label={t('experiments.before')} levels={comparison.distribution.before} moodLabel={moodLabel} labelAbove />
        <LevelBar label={t('experiments.during')} levels={comparison.distribution.during} moodLabel={moodLabel} labelAbove />
        <UsualRows usual={comparison.usual} shift={(before, during) => t('experiments.shift', { before, during })} />
      </InsightCard>

      {comparison.scales.length > 0 ? (
        <InsightCard title={t('experiments.scales')}>
          {comparison.scales.map((row) => {
            const scale = catalog.scaleById.get(row.scaleId);
            if (!scale) return null;
            const shift = t('experiments.shift', { before: formatScaleValue(scale, row.before), during: formatScaleValue(scale, row.during) });
            return <ValueRow key={row.scaleId} label={scale.name} detail={shift} note={verdictShort(t, row.verdict)} />;
          })}
        </InsightCard>
      ) : null}

      {comparison.health.length > 0 ? (
        <InsightCard title={t('experiments.health')}>
          {comparison.health.map((row) => {
            const shift = t('experiments.shift', { before: formatMetric(row.metric, row.before), during: formatMetric(row.metric, row.after) });
            return <ValueRow key={row.metric} label={t(`insights.healthStats.metric.${row.metric}`)} detail={shift} note={verdictShort(t, row.verdict)} />;
          })}
        </InsightCard>
      ) : null}

      <InsightCard title={t('experiments.activities')} empty={comparison.activities.length === 0 ? t('experiments.activitiesSame') : null}>
        {comparison.activities.map((row) => (
          <ActivityLine
            key={row.activityId}
            activityId={row.activityId}
            icon={(catalog.activityById.get(row.activityId)?.icon ?? 'tag-outline') as IconName}
            title={activityLabel(catalog, row.activityId)}
            detail={t('experiments.activityShift', { before: formatPercent(row.beforeShare), during: formatPercent(row.afterShare) })}
          />
        ))}
        {comparison.activities.length > 0 ? (
          <AppText variant="caption" muted>
            {t('experiments.activitiesNoVerdict')}
          </AppText>
        ) : null}
      </InsightCard>
    </>
  );
}

/**
 * "Danach": as many days after the end as it ran, once they are over. Purely describing and kept
 * apart from the result above, which stays as it was at the end; one plain sentence says which of
 * the two the mood afterwards lay nearer to, never why.
 */
function AfterwardsBlock({ comparison }: { comparison: ExperimentComparison }) {
  const { t } = useTranslation();
  const after = comparison.afterwards;
  if (after.kind === 'none') return null;
  if (after.kind === 'waiting' || after.kind === 'few') {
    return (
      <InsightCard title={t('experiments.afterwards.title')}>
        <AppText muted>
          {after.kind === 'waiting'
            ? t('experiments.afterwards.waiting', { count: comparison.total, date: formatLong(after.on) })
            : t('experiments.afterwards.few', { days: after.days, min: MIN_SIDE_DAYS })}
        </AppText>
      </InsightCard>
    );
  }
  return <AfterwardsReadyBlock comparison={comparison} after={after} />;
}

function AfterwardsReadyBlock({ comparison, after }: { comparison: ExperimentComparison; after: AfterwardsReady }) {
  const { t } = useTranslation();
  const catalog = useCatalog();
  const mood = comparison.mood!;
  const moodLabel = (level: Parameters<typeof levelMood>[1]) => levelMood(catalog, level).label;
  const three = (before: string, during: string, later: string) => t('experiments.afterwards.three', { before, during, after: later });
  const side = (counts: UsualCounts, key: 'above' | 'below') =>
    t('insights.usual.share', { days: t('insights.days', { count: counts[key] }), percent: formatPercent(counts.days ? counts[key] / counts.days : 0) });
  const usual = comparison.usual;
  const values = { before: formatDecimal(mood.before), during: formatDecimal(mood.during), after: formatDecimal(after.mood) };

  return (
    <InsightCard title={t('experiments.afterwards.title')}>
      <AppText>{t('experiments.afterwards.sentence', { count: comparison.total, after: values.after })}</AppText>
      <AppText>{t(`experiments.afterwards.closer.${after.closer}`, values)}</AppText>
      <AppText variant="caption" muted>
        {t('experiments.afterwards.window', { from: formatShortWithYear(after.window.from), to: formatShortWithYear(after.window.to) })}
      </AppText>
      <LevelBar label={t('experiments.afterwards.title')} levels={after.distribution} moodLabel={moodLabel} labelAbove />
      <AppText variant="caption" muted>
        {t('experiments.afterwards.legend')}
      </AppText>
      {usual && after.usual
        ? (['above', 'below'] as const).map((key) => (
            <ValueRow key={key} label={t(`insights.usual.${key}`)} detail={three(side(usual.before, key), side(usual.after, key), side(after.usual!, key))} />
          ))
        : null}
      {after.scales.map((row) => {
        const scale = catalog.scaleById.get(row.scaleId);
        const compared = comparison.scales.find((one) => one.scaleId === row.scaleId);
        if (!scale || !compared) return null;
        return (
          <ValueRow
            key={`scale-${row.scaleId}`}
            label={scale.name}
            detail={three(formatScaleValue(scale, compared.before), formatScaleValue(scale, compared.during), formatScaleValue(scale, row.value))}
          />
        );
      })}
      {after.health.map((row) => {
        const compared = comparison.health.find((one) => one.metric === row.metric);
        if (!compared) return null;
        return (
          <ValueRow
            key={`health-${row.metric}`}
            label={t(`insights.healthStats.metric.${row.metric}`)}
            detail={three(formatMetric(row.metric, compared.before), formatMetric(row.metric, compared.after), formatMetric(row.metric, row.value))}
          />
        );
      })}
      {after.activities.map((row) => {
        const compared = comparison.activities.find((one) => one.activityId === row.activityId);
        if (!compared) return null;
        return (
          <ActivityLine
            key={`activity-${row.activityId}`}
            activityId={row.activityId}
            icon={(catalog.activityById.get(row.activityId)?.icon ?? 'tag-outline') as IconName}
            title={activityLabel(catalog, row.activityId)}
            detail={t('experiments.afterwards.activityShift', {
              before: formatPercent(compared.beforeShare),
              during: formatPercent(compared.afterShare),
              after: formatPercent(row.share),
            })}
          />
        );
      })}
      {after.overlap.length > 0 ? (
        <AppText variant="caption" muted>
          {t('experiments.afterwards.overlap', { titles: after.overlap.map((other) => other.title).join(', ') })}
        </AppText>
      ) : null}
      <AppText variant="caption" muted>
        {t('experiments.afterwards.fixed')}
      </AppText>
    </InsightCard>
  );
}

/**
 * Other runs with the same title, each on its own with its span, the mood before and in it, the
 * days above and below the usual range and its verdict. Never added up across runs.
 */
function RunsBlock({ runs, today }: { runs: RunSummary<Experiment>[]; today: DateString }) {
  const { t } = useTranslation();
  return (
    <InsightCard title={t('experiments.runs.title')}>
      {runs.map((run) => (
        <View key={run.experiment.id} style={styles.run}>
          <ExperimentRow experiment={run.experiment} today={today} last />
          {run.state === 'over' ? <RunNumbers run={run} /> : null}
        </View>
      ))}
      <AppText variant="caption" muted>
        {t('experiments.runs.hint')}
      </AppText>
    </InsightCard>
  );
}

function RunNumbers({ run }: { run: RunSummary }) {
  const { t } = useTranslation();
  if (run.before === null || run.during === null) {
    return (
      <AppText variant="caption" muted>
        {t('experiments.runs.none')}
      </AppText>
    );
  }
  const verdict = verdictShort(t, run.verdict);
  return (
    <>
      <AppText variant="caption">
        {t('experiments.runs.mood', { before: formatDecimal(run.before), during: formatDecimal(run.during) })}
        {verdict ? ` · ${verdict}` : ''}
      </AppText>
      {run.usual ? (
        <AppText variant="caption" muted>
          {t('experiments.runs.usual', {
            beforeAbove: run.usual.before.above,
            beforeBelow: run.usual.before.below,
            duringAbove: run.usual.after.above,
            duringBelow: run.usual.after.below,
          })}
        </AppText>
      ) : null}
    </>
  );
}

/** How often it was kept, by the answers in the entry editor. No comparison of the days with yes against those with no. */
function CheckInBlock({ counts, over }: { counts: CheckInCounts; over: boolean }) {
  const { t } = useTranslation();
  return (
    <InsightCard title={t('experiments.checkIn.title')}>
      <AppText>
        {counts.answered > 0
          ? t('experiments.checkIn.count', { count: counts.answered, kept: counts.kept })
          : t(over ? 'experiments.checkIn.noneOver' : 'experiments.checkIn.none')}
      </AppText>
      {counts.endedByNo ? (
        <AppText muted>{t('experiments.checkIn.endedByNo', { date: formatLong(counts.endedByNo) })}</AppText>
      ) : null}
    </InsightCard>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { gap: spacing.md },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  run: { gap: 2, paddingBottom: spacing.sm },
});
