import { createContext, use, useCallback, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList, StyleSheet, useWindowDimensions, View, type CellRendererProps, type FlatListProps } from 'react-native';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { activityNames } from '@/components/insights/names';
import type { Catalog } from '@/lib/catalog/catalog';
import { formatLong, type DateString } from '@/lib/dates';
import type { LinkFinding } from '@/lib/insights/links';
import { summaryRows, type Summary, type SummaryDay, type SummaryRow } from '@/lib/summary';
import { hideFromSummaries } from '@/lib/summary/stored';
import { spacing } from '@/lib/theme';

import { ChapterRow, ClosingCard, LinksSection, SummaryBlock, TimelineHeading, type SectionContext } from './sections';
import { SummaryDayCard } from './SummaryDayCard';

/** A row rises this far while it fades in at the bottom edge. */
const RISE = 24;
/** Points of scrolling over which a row coming in at the bottom edge fades in. */
const REVEAL_DISTANCE = 96;

interface Reveal {
  scrollY: SharedValue<number>;
  height: SharedValue<number>;
}

const RevealContext = createContext<Reveal | null>(null);

/**
 * The cell around each row (E13): it remembers its own offset once, on layout, and fades and rises
 * with the scroll position on the UI thread. Nothing runs in JS while scrolling. Rows above the
 * bottom edge are fully there, so scrolling back up never hides anything.
 */
function RevealCell({ style, onLayout, children }: CellRendererProps<SummaryRow>) {
  const reveal = use(RevealContext)!;
  const top = useSharedValue(-1);
  const animated = useAnimatedStyle(() => {
    if (top.value < 0) return { opacity: 1, transform: [{ translateY: 0 }] };
    const progress = Math.min(1, Math.max(0, (reveal.scrollY.value + reveal.height.value - top.value) / REVEAL_DISTANCE));
    return { opacity: progress, transform: [{ translateY: (1 - progress) * RISE }] };
  });
  return (
    <Animated.View
      testID="reveal"
      style={[style, animated]}
      onLayout={(event) => {
        top.value = event.nativeEvent.layout.y;
        onLayout?.(event);
      }}
    >
      {children}
    </Animated.View>
  );
}

const AnimatedList = Animated.createAnimatedComponent(FlatList) as unknown as (props: FlatListProps<SummaryRow> & { onScroll?: unknown }) => ReactNode;

interface Props {
  summary: Summary;
  /** "Was gute Tage ausmacht" of a year, null while it is still being worked out. */
  links: LinkFinding[] | null;
  catalog: Catalog;
  today: DateString;
  openDay: (date: DateString) => void;
}

/**
 * The summary as one virtualised list: sections, the days of the timeline and the chapters of a
 * year are rows, so only those near the screen are mounted and photos load as they come close.
 * With reduced motion the rows simply stand there.
 */
export function SummaryTimeline({ summary, links, catalog, today, openDay }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const window = useWindowDimensions();
  const scrollY = useSharedValue(0);
  const height = useSharedValue(window.height);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const reveal = useMemo(() => ({ scrollY, height }), [scrollY, height]);
  const rows = useMemo(() => summaryRows(summary, links), [summary, links]);
  const context: SectionContext = useMemo(() => ({ catalog, names: activityNames(catalog), today, openDay }), [catalog, today, openDay]);

  const onOpenDay = useCallback((day: SummaryDay) => openDay(day.date), [openDay]);
  const onMenu = useCallback(
    (day: SummaryDay) =>
      Alert.alert(formatLong(day.date), t('summary.day.hideText'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('summary.day.hide'), style: 'destructive', onPress: () => hideFromSummaries(day.date) },
      ]),
    [t],
  );

  const renderItem = useCallback(
    ({ item }: { item: SummaryRow }) => {
      let content: ReactNode;
      switch (item.kind) {
        case 'section':
          content = <SummaryBlock section={item.section} summary={summary} context={context} />;
          break;
        case 'timeline':
          content = <TimelineHeading />;
          break;
        case 'day':
          content = <SummaryDayCard day={item.day} catalog={catalog} onOpen={onOpenDay} onMenu={onMenu} />;
          break;
        case 'chapter':
          content = <ChapterRow chapter={item.chapter} catalog={catalog} />;
          break;
        case 'links':
          content = <LinksSection links={item.links} context={context} />;
          break;
        case 'closing':
          content = <ClosingCard summary={summary} today={today} />;
          break;
      }
      return <View style={styles.row}>{content}</View>;
    },
    [summary, context, catalog, onOpenDay, onMenu, today],
  );

  return (
    <RevealContext value={reveal}>
      <AnimatedList
        data={rows}
        keyExtractor={(row) => row.key}
        renderItem={renderItem}
        onScroll={reduceMotion ? undefined : onScroll}
        scrollEventThrottle={16}
        CellRendererComponent={reduceMotion ? undefined : RevealCell}
        onLayout={(event) => {
          height.value = event.nativeEvent.layout.height;
        }}
        initialNumToRender={6}
        maxToRenderPerBatch={4}
        windowSize={7}
        removeClippedSubviews
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + spacing.xxl }]}
      />
    </RevealContext>
  );
}

const styles = StyleSheet.create({
  list: { paddingTop: spacing.xs },
  row: { paddingBottom: spacing.md },
});
