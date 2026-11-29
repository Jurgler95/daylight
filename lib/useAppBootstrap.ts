import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Font from 'expo-font';
import { useEffect, useState } from 'react';

import { getDb, runMigrations } from '@/db';
import { fileDraftStorage } from '@/lib/entry/draftFile';
import { savedDraftPhotos } from '@/lib/entry/savedDrafts';
import { initialiseLock } from '@/lib/lock';
import { filePhotoStore } from '@/lib/photos/fileStore';
import { sweepPhotos } from '@/lib/photos/store';
import { useSettingsStore } from '@/lib/store/settingsStore';

import '@/lib/i18n';

type Status = { state: 'loading' } | { state: 'ready' } | { state: 'error'; error: Error };

/**
 * The two icon fonts, loaded while the splash screen is still up. Left to themselves they load on
 * the first icon drawn, so the tab bar and the mood icons showed up a moment after the screen.
 * A font that fails to load must never keep the app from starting: the icons then load as before.
 */
function loadIconFonts(): Promise<void> {
  return Font.loadAsync({ ...Ionicons.font, ...MaterialCommunityIcons.font }).catch(() => undefined);
}

/** Runs migrations, loads settings and the icon fonts exactly once before the first screen renders. */
export function useAppBootstrap(): Status & { retry: () => void } {
  const [status, setStatus] = useState<Status>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const load = useSettingsStore((s) => s.load);

  useEffect(() => {
    let cancelled = false;
    setStatus({ state: 'loading' });
    (async () => {
      try {
        const fonts = loadIconFonts();
        await runMigrations();
        load();
        // Photos picked in an editor that was then left without saving; nothing else is open yet.
        // A draft the app was ended over keeps its photos until it is saved or discarded.
        try {
          sweepPhotos(getDb(), filePhotoStore, savedDraftPhotos(fileDraftStorage));
        } catch {
          // Tidying up must never keep the app from starting.
        }
        // Locked from the very first frame, so no content flashes up before the lock screen.
        initialiseLock(useSettingsStore.getState().settings?.app_lock_enabled ?? false);
        await fonts;
        if (!cancelled) setStatus({ state: 'ready' });
      } catch (e) {
        if (!cancelled) setStatus({ state: 'error', error: e instanceof Error ? e : new Error(String(e)) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt, load]);

  return { ...status, retry: () => setAttempt((n) => n + 1) };
}
