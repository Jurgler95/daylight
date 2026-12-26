import { endedByNo } from '@/lib/experiments/rules';

import type { ExportPayload } from './schema';

/**
 * The experiments of a backup as they are stored. One from before `ended_early` does not say how an
 * experiment ended, so the "no" that ended it does; an old "Jetzt beenden" left no trace.
 */
export function experimentRows(payload: Pick<ExportPayload, 'experiments' | 'experiment_days'>) {
  const answers = payload.experiment_days ?? [];
  return (payload.experiments ?? []).map((experiment) => ({
    ...experiment,
    ended_early: experiment.ended_early ?? endedByNo(experiment, answers.filter((answer) => answer.experiment_id === experiment.id)) !== null,
  }));
}
