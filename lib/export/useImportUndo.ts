import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { getDb } from '@/db';
import { formatNumeric, toDateString } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { filePhotoStore } from '@/lib/photos/fileStore';
import { sweepPhotos } from '@/lib/photos/store';
import { mutate, useQuery } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';

import { undoLossText } from './summary';
import { capsulesChangedSince, discardImportUndo, entriesChangedSince, readImportUndo, undoImport, type ImportUndoInfo } from './undo';
import { fileUndoStorage, keptPhotoNames } from './undoFile';

/** The day an import finished, as the app writes dates. */
export function undoDay(info: ImportUndoInfo): string {
  return formatNumeric(toDateString(new Date(info.doneAt)));
}

/**
 * The last import that can still be undone, and the actions for it. `undo` asks first and says what
 * an undo would lose; `undoNow` is for right after the import, when nothing can have changed since.
 */
export function useImportUndo() {
  const { t } = useTranslation();
  const reloadSettings = useSettingsStore((s) => s.load);
  const info = useQuery(() => readImportUndo(fileUndoStorage), []);

  const undoNow = useCallback(() => {
    try {
      mutate(() => undoImport(getDb(), fileUndoStorage, { store: filePhotoStore, keep: keptPhotoNames() }));
      reloadSettings();
      haptics.confirm();
      Alert.alert(t('importUndo.done'), t('importUndo.restored'));
    } catch (error) {
      Alert.alert(t('importUndo.failed'), error instanceof Error ? error.message.slice(0, 300) : String(error));
    }
  }, [reloadSettings, t]);

  const keep = useCallback(() => {
    mutate(() => {
      discardImportUndo(fileUndoStorage);
      try {
        sweepPhotos(getDb(), filePhotoStore, keptPhotoNames());
      } catch {
        // Leftover files go at the next start.
      }
    });
  }, []);

  const undo = useCallback(() => {
    if (!info) return;
    const body = [
      t('importUndo.body', { date: undoDay(info), file: info.fileName }),
      undoLossText(t, entriesChangedSince(getDb(), info.doneAt), capsulesChangedSince(getDb(), info.doneAt)),
    ].join(' ');
    Alert.alert(t('importUndo.title'), body, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('importUndo.keep'), onPress: keep },
      { text: t('importUndo.run'), style: 'destructive', onPress: undoNow },
    ]);
  }, [info, keep, t, undoNow]);

  return { info, undo, undoNow };
}
