import { useCallback, useState, type ReactNode } from 'react';

import type { Catalog } from '@/lib/catalog/catalog';
import type { DateString } from '@/lib/dates';
import type { Summary } from '@/lib/summary';
import type { ShareTarget } from '@/lib/summary/share';

import { SummaryShare } from './index';
import { SharePreview } from './SharePreview';

interface Props {
  summary: Summary;
  catalog: Catalog;
  today: DateString;
  children: ReactNode;
}

/**
 * Lets every share button on the summary screen open the preview. A button only names its target;
 * the card is built when the preview opens and is gone once it closes (E13).
 */
export function SummaryShareProvider({ summary, catalog, today, children }: Props) {
  const [target, setTarget] = useState<ShareTarget | null>(null);
  const close = useCallback(() => setTarget(null), []);
  return (
    <SummaryShare value={setTarget}>
      {children}
      {target ? <SharePreview target={target} summary={summary} catalog={catalog} today={today} onClose={close} /> : null}
    </SummaryShare>
  );
}
