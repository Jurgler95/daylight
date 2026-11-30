import type { NoiseVerdict } from '@/lib/insights/noise';
import type { SideCounts } from '@/lib/turning/compare';

import { compareExperiment, type ExperimentFacts, type ExperimentInput } from './compare';
import { experimentState, sameTitle, type ExperimentState } from './rules';

/**
 * Other runs of the same experiment (same folded title, e.g. made with "Noch einmal machen"), each
 * on its own: span, the mood before and in it and its verdict. Nothing is added up across runs, and
 * no run is set against another; every row is its own comparison with its own "Davor".
 */

export interface RunSummary<T extends ExperimentFacts = ExperimentFacts> {
  experiment: T;
  state: ExperimentState;
  /** Only for a run that is over and has enough days on both sides; null otherwise. */
  before: number | null;
  during: number | null;
  verdict: NoiseVerdict | null;
  /** Days above and below the usual range before and in it (`after` is "im Selbstversuch"). */
  usual: SideCounts | null;
}

/** The other runs with the same title as `input.experiment`, oldest start first. */
export function otherRuns<T extends ExperimentFacts>(input: ExperimentInput & { experiments: readonly T[] }): RunSummary<T>[] {
  const runs: readonly T[] = input.experiments;
  return runs
    .filter((other) => other.id !== input.experiment.id && sameTitle(other, input.experiment))
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.id - b.id)
    .map((run): RunSummary<T> => {
      const state = experimentState(run, input.today);
      if (state !== 'over') return { experiment: run, state, before: null, during: null, verdict: null, usual: null };
      const comparison = compareExperiment({ ...input, experiment: run });
      const mood = comparison.mood;
      return { experiment: run, state, before: mood?.before ?? null, during: mood?.during ?? null, verdict: mood?.verdict ?? null, usual: comparison.usual };
    });
}
