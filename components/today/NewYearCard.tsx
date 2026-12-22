import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { EnvelopeCard } from '@/components/capsules/EnvelopeCard';
import { Button } from '@/components/ui';
import { newYearGreeting } from '@/lib/capsules/rules';
import { useNewYearCardDue } from '@/lib/capsules/useCapsules';
import { formatDayMonthYear, type DateString } from '@/lib/dates';
import { useSettingsStore } from '@/lib/store/settingsStore';

/**
 * "Ein Brief ins neue Jahr?", from 26 December to 6 January. Away for that year once it was put away
 * or a letter was sealed in these days (`sealCapsule`), and never in the diary's first week.
 */
export function NewYearCard({ today }: { today: DateString }) {
  const { t } = useTranslation();
  const update = useSettingsStore((s) => s.update);
  const due = useNewYearCardDue(today);
  const greeting = newYearGreeting(today);
  if (!greeting || !due) return null;

  return (
    <EnvelopeCard quiet title={t('capsules.newYear.title')} body={t('capsules.newYear.body', { year: greeting.year, date: formatDayMonthYear(greeting.openOn) })}>
      <Button label={t('capsules.newYear.write')} variant="secondary" onPress={() => router.push({ pathname: '/capsule/new', params: { newYear: '1' } })} />
      <Button
        label={t('capsules.newYear.dismiss')}
        accessibilityHint={t('capsules.newYear.dismissHint')}
        variant="ghost"
        onPress={() => update({ capsule_new_year_done: greeting.year })}
      />
    </EnvelopeCard>
  );
}
