import { useEffect } from 'react';
import { AppState } from 'react-native';

import { getDb } from '@/db';
import { useLockStore } from '@/lib/lock';
import { useDataVersion } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';

import { grantedTypes, readHealthDays } from './client';
import { useHealthSyncStore } from './store';
import { syncHealth, type SyncOutcome } from './sync';

/**
 * Fewest milliseconds between two refreshes of the screens during one sync. Each refresh makes every
 * open tab compute its insights again and restarts the hint for tomorrow, whose input holds sleep and
 * steps; a backfill of a year saved month by month did that a dozen times in a row and kept the app
 * from answering taps.
 */
export const HEALTH_REFRESH_MS = 5000;

/**
 * Starts a sync unless one is running. Saved windows re-read the screens and the settings at most
 * every `HEALTH_REFRESH_MS`, and once more at the end, so the insights still fill up during a long
 * backfill without being worked out again for every month.
 */
export async function runHealthSync(force = false): Promise<SyncOutcome | 'busy'> {
  if (useHealthSyncStore.getState().running) return 'busy';
  useHealthSyncStore.setState({ running: true, month: null });
  const db = getDb();
  let refreshedAt: number | null = null;
  let pending = false;
  const refresh = () => {
    pending = false;
    refreshedAt = Date.now();
    // Not after "Delete all data": the new database has nothing of this sync.
    if (getDb() !== db) return;
    useDataVersion.getState().bump();
    useSettingsStore.getState().load();
  };
  try {
    return await syncHealth({
      db,
      source: { granted: grantedTypes, read: (from, to, types) => readHealthDays(from, to, types as Parameters<typeof readHealthDays>[2]) },
      now: new Date(),
      force,
      onWindow: (window, _index, total) => useHealthSyncStore.setState({ month: window.backfill && total > 1 ? window.from : null }),
      write: (run) => {
        const result = run();
        pending = true;
        if (refreshedAt === null || Date.now() - refreshedAt >= HEALTH_REFRESH_MS) refresh();
        return result;
      },
      // "Delete all data" closes this connection; a sync still reading must not write to it.
      stillEnabled: () => getDb() === db && (useSettingsStore.getState().settings?.health_enabled ?? false),
    });
  } finally {
    if (pending) refresh();
    useHealthSyncStore.setState({ running: false, month: null });
  }
}

/**
 * Syncs when the app opens and whenever it comes back to the front, once the lock is open.
 * Mounted once in the root layout. Never asks for permission by itself.
 */
export function useHealthSync(): void {
  const enabled = useSettingsStore((s) => s.settings?.health_enabled ?? false);
  const locked = useLockStore((s) => s.locked);

  useEffect(() => {
    if (!enabled || locked) return;
    const start = () => {
      runHealthSync().catch((error: unknown) => console.warn('Gesundheitsdaten konnten nicht abgeglichen werden', error));
    };
    start();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') start();
    });
    return () => subscription.remove();
  }, [enabled, locked]);
}
