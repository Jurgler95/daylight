import { useEffect, useMemo, useState } from 'react';

import { getDb } from '@/db';
import { listHealthDays } from '@/db/repositories/health';
import { activityDescribesMood } from '@/lib/catalog/catalog';
import { readCatalogFromDb, useCatalog } from '@/lib/catalog/useCatalog';
import type { DateString } from '@/lib/dates';
import { readExperiments } from '@/lib/experiments/useExperiments';
import type { LinkFinding } from '@/lib/insights/links';
import { readInsightDays, readInsightEntries, readUsualRanges } from '@/lib/insights/useInsights';
import { useLinks } from '@/lib/insights/useLinks';
import { cached, peekCached, useDataVersion, useQuery } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { readEntryDays } from '@/lib/streak/celebrate';
import { useStreaksEnabled } from '@/lib/streak/enabled';
import { isTemplateActivity } from '@/lib/templates/catalog';
import { readTurningPoints } from '@/lib/turning/useTurningPoints';

import { useSummariesEnabled } from './enabled';
import { readSummaryHiddenDays, useSummarySeen } from './stored';
import { buildSummary, summaryLinks, yearShowsLinks, type Summary, type SummarySource } from './build';
import { availableSummaries, countEntryDays, isAvailable, parseSummaryKey, summaryForCard, type AvailableSummary, type SummaryPeriod } from './period';

export interface SummaryOptions {
  streaksEnabled: boolean;
  healthEnabled: boolean;
}

/**
 * Everything a summary reads, from the caches the insights fill anyway. The hidden days come from
 * their table; hiding or showing a day is a write, so the data version and with it every cached
 * summary moves on.
 */
export function readSummarySource(today: DateString, options: SummaryOptions): SummarySource {
  const catalog = cached('catalog', readCatalogFromDb);
  return {
    entries: readInsightEntries(),
    allDays: readInsightDays(),
    ranges: readUsualRanges(),
    turningPoints: readTurningPoints(),
    experiments: readExperiments(),
    health: options.healthEnabled ? cached('healthDays', () => listHealthDays(getDb())) : null,
    scales: catalog.scales,
    moodActivityIds: new Set(catalog.activities.filter((activity) => activityDescribesMood(catalog, activity.id)).map((activity) => activity.id)),
    templateActivityIds: new Set(catalog.activities.filter(isTemplateActivity).map((activity) => activity.id)),
    hiddenDays: readSummaryHiddenDays(),
    streaksEnabled: options.streaksEnabled,
    today,
  };
}

function cacheKey(key: string, today: DateString, options: SummaryOptions): string {
  return `summary:${key}:${today}:${options.streaksEnabled ? 1 : 0}:${options.healthEnabled ? 1 : 0}`;
}

/**
 * The summary of one period, once per key, day, options and data version, however often a screen
 * asks. Null when the key is no period or the period is not there (yet).
 */
export function readSummary(key: string, today: DateString, options: SummaryOptions): Summary | null {
  return cached(cacheKey(key, today, options), () => {
    const period = parseSummaryKey(key);
    if (!period) return null;
    const days = countEntryDays(readEntryDays(), today).get(period.key) ?? 0;
    if (!isAvailable(period, days, today)) return null;
    return buildSummary(readSummarySource(today, options), period);
  });
}

const NO_LINKS: LinkFinding[] = [];

export type SummaryState =
  /** Not computed yet: show the frame and the title from `period`. */
  | { status: 'loading'; period: SummaryPeriod | null }
  | { status: 'missing'; period: SummaryPeriod | null }
  | {
      status: 'ready';
      period: SummaryPeriod;
      summary: Summary;
      /** "Was gute Tage ausmacht" for a year; null while `useLinks` still works, empty for a month, an older year (`yearShowsLinks`) or without findings. */
      links: LinkFinding[] | null;
    };

/**
 * The bridge for `app/summary/[key].tsx` (E13): the model is worked out after the first render,
 * in a timeout, so the screen can show its frame first; a summary already worked out in this data
 * version comes back at once, and after a write the last one stays until the new one is there. The links of a year come from `useLinks`, in slices, and join later.
 */
export function useSummary(key: string, today: DateString): SummaryState {
  const version = useDataVersion((s) => s.version);
  const streaksEnabled = useStreaksEnabled();
  const healthEnabled = useSettingsStore((s) => s.settings?.health_enabled ?? false);
  const options = useMemo<SummaryOptions>(() => ({ streaksEnabled, healthEnabled }), [streaksEnabled, healthEnabled]);
  const period = useMemo(() => parseSummaryKey(key), [key]);
  const summaryKey = cacheKey(key, today, options);
  const stamp = `${version}|${summaryKey}`;
  const [result, setResult] = useState<{ stamp: string; summaryKey: string; summary: Summary | null } | null>(() => {
    const ready = peekCached<Summary | null>(summaryKey);
    return ready === undefined ? null : { stamp, summaryKey, summary: ready };
  });
  const current = result?.stamp === stamp ? result : null;
  // After a write (hiding a day, an entry elsewhere) the last model of the same summary stands in
  // until the new one is there, so the screen keeps its list and scroll position.
  const shown = current ?? (result?.summaryKey === summaryKey ? result : null);

  useEffect(() => {
    if (current) return;
    const handle = setTimeout(() => setResult({ stamp, summaryKey, summary: readSummary(key, today, options) }), 0);
    return () => clearTimeout(handle);
  }, [stamp]); // eslint-disable-line react-hooks/exhaustive-deps

  const catalog = useCatalog();
  const wantsLinks = shown?.summary?.kind === 'year' && yearShowsLinks(shown.summary.period.year, today);
  const links = useLinks(catalog, today, wantsLinks);

  // The same array as long as `useLinks` has nothing new, so the rows of the list stay put.
  const shownLinks = useMemo(() => (wantsLinks ? (links ? summaryLinks(links) : null) : NO_LINKS), [wantsLinks, links]);

  if (!shown) return { status: 'loading', period };
  if (!shown.summary) return { status: 'missing', period };
  return { status: 'ready', period: shown.summary.period, summary: shown.summary, links: shownLinks };
}

/** Every summary that can be opened today, for the list under "Mehr": only the cached entry days, no model. */
export function useSummaryList(today: DateString): AvailableSummary[] {
  return useQuery(() => availableSummaries(readEntryDays(), today), [today]);
}

/**
 * The summary the card on "Heute" offers, from the cached entry days only, unless it was seen
 * (`settings.summary_seen`, `markSummarySeen`). Null while the summaries are turned off (E10).
 */
export function useSummaryForCard(today: DateString): SummaryPeriod | null {
  const seen = useSummarySeen();
  const enabled = useSummariesEnabled();
  return useQuery(() => (enabled ? summaryForCard(readEntryDays(), today, seen) : null), [today, seen, enabled]);
}
