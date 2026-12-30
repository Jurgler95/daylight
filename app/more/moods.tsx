import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ManageRow } from '@/components/manage/ManageRow';
import { AppText, Card, Screen } from '@/components/ui';
import { getDb } from '@/db';
import { listMoods, moodUsage } from '@/db/repositories/moods';
import type { MoodLevel } from '@/db/schema';
import { upper } from '@/lib/i18n/language';
import type { IconName } from '@/lib/icons';
import { useQuery } from '@/lib/store/dataVersion';
import { useTheme } from '@/lib/theme';

/** Every mood, best level first, the archived ones apart. Tapping one opens its page. */
export default function MoodsScreen() {
  const { t } = useTranslation();
  const { mood: moodColors } = useTheme();
  const moods = useQuery(() => listMoods(getDb(), { includeArchived: true }).sort((a, b) => b.level - a.level || a.sort_order - b.sort_order || a.id - b.id), []);
  const usage = useQuery(() => moodUsage(getDb()), []);

  const row = (mood: (typeof moods)[number]) => (
    <ManageRow
      key={mood.id}
      icon={mood.icon as IconName}
      iconColor={moodColors[mood.level as MoodLevel].strong}
      label={mood.label}
      meta={t('manage.levelUsage', { level: mood.level, count: usage.get(mood.id) ?? 0 })}
      onPress={() => router.push({ pathname: '/more/mood/[id]', params: { id: String(mood.id) } })}
    />
  );
  const archived = moods.filter((mood) => mood.archived);

  return (
    <Screen back title={t('manage.moods')}>
      <Card>{moods.filter((mood) => !mood.archived).map(row)}</Card>
      {archived.length > 0 ? (
        <Card tone="muted">
          <AppText variant="caption" muted>
            {upper(t('manage.archived'))}
          </AppText>
          {archived.map(row)}
        </Card>
      ) : null}
    </Screen>
  );
}
