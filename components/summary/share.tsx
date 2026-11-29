import { createContext, use, type ReactNode } from 'react';

import type { BlockSection, SummaryDay } from '@/lib/summary';

/**
 * What a share button on the summary screen would turn into a story card (E4, E11): a section, a
 * single day or the end of the summary.
 */
export type ShareTarget = { kind: 'section'; section: BlockSection } | { kind: 'day'; day: SummaryDay } | { kind: 'closing' };

/**
 * Draws the share button for a target. Every section, every day and the closing card leave a place
 * for it; nothing provides one yet, so the places stay empty until the story cards exist.
 */
export const SummaryShare = createContext<((target: ShareTarget) => ReactNode) | null>(null);

/** The place for the share button of one target, empty while no `SummaryShare` is provided. */
export function ShareSlot({ target }: { target: ShareTarget }) {
  const render = use(SummaryShare);
  return render ? render(target) : null;
}
