import { getDb } from '@/db';
import { listActivities } from '@/db/repositories';
import { listHealthDays } from '@/db/repositories/health';
import type { DateString } from '@/lib/dates';
import { isStarterActivity } from '@/lib/daylio/known';
import { readInsightEntries } from '@/lib/insights/useInsights';
import { cached, useQuery } from '@/lib/store/dataVersion';
import { isTemplateActivity } from '@/lib/templates/catalog';
import { readTurningPoints } from '@/lib/turning/useTurningPoints';
import { useSettingsStore } from '@/lib/store/settingsStore';

import { buildAchievements, type Achievement } from './achievements';
import { parseSeen } from './news';

/** Every achievement, recomputed when data, day, first weekday or the number of app opens change. */
export function useAchievements(today: DateString): Achievement[] {
  const firstDayOfWeek = useSettingsStore((s) => s.settings?.first_day_of_week) ?? 1;
  const opens = useSettingsStore((s) => s.settings?.app_opens) ?? 0;
  const seenCustomStars = useSettingsStore((s) => parseSeen(s.settings?.achievements_seen)?.custom) ?? 0;
  return useQuery(
    () =>
      cached(`achievements:${today}:${firstDayOfWeek}:${opens}:${seenCustomStars}`, () => {
        const db = getDb();
        return buildAchievements({
          entries: readInsightEntries(),
          health: cached('healthDays', () => listHealthDays(db)),
          activities: listActivities(db, { includeArchived: true }),
          isStarter: isStarterActivity,
          isTemplate: isTemplateActivity,
          seenCustomStars,
          opens,
          turningPoints: readTurningPoints().length,
          today,
          firstDayOfWeek,
        });
      }),
    [today, firstDayOfWeek, opens, seenCustomStars],
  );
}
