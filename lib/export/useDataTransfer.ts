import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';
import { create } from 'zustand';

import { getDb } from '@/db';
import { today } from '@/lib/dates';
import { readDaylioRows } from '@/lib/daylio/rows';
import { daylioFileName, writeDaylioCsv } from '@/lib/daylio/write';
import { filePhotoStore } from '@/lib/photos/fileStore';
import { useSettingsStore } from '@/lib/store/settingsStore';

import { archiveFileName } from './archive';
import { backupContent } from './auto';
import { pickImportFile, saveBackupZipToPickedDirectory, saveToPickedDirectory, shareBackupZip, shareText } from './files';
import { importErrorKey, readImportSource, usePendingImport } from './pending';
import { buildExport, exportFileName } from './serialize';
import { nextTurn } from './slices';

const appVersion = (): string => Constants.expoConfig?.version ?? '0.0.0';

/**
 * The manual backup in progress, shared by every screen that offers it: a second tap does nothing
 * while one runs, so two runs never write the same cache file, and the row shows "Sichert …".
 */
export const useManualBackup = create<{ running: 'share' | 'save' | null }>(() => ({ running: null }));

/** Runs `action` as the manual backup `kind`, unless one is running already. */
async function exclusive(kind: 'share' | 'save', action: () => Promise<void>): Promise<void> {
  if (useManualBackup.getState().running) return;
  useManualBackup.setState({ running: kind });
  try {
    await action();
  } finally {
    useManualBackup.setState({ running: null });
  }
}

/** Screen-facing actions for "Mehr". Importing only parses here; writing happens after the preview. */
export function useDataTransfer() {
  const { t } = useTranslation();
  const updateSettings = useSettingsStore((s) => s.update);
  const setPending = usePendingImport((s) => s.set);
  // Only a full JSON snapshot counts as a backup; the CSV drops groups, icons, plans and settings.
  const markBackedUp = useCallback(() => updateSettings({ last_export_at: new Date().toISOString() }), [updateSettings]);

  // With photos the backup is a ZIP (JSON plus the photo files), written natively off the JavaScript
  // thread so a year of photos does not hold the app up; without photos it stays plain JSON.
  // Sharing does not count as a backup: Android does not tell whether the sheet was cancelled, and a
  // cancelled one must not silence the backup reminder. Only "Speichern" in a picked folder counts.
  // Both wait for the row to show "Sichert …" before the export holds the JavaScript thread.
  const exportJson = useCallback(
    () =>
      exclusive('share', async () => {
        await nextTurn();
        const content = backupContent(buildExport(getDb(), appVersion()), filePhotoStore);
        if (content.kind === 'zip') await shareBackupZip(archiveFileName(today()), content.json, content.photos);
        else await shareText(exportFileName(today()), 'application/json', content.text);
      }),
    [],
  );

  const saveJson = useCallback(
    () =>
      exclusive('save', async () => {
        await nextTurn();
        const content = backupContent(buildExport(getDb(), appVersion()), filePhotoStore);
        const saved =
          content.kind === 'zip'
            ? await saveBackupZipToPickedDirectory(archiveFileName(today()), content.json, content.photos)
            : await saveToPickedDirectory(exportFileName(today()), 'application/json', content.text);
        if (!saved) return;
        markBackedUp();
        Alert.alert(t('settings.saved'));
      }),
    [markBackedUp, t],
  );

  const exportCsv = useCallback(async () => {
    await shareText(daylioFileName(today()), 'text/csv', writeDaylioCsv(readDaylioRows(getDb())));
  }, []);

  const pickImport = useCallback(async () => {
    const picked = await pickImportFile();
    if (!picked) return;
    try {
      setPending({ ...readImportSource(picked.name, picked.source), dispose: picked.dispose });
    } catch (error) {
      picked.dispose();
      Alert.alert(t('settings.invalidFile'), t(importErrorKey(error)));
      return;
    }
    router.push('/more/import');
  }, [setPending, t]);

  return { exportJson, saveJson, exportCsv, pickImport };
}
