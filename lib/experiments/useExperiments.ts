import { getDb } from '@/db';
import { experimentAnswersOn, listExperimentDays, listExperiments } from '@/db/repositories/experiments';
import { listHealthDays } from '@/db/repositories/health';
import type { Experiment, ExperimentDay } from '@/db/schema';
import { readCatalogFromDb } from '@/lib/catalog/useCatalog';
import type { DateString } from '@/lib/dates';
import { readInsightDays, readUsualRanges } from '@/lib/insights/useInsights';
import { cached, useQuery } from '@/lib/store/dataVersion';
import { readEntryDays } from '@/lib/streak/celebrate';

import { checkInCounts, compareExperiment, type CheckInCounts, type ExperimentComparison } from './compare';
import { finishKind, hasEnoughDays, type FinishKind } from './finish';
import { otherRuns, type RunSummary } from './runs';
import { finishedToShow } from './view';

/** Every experiment, oldest start first, read once per data version. */
export function readExperiments(): Experiment[] {
  return cached('experiments', () => listExperiments(getDb()));
}

export function useExperiments(): Experiment[] {
  return useQuery(readExperiments, []);
}

export function useExperiment(id: number): Experiment | undefined {
  return useQuery(() => readExperiments().find((experiment) => experiment.id === id), [id]);
}

/** The experiment the card on "Heute" points to, how it ended and whether there is a comparison, or null. Only dates, no comparison. */
export function useFinishedExperiment(today: DateString): { experiment: Experiment; kind: FinishKind; enough: boolean } | null {
  return useQuery(() => {
    const experiment = finishedToShow(readExperiments(), today);
    if (!experiment) return null;
    const entryDays = readEntryDays();
    return { experiment, kind: finishKind(experiment, entryDays), enough: hasEnoughDays(experiment, entryDays) };
  }, [today]);
}

/** The answers already stored for a day, by experiment id, for the entry editor. */
export function useExperimentAnswers(date: DateString): Map<number, boolean> {
  return useQuery(() => experimentAnswersOn(getDb(), date), [date]);
}

/** The answers stored for one experiment, oldest first, for the form. */
export function useExperimentDays(id: number): ExperimentDay[] {
  return useQuery(() => listExperimentDays(getDb(), id), [id]);
}

export interface ExperimentResult {
  comparison: ExperimentComparison;
  checkIn: CheckInCounts;
  /** Other runs with the same title, oldest first. */
  runs: RunSummary<Experiment>[];
}

/** Computed only on the comparison page, never for the list, "Einblicke" or "Heute". */
export function useExperimentComparison(id: number, today: DateString): ExperimentResult | null {
  return useQuery(() => {
    const experiments = readExperiments();
    const experiment = experiments.find((row) => row.id === id);
    if (!experiment) return null;
    const health = cached('healthDays', () => listHealthDays(getDb()));
    const scales = cached('catalog', readCatalogFromDb).scales;
    const input = { experiment, experiments, days: readInsightDays(), health, scales, today, ranges: readUsualRanges() };
    return {
      comparison: compareExperiment(input),
      checkIn: checkInCounts(experiment, listExperimentDays(getDb(), id)),
      runs: otherRuns(input),
    };
  }, [id, today]);
}
