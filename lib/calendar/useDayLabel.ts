import { useTranslation } from 'react-i18next';

import { levelMood } from '@/lib/catalog/catalog';
import { useCatalog } from '@/lib/catalog/useCatalog';
import { formatLong, type DateString } from '@/lib/dates';

import { dayAccessibilityLabel, type CalendarMarker, type CapsuleMark } from './dayLabel';

/** The spoken label of a day, with the texts and mood names filled in. Only the calendar passes `letters`. */
export function useDayLabel(today: DateString): (date: DateString, marker: CalendarMarker | undefined, letters?: CapsuleMark) => string {
  const { t } = useTranslation();
  const catalog = useCatalog();
  const texts = {
    today: t('calendar.today'),
    mood: (level: 1 | 2 | 3 | 4 | 5) => levelMood(catalog, level).label,
    entries: (count: number) => t('calendar.entries', { count }),
    noEntry: t('calendar.noEntry'),
    formatDate: formatLong,
    outlook: (level: 1 | 2 | 3 | 4 | 5) => t('calendar.outlook', { mood: levelMood(catalog, level).label }),
    planned: (names: string) => t('calendar.planned', { names }),
    turning: t('turning.eyebrow'),
    marked: t('calendar.marked'),
    capsuleOpens: t('calendar.capsuleOpens'),
    capsuleDue: t('calendar.capsuleDue'),
    capsuleOpened: t('calendar.capsuleOpened'),
  };
  return (date, marker, letters) => dayAccessibilityLabel(date, marker, date === today, date > today, texts, letters);
}
