import { Card } from '@/components/ui';
import { useCapsulesOn } from '@/lib/capsules/useCapsules';
import type { DateString } from '@/lib/dates';

import { CapsuleRow } from './CapsuleRow';

/** On the day a letter opens, ahead or past: its envelope, as in the list. Nothing on any other day. */
export function CapsuleDayCard({ date, today }: { date: DateString; today: DateString }) {
  const capsules = useCapsulesOn(date, today);
  if (capsules.length === 0) return null;
  return (
    <Card>
      {capsules.map((capsule) => (
        <CapsuleRow key={capsule.id} capsule={capsule} today={today} />
      ))}
    </Card>
  );
}
