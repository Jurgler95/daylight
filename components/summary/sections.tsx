import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { ActivityLine, InsightLine } from '@/components/insights/ActivityLine';
import { METRIC_ICONS } from '@/components/insights/health/metrics';
import { InsightCard } from '@/components/insights/InsightCard';
import { LinkFindingRow } from '@/components/insights/LinksCard';
import type { ActivityNames } from '@/components/insights/names';
import { PixelsFullscreen } from '@/components/insights/PixelsFullscreen';
import { StatTile } from '@/components/insights/StatTile';
import { WordPills } from '@/components/insights/WordPills';
import { openPhoto } from '@/components/photo/openPhoto';
import { Photo } from '@/components/photo/Photo';
import { AppText, Card } from '@/components/ui';
import { MOOD_LEVELS, type MoodLevel } from '@/db/schema';
import { activityLabel, levelMood, type Catalog } from '@/lib/catalog/catalog';
import { formatMonthInText, formatMonthLong, formatRange, formatShortWithYear, type DateString } from '@/lib/dates';
import { verdictShort } from '@/lib/experiments/view';
import { formatMetric } from '@/lib/health/format';
import { upper } from '@/lib/i18n/language';
import { formatDecimal, formatPercent, linkFactorKey } from '@/lib/insights';
import type { LinkFinding } from '@/lib/insights/links';
import type { IconName } from '@/lib/icons';
import { isSoFar, type BlockSection, type MonthSummary, type Summary, type SummaryPeriod, type YearChapter, type YearSummary } from '@/lib/summary';
import { radius, spacing, useTheme } from '@/lib/theme';

import { ShareSlot } from './share';

/** What every section needs besides the summary: names from the catalog and how to open a day. */
export interface SectionContext {
  catalog: Catalog;
  names: ActivityNames;
  today: DateString;
  openDay: (date: DateString) => void;
}

function moodLabel(catalog: Catalog, level: MoodLevel): string {
  return levelMood(catalog, level).label;
}

/** "Dein November", "Dein 2026", "Dein 2026 bisher". */
export function summaryTitle(t: (key: string, options?: Record<string, unknown>) => string, period: SummaryPeriod, today: DateString): string {
  if (period.kind === 'month') return t('summary.monthTitle', { month: formatMonthInText(period.from) });
  return t(isSoFar(period, today) ? 'summary.yearTitleSoFar' : 'summary.yearTitle', { year: period.year });
}

/** Eyebrow and title, also while the model is still being worked out, so nothing jumps when it arrives. */
export function SummaryHeading({ period, today, children }: { period: SummaryPeriod; today: DateString; children?: ReactNode }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.heading}>
      <View style={styles.headingRow}>
        <View style={styles.flex}>
          <AppText variant="caption" color={colors.accent} style={styles.eyebrow}>
            {upper(t('summary.eyebrow'))}
          </AppText>
          <AppText variant="title" accessibilityRole="header">
            {summaryTitle(t, period, today)}
          </AppText>
        </View>
        {children}
      </View>
    </View>
  );
}

function TitleSection({ summary, today }: { summary: Summary; today: DateString }) {
  const { t } = useTranslation();
  const { stats } = summary;
  return (
    <View style={styles.titleBlock}>
      <SummaryHeading period={summary.period} today={today}>
        <ShareSlot target={{ kind: 'section', section: 'title' }} />
      </SummaryHeading>
      <View style={styles.tiles}>
        <StatTile label={t('insights.coverage.days')} value={String(stats.days)} />
        <StatTile label={t('insights.coverage.entries')} value={String(stats.entries)} />
        {stats.photos > 0 ? <StatTile label={t('photo.title')} value={String(stats.photos)} /> : null}
      </View>
    </View>
  );
}

/** One square per day of the month in its mood colour, empty days in the muted surface. */
function BandSection({ summary, context }: { summary: MonthSummary; context: SectionContext }) {
  const { t } = useTranslation();
  const { colors, mood: moodColors } = useTheme();
  const spoken = [...MOOD_LEVELS]
    .reverse()
    .flatMap((level) => {
      const n = summary.band.filter((day) => day.level === level).length;
      return n ? [`${t('insights.days', { count: n })} ${moodLabel(context.catalog, level)}`] : [];
    })
    .join(', ');
  return (
    <InsightCard title={t('summary.band.title')} action={<ShareSlot target={{ kind: 'section', section: 'band' }} />}>
      <View style={styles.band} accessible accessibilityRole="image" accessibilityLabel={spoken}>
        {summary.band.map((day) => (
          <View
            key={day.date}
            testID={`band-${day.date}`}
            style={[styles.bandCell, { backgroundColor: day.level ? moodColors[day.level].strong : colors.surfaceMuted }]}
          />
        ))}
      </View>
    </InsightCard>
  );
}

function ComparisonSection({ summary }: { summary: MonthSummary }) {
  const { t } = useTranslation();
  const comparison = summary.comparison!;
  const month = formatMonthInText(comparison.previousMonth);
  return (
    <InsightCard title={t('summary.comparison.title')} action={<ShareSlot target={{ kind: 'section', section: 'comparison' }} />}>
      <AppText variant="label">{t(`summary.comparison.${comparison.comparison}`, { month })}</AppText>
      <AppText variant="caption" muted>
        {t('summary.comparison.detail', { mean: formatDecimal(comparison.mean), month, previous: formatDecimal(comparison.previousMean) })}
      </AppText>
    </InsightCard>
  );
}

function ActivitiesSection({ summary, context }: { summary: MonthSummary; context: SectionContext }) {
  const { t } = useTranslation();
  const { topActivity, goodDayActivity } = summary;
  return (
    <InsightCard title={t('summary.activities.title')} action={<ShareSlot target={{ kind: 'section', section: 'activities' }} />}>
      {topActivity ? (
        <ActivityLine
          activityId={topActivity.activityId}
          icon={context.names.icon(topActivity.activityId)}
          title={context.names.label(topActivity.activityId)}
          detail={t('summary.activities.top', { count: topActivity.days })}
        />
      ) : null}
      {goodDayActivity ? (
        <ActivityLine
          activityId={goodDayActivity.activityId}
          icon={context.names.icon(goodDayActivity.activityId)}
          title={context.names.label(goodDayActivity.activityId)}
          detail={t('summary.activities.good', { good: formatPercent(goodDayActivity.goodShare), other: formatPercent(goodDayActivity.otherShare) })}
        />
      ) : null}
    </InsightCard>
  );
}

function WordSection({ summary }: { summary: MonthSummary }) {
  const { t } = useTranslation();
  const word = summary.word!;
  return (
    <InsightCard title={t('summary.word.title')} action={<ShareSlot target={{ kind: 'section', section: 'word' }} />}>
      <WordPills words={[word]} />
      <AppText variant="caption" muted>
        {t('summary.word.detail', { count: word.days })}
      </AppText>
    </InsightCard>
  );
}

/** Up to twelve photos as small squares; each opens full screen and swipes through the others. */
function PhotosSection({ summary }: { summary: MonthSummary }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const files = summary.photos.map((photo) => photo.file);
  return (
    <InsightCard title={t('summary.photos.title')} action={<ShareSlot target={{ kind: 'section', section: 'photos' }} />}>
      <View style={styles.grid}>
        {summary.photos.map((photo) => (
          <Pressable
            key={photo.file}
            onPress={() => openPhoto(photo.file, files)}
            accessibilityRole="imagebutton"
            accessibilityLabel={t('photo.open')}
            style={styles.gridCell}
          >
            <Photo name={photo.file} style={[styles.gridPhoto, { backgroundColor: colors.surfaceMuted }]} />
          </Pressable>
        ))}
      </View>
    </InsightCard>
  );
}

function MilestonesSection({ summary }: { summary: Summary }) {
  const { t } = useTranslation();
  return (
    <InsightCard title={t('summary.milestones.title')} action={<ShareSlot target={{ kind: 'section', section: 'milestones' }} />}>
      {summary.turningPoints.map((point) => (
        <InsightLine
          key={`turning-${point.id}`}
          icon="flag-variant-outline"
          title={point.title}
          detail={formatShortWithYear(point.date)}
          onPress={() => router.push({ pathname: '/turning/[id]', params: { id: String(point.id) } })}
        />
      ))}
      {summary.experiments.map((experiment) => (
        <InsightLine
          key={`experiment-${experiment.id}`}
          icon="flask-outline"
          title={experiment.title}
          detail={[formatRange(experiment.start, experiment.end), verdictShort(t, experiment.verdict)].filter(Boolean).join(', ')}
          onPress={() => router.push({ pathname: '/experiments/[id]', params: { id: String(experiment.id) } })}
        />
      ))}
    </InsightCard>
  );
}

const PIXEL_ROWS = 12;

/** The year in pixels, small; tapping opens the large view with its own PNG export. */
function PixelsSection({ summary, context }: { summary: YearSummary; context: SectionContext }) {
  const { t } = useTranslation();
  const { colors, mood: moodColors } = useTheme();
  const [width, setWidth] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const close = useCallback(() => setExpanded(false), []);
  const cell = Math.max(3, Math.floor(width / 31));
  const label = (level: MoodLevel) => moodLabel(context.catalog, level);
  const spoken = summary.pixels
    .map((month) => {
      const counts = [...MOOD_LEVELS].reverse().flatMap((level) => {
        const n = month.levels.filter((l) => l === level).length;
        return n ? [`${t('insights.days', { count: n })} ${label(level)}`] : [];
      });
      return counts.length
        ? t('insights.pixels.a11yMonth', { month: formatMonthLong(month.month), summary: counts.join(', ') })
        : t('insights.pixels.a11yEmpty', { month: formatMonthLong(month.month) });
    })
    .join('. ');
  return (
    <InsightCard title={t('insights.pixels.title')} action={<ShareSlot target={{ kind: 'section', section: 'pixels' }} />}>
      <Pressable
        onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
        onPress={() => setExpanded(true)}
        accessibilityRole="button"
        accessibilityLabel={`${t('insights.pixels.expand')}. ${spoken}`}
        style={{ height: width > 0 ? cell * PIXEL_ROWS : 0 }}
      >
        {width > 0 ? (
          <Svg width={width} height={cell * PIXEL_ROWS}>
            {summary.pixels.flatMap((month, row) =>
              month.levels.map((level, col) => (
                <Rect
                  key={`${row}-${col}`}
                  x={col * cell}
                  y={row * cell}
                  width={cell - 1}
                  height={cell - 1}
                  rx={Math.min(2, cell / 4)}
                  fill={level ? moodColors[level].strong : colors.surfaceMuted}
                />
              )),
            )}
          </Svg>
        ) : null}
      </Pressable>
      {expanded ? (
        <PixelsFullscreen
          visible
          onClose={close}
          year={summary.period.year}
          years={[summary.period.year]}
          onYear={() => undefined}
          months={summary.pixels}
          today={context.today}
          title={t('insights.pixels.title')}
          moodLabel={label}
          summary={spoken}
          onOpen={context.openDay}
        />
      ) : null}
    </InsightCard>
  );
}

/** A month of the year: its mean colour, how many days and the mood on average; its days follow as rows. */
export function ChapterRow({ chapter, catalog }: { chapter: YearChapter; catalog: Catalog }) {
  const { t } = useTranslation();
  const { mood: moodColors } = useTheme();
  return (
    <View style={styles.chapter} accessible accessibilityRole="header">
      <View style={[styles.chapterMark, { backgroundColor: moodColors[chapter.level].strong }]} />
      <View style={styles.flex}>
        <AppText variant="headline">{formatMonthLong(chapter.month)}</AppText>
        <AppText variant="caption" muted>
          {t('summary.chapter', { days: t('insights.days', { count: chapter.days }), mood: moodLabel(catalog, chapter.level) })}
        </AppText>
      </View>
    </View>
  );
}

/** The heading above the days of a month. */
export function TimelineHeading() {
  const { t } = useTranslation();
  return (
    <View style={styles.timelineHead}>
      <AppText variant="headline" accessibilityRole="header">
        {t('summary.timeline.title')}
      </AppText>
      <AppText variant="caption" muted>
        {t('summary.timeline.hint')}
      </AppText>
    </View>
  );
}

function PhasesSection({ summary }: { summary: YearSummary }) {
  const { t } = useTranslation();
  const { bestPhase, bestMonth } = summary;
  return (
    <InsightCard title={t('summary.phases.title')} action={<ShareSlot target={{ kind: 'section', section: 'phases' }} />}>
      {bestPhase ? (
        <Fact
          icon="weather-sunny"
          title={t(bestPhase.streakWord ? 'summary.phases.streak' : 'summary.phases.phase')}
          detail={t('summary.phases.phaseDetail', { days: t('insights.days', { count: bestPhase.days }), range: formatRange(bestPhase.start, bestPhase.end) })}
        />
      ) : null}
      {bestMonth ? (
        <Fact
          icon="calendar-month-outline"
          title={t('summary.phases.bestMonth')}
          detail={t('summary.phases.bestMonthDetail', { month: formatMonthLong(bestMonth.month), mean: formatDecimal(bestMonth.mean) })}
        />
      ) : null}
    </InsightCard>
  );
}

function WordsSection({ summary }: { summary: YearSummary }) {
  const { t } = useTranslation();
  return (
    <InsightCard title={t('summary.words.title')} action={<ShareSlot target={{ kind: 'section', section: 'words' }} />}>
      <WordPills words={summary.words} />
    </InsightCard>
  );
}

function HealthSection({ summary }: { summary: YearSummary }) {
  const { t } = useTranslation();
  return (
    <InsightCard title={t('summary.health.title')} action={<ShareSlot target={{ kind: 'section', section: 'health' }} />}>
      {(summary.health ?? []).map((health) => (
        <Fact
          key={health.metric}
          icon={METRIC_ICONS[health.metric]}
          title={t(`insights.healthStats.metric.${health.metric}`)}
          detail={[
            t('summary.health.mean', { value: formatMetric(health.metric, health.mean) }),
            health.most && health.least ? t('summary.health.range', { most: formatMonthInText(health.most.month), least: formatMonthInText(health.least.month) }) : null,
          ]
            .filter(Boolean)
            .join('. ')}
        />
      ))}
    </InsightCard>
  );
}

/** "Was gute Tage ausmacht": the strongest findings of `useLinks`, in the wording of "Einblicke", never a cause. */
export function LinksSection({ links, context }: { links: LinkFinding[]; context: SectionContext }) {
  const { t } = useTranslation();
  const scaleName = (id: number) => context.catalog.scaleById.get(id)?.name ?? '';
  return (
    <InsightCard title={t('summary.links.title')}>
      <AppText variant="caption" muted>
        {t('summary.links.hint')}
      </AppText>
      {links.map((finding) => (
        <LinkFindingRow key={`${linkFactorKey(finding.factor)}-${finding.lag}`} finding={finding} names={context.names} scaleName={scaleName} />
      ))}
    </InsightCard>
  );
}

/** The end of every summary, with the place for sharing it as a whole. */
export function ClosingCard({ summary, today }: { summary: Summary; today: DateString }) {
  const { t } = useTranslation();
  const { period } = summary;
  const title =
    period.kind === 'month'
      ? t('summary.closing.monthTitle', { month: formatMonthInText(period.from) })
      : t(isSoFar(period, today) ? 'summary.closing.yearTitleSoFar' : 'summary.closing.yearTitle', { year: period.year });
  return (
    <Card tone="accent">
      <View style={styles.headingRow}>
        <View style={styles.flex}>
          <AppText variant="headline" accessibilityRole="header">
            {title}
          </AppText>
          <AppText variant="caption" muted>
            {t('summary.closing.days', { count: summary.stats.days })}
          </AppText>
        </View>
        <ShareSlot target={{ kind: 'closing' }} />
      </View>
    </Card>
  );
}

/** A plain line with an icon, a title and a detail, like a row on "Einblicke" without a page behind it. */
function Fact({ icon, title, detail }: { icon: IconName; title: string; detail: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.fact} accessible accessibilityLabel={`${title}. ${detail}`}>
      <View style={[styles.factIcon, { backgroundColor: colors.surfaceMuted }]}>
        <MaterialCommunityIcons name={icon} size={18} color={colors.text} />
      </View>
      <View style={styles.flex}>
        <AppText variant="label">{title}</AppText>
        <AppText variant="caption" muted>
          {detail}
        </AppText>
      </View>
    </View>
  );
}

/** A section drawn as one row, by name. */
export function SummaryBlock({ section, summary, context }: { section: BlockSection; summary: Summary; context: SectionContext }) {
  switch (section) {
    case 'title':
      return <TitleSection summary={summary} today={context.today} />;
    case 'band':
      return summary.kind === 'month' ? <BandSection summary={summary} context={context} /> : null;
    case 'comparison':
      return summary.kind === 'month' ? <ComparisonSection summary={summary} /> : null;
    case 'activities':
      return summary.kind === 'month' ? <ActivitiesSection summary={summary} context={context} /> : null;
    case 'word':
      return summary.kind === 'month' ? <WordSection summary={summary} /> : null;
    case 'photos':
      return summary.kind === 'month' ? <PhotosSection summary={summary} /> : null;
    case 'milestones':
      return <MilestonesSection summary={summary} />;
    case 'pixels':
      return summary.kind === 'year' ? <PixelsSection summary={summary} context={context} /> : null;
    case 'phases':
      return summary.kind === 'year' ? <PhasesSection summary={summary} /> : null;
    case 'words':
      return summary.kind === 'year' ? <WordsSection summary={summary} /> : null;
    case 'health':
      return summary.kind === 'year' ? <HealthSection summary={summary} /> : null;
    case 'links':
      // The links come as a row of their own once `useLinks` has them (`summaryRows`).
      return null;
  }
}

/** Activity names and icons from the catalog, as the insight cards take them. */
export function activityNames(catalog: Catalog): ActivityNames {
  return {
    label: (id) => activityLabel(catalog, id),
    icon: (id) => (catalog.activityById.get(id)?.icon ?? 'tag-outline') as IconName,
  };
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heading: { gap: spacing.xs },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  eyebrow: { letterSpacing: 1 },
  titleBlock: { gap: spacing.md, marginBottom: spacing.xs },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  band: { flexDirection: 'row', gap: 2, height: 28 },
  bandCell: { flex: 1, borderRadius: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  gridCell: { width: '23.5%', aspectRatio: 1 },
  gridPhoto: { width: '100%', height: '100%', borderRadius: radius.sm },
  chapter: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.md },
  chapterMark: { width: 8, alignSelf: 'stretch', borderRadius: 4 },
  timelineHead: { gap: 2, paddingTop: spacing.sm },
  fact: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  factIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
