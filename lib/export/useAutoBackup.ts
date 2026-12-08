import Constants from 'expo-constants';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { getDb } from '@/db';
import { useHealthSyncStore } from '@/lib/health/store';
import { filePhotoStore } from '@/lib/photos/fileStore';
import { useDataVersion } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';

import { autoBackupDelay, runAutoBackup, type AutoBackupResult } from './auto';
import { storageFolder } from './autoFolder';

/**
 * After the start the first screens and their calculations come first; the backup follows later.
 * It runs in slices anyway, but a start is busy enough without it.
 */
export const START_DELAY_MS = 20_000;

/** The run in progress; a new one waits for it, so two never write the same folder at once. */
let queue: Promise<unknown> = Promise.resolve();
/**
 * The data version the last run found saved ('written' or 'unchanged'), in memory only. Without a
 * write since, a run would build the whole export just to find the same fingerprint again.
 */
let checkedVersion: number | null = null;

async function runOnce(force: boolean): Promise<AutoBackupResult> {
  const dir = useSettingsStore.getState().settings?.auto_backup_dir;
  if (!dir) return 'off';
  const version = useDataVersion.getState().version;
  if (!force && checkedVersion === version) return 'unchanged';
  try {
    const db = getDb();
    const result = await runAutoBackup({
      db,
      folder: storageFolder(dir),
      store: filePhotoStore,
      appVersion: Constants.expoConfig?.version ?? '0.0.0',
      force,
      // "Alle Daten löschen" closes this connection, and a new folder or none means a new start.
      stillWanted: () => getDb() === db && useSettingsStore.getState().settings?.auto_backup_dir === dir,
    });
    checkedVersion = result === 'written' || result === 'unchanged' ? version : null;
    if (result === 'written' || result === 'failed') useSettingsStore.getState().load();
    return result;
  } catch {
    checkedVersion = null;
    return 'failed';
  }
}

/**
 * Runs one automatic backup with the folder from the settings and refreshes the settings, so
 * "Automatische Sicherung" shows the result. Waits for a run still in progress. Never throws.
 */
export function autoBackupNow(force = false): Promise<AutoBackupResult> {
  const next = queue.then(() => runOnce(force));
  queue = next.catch(() => undefined);
  return next;
}

/** While Health Connect is being read, a waiting run looks again after this long. */
export const HEALTH_SYNC_WAIT_MS = 5000;

/**
 * Mounted once in the root layout: a run `START_DELAY_MS` after the start and after each change to
 * the data, a few seconds later for the day's first backup and a minute later when it replaces the
 * day's file (`autoBackupDelay`). Changes never bring the first run forward (the sync of Health
 * Connect saves right after the start), and while a sync is still reading no run starts: it would
 * save half its data and be followed by another. A run still waiting goes at once when the app
 * goes to the background, so the last entry of the evening is not left for the next start.
 */
export function useAutoBackup(): void {
  const dir = useSettingsStore((s) => s.settings?.auto_backup_dir ?? null);

  useEffect(() => {
    if (!dir) return;
    const startAt = Date.now() + START_DELAY_MS;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = (ms: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(run, ms);
    };
    const run = () => {
      timer = null;
      if (useHealthSyncStore.getState().running) {
        schedule(HEALTH_SYNC_WAIT_MS);
        return;
      }
      void autoBackupNow();
    };
    schedule(START_DELAY_MS);
    const unsubscribe = useDataVersion.subscribe((state, previous) => {
      if (state.version === previous.version) return;
      const delay = autoBackupDelay(useSettingsStore.getState().settings?.auto_backup_at ?? null, new Date());
      schedule(Math.max(delay, startAt - Date.now()));
    });
    const appState = AppState.addEventListener('change', (next) => {
      if (next !== 'background' || !timer) return;
      clearTimeout(timer);
      timer = null;
      // In the background timers stand still, so there is nothing to wait for a sync with.
      void autoBackupNow();
    });
    return () => {
      unsubscribe();
      appState.remove();
      if (timer) clearTimeout(timer);
      timer = null;
    };
  }, [dir]);
}
