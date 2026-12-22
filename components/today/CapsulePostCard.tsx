import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { EnvelopeCard } from '@/components/capsules/EnvelopeCard';
import { Button } from '@/components/ui';
import { getDb } from '@/db';
import { deferCapsule } from '@/db/repositories/capsules';
import { useWaitingCapsules } from '@/lib/capsules/useCapsules';
import { formatDayMonthYear, type DateString } from '@/lib/dates';
import { mutate } from '@/lib/store/dataVersion';

/**
 * "Post von dir": a letter to oneself has arrived. One card however many there are; several lead to
 * the list. "Später lesen" puts them away without a further reminder, they stay under "Zeitkapseln".
 */
export function CapsulePostCard({ today }: { today: DateString }) {
  const { t } = useTranslation();
  const waiting = useWaitingCapsules(today);
  const first = waiting[0];
  if (!first) return null;

  const several = waiting.length > 1;
  const open = () => router.push(several ? '/more/capsules' : { pathname: '/capsule/[id]', params: { id: String(first.id) } });
  const later = () => mutate(() => getDb().transaction((tx) => waiting.forEach((capsule) => deferCapsule(tx, capsule.id, today))));

  return (
    <EnvelopeCard
      title={several ? t('capsules.today.several', { count: waiting.length }) : t('capsules.notify.title')}
      body={several ? t('capsules.today.severalBody') : t('capsules.notify.body', { date: formatDayMonthYear(first.written_on) })}
    >
      <Button label={t('capsules.letter.openAction')} onPress={open} />
      <Button label={t('capsules.today.later')} accessibilityHint={t('capsules.today.laterHint')} variant="ghost" onPress={later} />
    </EnvelopeCard>
  );
}
