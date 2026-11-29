import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ActivityLine, InfoLine, InsightLine } from '@/components/insights/ActivityLine';
import { METRIC_ICONS } from '@/components/insights/health/metrics';
import { InsightCard } from '@/components/insights/InsightCard';
import { LinkFindingRow } from '@/components/insights/LinksCard';
import type { ActivityNames } from '@/components/insights/names';
import { StatTile } from '@/components/insights/StatTile';
import { WordPills } from '@/components/insights/WordPills';
import { openPhoto } from '@/components/photo/openPhoto';
import { Photo } from '@/components/photo/Photo';
import { AppText, Card } from '@/components/ui';
import type { MoodLevel } from '@/db/schema';
import { levelMood, type Catalog } from '@/lib/catalog/catalog';
import { formatMonthLong, formatShortWithYear, type DateString } from '@/lib/dates';
import { upper } from '@/lib/i18n/language';
import type { IconName } from '@/lib/icons';
import { levelsSpoken, linkFactorKey } from '@/lib/insights';
import type { LinkFinding } from '@/lib/insights/links';
import {
  activityLines,
  chapterDetail,
  closingDetail,
  closingTitle,
  comparisonHeading,
  comparisonLines,
  experimentDetail,
  healthLines,
  phaseLines,
  summaryStats,
  summaryTitle,
  wordDetail,
  type BlockSection,
  type MonthSummary,
  type PhaseKind,
  type Summary,
  type SummaryPeriod,
  type YearChapter,
  type YearSummary,
} from '@/lib/summary';
import { radius, spacing, useTheme } from '@/lib/theme';

import { PixelsSection } from './PixelsSection';
import { ShareButton } from './share';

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
  return (
    <View style={styles.titleBlock}>
      <SummaryHeading period={summary.period} today={today}>
        <ShareButton section="title" />
      </SummaryHeading>
      <View style={styles.tiles}>
        {summaryStats(t, summary.stats).map((stat) => (
          <StatTile key={stat.label} label={stat.label} value={stat.value} />
        ))}
      </View>
    </View>
  );
}

/** One square per day of the month in its mood colour, empty days in the muted surface. */
function BandSection({ summary, context }: { summary: MonthSummary; context: SectionContext }) {
  const { t } = useTranslation();
  const { colors, mood: moodColors } = useTheme();
  const spoken = levelsSpoken(
    t,
    summary.band.map((day) => day.level),
    (level) => moodLabel(context.catalog, level),
  );
  return (
    <InsightCard title={t('summary.band.title')} action={<ShareButton section="band" />}>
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
  return (
    <InsightCard title={comparisonHeading(t, comparison)} action={<ShareButton section="comparison" />}>
      {comparisonLines(t, comparison).map((line) => (
        <View key={line.title} style={styles.line}>
          <AppText variant="label">{line.title}</AppText>
          <AppText variant="caption" muted>
            {line.detail}
          </AppText>
        </View>
      ))}
    </InsightCard>
  );
}

function ActivitiesSection({ summary, context }: { summary: MonthSummary; context: SectionContext }) {
  const { t } = useTranslation();
  return (
    <InsightCard title={t('summary.activities.title')} action={<ShareButton section="activities" />}>
      {activityLines(t, summary).map((line) => (
        <ActivityLine
          key={line.detail}
          activityId={line.activityId}
          icon={context.names.icon(line.activityId)}
          title={context.names.label(line.activityId)}
          detail={line.detail}
        />
      ))}
    </InsightCard>
  );
}

function WordSection({ summary }: { summary: MonthSummary }) {
  const { t } = useTranslation();
  const word = summary.word!;
  return (
    <InsightCard title={t('summary.word.title')} action={<ShareButton section="word" />}>
      <WordPills words={[word]} />
      <AppText variant="caption" muted>
        {wordDetail(t, word)}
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
    <InsightCard title={t('summary.photos.title')} action={<ShareButton section="photos" />}>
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
    <InsightCard title={t('summary.milestones.title')} action={<ShareButton section="milestones" />}>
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
          detail={experimentDetail(t, experiment)}
          onPress={() => router.push({ pathname: '/experiments/[id]', params: { id: String(experiment.id) } })}
        />
      ))}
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
          {chapterDetail(t, chapter, moodLabel(catalog, chapter.level))}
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

const PHASE_ICONS: Record<PhaseKind, IconName> = {
  phase: 'weather-sunny',
  month: 'calendar-month-outline',
  above: 'arrow-up-circle-outline',
  below: 'arrow-down-circle-outline',
};

function PhasesSection({ summary }: { summary: YearSummary }) {
  const { t } = useTranslation();
  return (
    <InsightCard title={t('summary.phases.title')} action={<ShareButton section="phases" />}>
      {phaseLines(t, summary).map((line) => (
        <InfoLine key={line.kind} icon={PHASE_ICONS[line.kind]} title={line.title} detail={line.detail} />
      ))}
    </InsightCard>
  );
}

function WordsSection({ summary }: { summary: YearSummary }) {
  const { t } = useTranslation();
  return (
    <InsightCard title={t('summary.words.title')} action={<ShareButton section="words" />}>
      <WordPills words={summary.words} />
    </InsightCard>
  );
}

function HealthSection({ summary }: { summary: YearSummary }) {
  const { t } = useTranslation();
  return (
    <InsightCard title={t('summary.health.title')} action={<ShareButton section="health" />}>
      {healthLines(t, summary).map((line) => (
        <InfoLine key={line.metric} icon={METRIC_ICONS[line.metric]} title={line.title} detail={line.detail} />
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
  return (
    <Card tone="accent">
      <View style={styles.headingRow}>
        <View style={styles.flex}>
          <AppText variant="headline" accessibilityRole="header">
            {closingTitle(t, summary.period, today)}
          </AppText>
          <AppText variant="caption" muted>
            {closingDetail(t, summary.stats)}
          </AppText>
        </View>
        <ShareButton />
      </View>
    </Card>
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
      return summary.kind === 'year' ? <PixelsSection summary={summary} catalog={context.catalog} today={context.today} openDay={context.openDay} /> : null;
    case 'phases':
      return summary.kind === 'year' ? <PhasesSection summary={summary} /> : null;
    case 'words':
      return summary.kind === 'year' ? <WordsSection summary={summary} /> : null;
    case 'health':
      return summary.kind === 'year' ? <HealthSection summary={summary} /> : null;
  }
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
  line: { gap: 2 },
});
