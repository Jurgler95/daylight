import { addDaysToDateString, type DateString } from '@/lib/dates';
import { MIN_SIDE_DAYS } from '@/lib/turning/compare';

import { experimentLength, experimentState, type ExperimentSpan } from './rules';

/**
 * How an experiment came to its end, pure, for the card on "Heute", the notification and the first
 * look at the comparison. What is celebrated is having kept it up, never the result.
 */

export type FinishedSpan = ExperimentSpan & { ended_early: boolean };

/**
 * `early`: a "no" or "Jetzt beenden" cut it short, only a quiet word. `result`: it reached its last
 * day and there is a comparison. `few`: it reached its last day, but no text may promise a result.
 */
export type FinishKind = 'early' | 'few' | 'result';

/**
 * Both sides have the days with entries a comparison needs, the same rule as `enough` in
 * `compareExperiment` (tested against it), from the dates alone. Once true for a running experiment
 * it stays true, unless entries are deleted.
 */
export function hasEnoughDays(experiment: ExperimentSpan, entryDays: ReadonlySet<string>): boolean {
  const start = experiment.start_date as DateString;
  const total = experimentLength(experiment);
  const enough = (from: number, to: number) => {
    let found = 0;
    for (let offset = from; offset < to && found < MIN_SIDE_DAYS; offset += 1) if (entryDays.has(addDaysToDateString(start, offset))) found += 1;
    return found >= MIN_SIDE_DAYS;
  };
  return enough(-total, 0) && enough(0, total);
}

export function finishKind(experiment: FinishedSpan, entryDays: ReadonlySet<string>): FinishKind {
  if (experiment.ended_early) return 'early';
  return hasEnoughDays(experiment, entryDays) ? 'result' : 'few';
}

/** The day its end is announced: the day after the last one, which still counts. */
export function announcedOn(experiment: ExperimentSpan): DateString {
  return addDaysToDateString(experiment.end_date as DateString, 1);
}

/** Its first look at the comparison is still to come and gets the celebration. */
export function celebrates(experiment: FinishedSpan & { result_seen: boolean }, today: DateString): boolean {
  return experimentState(experiment, today) === 'over' && !experiment.result_seen && !experiment.ended_early;
}
