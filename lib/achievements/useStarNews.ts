import { usePathname } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';

import { useToday } from '@/lib/dates/useToday';
import { useStreaksEnabled } from '@/lib/streak/enabled';
import { overlayBlocked } from '@/lib/store/overlays';
import { useSettingsStore } from '@/lib/store/settingsStore';

import { parseSeen, quietSeen, seenOf, starNews, type StarNews } from './news';
import { useAchievements } from './useAchievements';

/** The achievements tab itself: whoever looks at it has seen every star. */
export const ACHIEVEMENTS_PATH = '/achievements';

/**
 * New stars since the last announcement, and the way to mark them as seen. Stores without asking
 * when nothing is to be announced (first check of an empty diary, stars that went away) and when
 * the achievements tab is open. With streaks and achievements switched off every new star counts
 * as seen right away, so switching them back on announces nothing old.
 */
export function useStarNews(): { news: StarNews | null; acknowledge: () => void } {
  const today = useToday();
  const achievements = useAchievements(today);
  const stored = useSettingsStore((s) => s.settings?.achievements_seen ?? null);
  const update = useSettingsStore((s) => s.update);
  const pathname = usePathname();

  const seen = useMemo(() => parseSeen(stored), [stored]);
  const news = useMemo(() => starNews(achievements, seen), [achievements, seen]);
  const acknowledge = useCallback(() => update({ achievements_seen: JSON.stringify(seenOf(achievements)) }), [update, achievements]);
  const enabled = useStreaksEnabled();
  const onTab = pathname === ACHIEVEMENTS_PATH;
  const silent = onTab || !enabled;

  useEffect(() => {
    if (silent && news) return acknowledge();
    const quiet = quietSeen(achievements, seen);
    if (quiet) update({ achievements_seen: JSON.stringify(quiet) });
  }, [silent, news, achievements, seen, acknowledge, update]);

  return { news: silent || overlayBlocked(pathname) ? null : news, acknowledge };
}
