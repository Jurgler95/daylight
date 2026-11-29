import { useTranslation } from 'react-i18next';

import { formatPercent, type UsualCounts } from '@/lib/insights';
import type { SideCounts } from '@/lib/turning/compare';

import { ValueRow } from './ValueRow';

interface Props {
  usual: SideCounts | null;
  /** Puts the two sides together, e.g. "{{before}} → {{after}}". */
  shift: (before: string, after: string) => string;
}

/**
 * Days above and below the usual range on two sides of a comparison, with count and share, since
 * the sides may differ in length. A mean alone can hide very different stretches. Nothing without
 * a usual range.
 */
export function UsualRows({ usual, shift }: Props) {
  const { t } = useTranslation();
  if (!usual) return null;
  const side = (counts: UsualCounts, key: 'above' | 'below') =>
    t('insights.usual.share', { days: t('insights.days', { count: counts[key] }), percent: formatPercent(counts.days ? counts[key] / counts.days : 0) });
  return (
    <>
      {(['above', 'below'] as const).map((key) => (
        <ValueRow key={key} label={t(`insights.usual.${key}`)} detail={shift(side(usual.before, key), side(usual.after, key))} />
      ))}
    </>
  );
}
