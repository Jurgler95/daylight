import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { SummaryHero } from '@/components/summary/sections';
import { SummaryShareProvider } from '@/components/summary/share/SummaryShareProvider';
import { SummaryTimeline } from '@/components/summary/SummaryTimeline';
import { EmptyState, Screen } from '@/components/ui';
import { useCatalog } from '@/lib/catalog/useCatalog';
import type { DateString } from '@/lib/dates';
import { useToday } from '@/lib/dates/useToday';
import { useSelectedDayStore } from '@/lib/store/selectedDay';
import { markSummarySeen } from '@/lib/summary/stored';
import { useSummary } from '@/lib/summary/useSummary';

/**
 * One summary, month or year (E13): the title shows at once on the glow of the overview, the model
 * is worked out right after the first render (`useSummary`), and the timeline is a virtualised
 * list. Opening it puts the card on "Heute" away.
 */
export default function SummaryScreen() {
  const { t } = useTranslation();
  const { key = '' } = useLocalSearchParams<{ key: string }>();
  const today = useToday();
  const state = useSummary(key, today);
  const catalog = useCatalog();
  const pick = useSelectedDayStore((s) => s.pick);

  useEffect(() => {
    if (key) markSummarySeen(key, today);
  }, [key, today]);

  // Like the calendar: a day opens on "Heute".
  const openDay = useCallback(
    (date: DateString) => {
      pick(date === today ? null : date);
      router.navigate('/');
    },
    [pick, today],
  );

  return (
    <Screen back backLabel={t('common.back')} scroll={false}>
      {state.status === 'ready' ? (
        <SummaryShareProvider summary={state.summary} catalog={catalog} today={today}>
          <SummaryTimeline summary={state.summary} links={state.links} catalog={catalog} today={today} openDay={openDay} />
        </SummaryShareProvider>
      ) : (
        <>
          {state.period ? <SummaryHero period={state.period} today={today} /> : null}
          {state.status === 'missing' ? <EmptyState icon="albums-outline" label={t('summary.missing')} /> : null}
        </>
      )}
    </Screen>
  );
}
