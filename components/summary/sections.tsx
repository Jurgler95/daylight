import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ActivityLine, InfoLine, InsightLine } from '@/components/insights/ActivityLine';
import { METRIC_ICONS } from '@/components/insights/health/metrics';
import { InsightCard } from '@/components/insights/InsightCard';
import { LinkFindingRow } from '@/components/insights/LinksCard';
import type { ActivityNames } from '@/components/insights/names';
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
import { roundLevel } from '@/lib/mood/dayMood';
import {
  activityLines,
  chapterDetail,
  closingDetail,
  closingTitle,
  comparisonLines,
  experimentDetail,
  healthLines,
  overviewFigures,
  phaseLines,
  shapedTitle,
  summaryTitle,
  type BlockSection,
  type FigureKey,
  type MonthSummary,
  type PhaseKind,
  type Summary,
  type SummaryPeriod,
  type YearChapter,
  type YearSummary,
} from '@/lib/summary';
import { radius, spacing, useTheme } from '@/lib/theme';

import { OverviewPixels } from './OverviewPixels';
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

/** One square per day of the month in its mood colour, empty days in the muted surface. */
function Band({ summary, context }: { summary: MonthSummary; context: SectionContext }) {
  const { t } = useTranslation();
  const { colors, mood: moodColors } = useTheme();
  const spoken = levelsSpoken(
    t,
    summary.band.map((day) => day.level),
    (level) => moodLabel(context.catalog, level),
  );
  return (
    <View style={styles.band} accessible accessibilityRole="image" accessibilityLabel={spoken}>
      {summary.band.map((day) => (
        <View
          key={day.date}
          testID={`band-${day.date}`}
          style={[styles.bandCell, { backgroundColor: day.level ? moodColors[day.level].strong : colors.surfaceMuted }]}
        />
      ))}
    </View>
  );
}

/** A big figure with its label; the mean in the colour of its mood. */
function Figure({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.figure} accessible accessibilityRole="text" accessibilityLabel={`${label}: ${value}`}>
      <AppText variant="title" color={color}>
        {value}
      </AppText>
      <AppText variant="caption" muted>
        {upper(label)}
      </AppText>
    </View>
  );
}

/**
 * The period at a glance (V1): title, colour band or pixels, the mean with the days above and below
 * the usual range right next to it, days, entries, photos, and the period before.
 */
function OverviewSection({ summary, context }: { summary: Summary; context: SectionContext }) {
  const { t } = useTranslation();
  const { mood: moodColors } = useTheme();
  const figures = overviewFigures(t, summary);
  const level = summary.stats.mean !== null ? roundLevel(summary.stats.mean) : null;
  const color = (key: FigureKey) => (key === 'mean' && level ? moodColors[level].strong : undefined);
  return (
    <View style={styles.titleBlock}>
      <SummaryHeading period={summary.period} today={context.today}>
        <ShareButton section="overview" />
      </SummaryHeading>
      <Card>
        {summary.kind === 'month' ? (
          <Band summary={summary} context={context} />
        ) : (
          <OverviewPixels summary={summary} catalog={context.catalog} today={context.today} openDay={context.openDay} />
        )}
        <View style={styles.figures}>
          {figures.map((figure) => (
            <Figure key={figure.key} label={figure.label} value={figure.value} color={color(figure.key)} />
          ))}
        </View>
        {summary.usual ? (
          <AppText variant="caption" muted>
            {t('summary.overview.usualHint')}
          </AppText>
        ) : null}
        {summary.comparison
          ? comparisonLines(t, summary.comparison, summary.usual).map((line) => (
              <View key={line.title} style={styles.line}>
                <AppText variant="label">{line.title}</AppText>
                <AppText variant="caption" muted>
                  {line.detail}
                </AppText>
              </View>
            ))
          : null}
      </Card>
    </View>
  );
}

/** "Was deinen Monat geprägt hat" (V2): the most common activities, the one of good days and the most common words. */
function ShapedSection({ summary, context }: { summary: Summary; context: SectionContext }) {
  const { t } = useTranslation();
  const lines = activityLines(t, summary);
  return (
    <InsightCard title={shapedTitle(t, summary)} action={<ShareButton section="shaped" />}>
      {lines.length > 0 ? (
        <>
          <AppText variant="label" muted>
            {t('summary.activities.title')}
          </AppText>
          {lines.map((line) => (
            <ActivityLine
              key={line.detail}
              activityId={line.activityId}
              icon={context.names.icon(line.activityId)}
              title={context.names.label(line.activityId)}
              detail={line.detail}
            />
          ))}
        </>
      ) : null}
      {summary.words.length > 0 ? (
        <>
          <AppText variant="label" muted style={lines.length > 0 ? styles.subheading : undefined}>
            {t('summary.shaped.words')}
          </AppText>
          <WordPills words={summary.words} />
        </>
      ) : null}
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
    case 'overview':
      return <OverviewSection summary={summary} context={context} />;
    case 'shaped':
      return <ShapedSection summary={summary} context={context} />;
    case 'photos':
      return summary.kind === 'month' ? <PhotosSection summary={summary} /> : null;
    case 'milestones':
      return <MilestonesSection summary={summary} />;
    case 'phases':
      return summary.kind === 'year' ? <PhasesSection summary={summary} /> : null;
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
  figures: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm, paddingTop: spacing.xs },
  figure: { width: '33.3%', gap: 2 },
  subheading: { paddingTop: spacing.sm },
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
