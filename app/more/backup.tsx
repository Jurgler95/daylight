import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { AppText, Card, ListRow, Screen } from '@/components/ui';
import { formatLong, toDateString, toTimeString } from '@/lib/dates';
import { AUTO_BACKUP_KEEP, classifyAutoBackupError, folderLabel, hasAutoBackups } from '@/lib/export/auto';
import { pickBackupFolder, storageFolder } from '@/lib/export/autoFolder';
import { exportErrorMessage } from '@/lib/export/files';
import { autoBackupNow } from '@/lib/export/useAutoBackup';
import { useDataTransfer, useManualBackup } from '@/lib/export/useDataTransfer';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { useTheme } from '@/lib/theme';

/**
 * "Automatische Sicherung": one folder picked once, written by the app on start and after changes,
 * one file per day (`lib/export/auto.ts`). Shows when it last worked and why it did not.
 */
export default function AutoBackupScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const settings = useSettingsStore((s) => s.settings);
  const update = useSettingsStore((s) => s.update);
  const { saveJson } = useDataTransfer();
  const manualBackup = useManualBackup((s) => s.running);
  // A large backup with photos takes a while now that it runs in slices; the row says so meanwhile.
  const [running, setRunning] = useState(false);
  if (!settings) return null;

  const dir = settings.auto_backup_dir;
  const lastAt = settings.auto_backup_at ? new Date(settings.auto_backup_at) : null;
  const lastLabel =
    lastAt && !Number.isNaN(lastAt.getTime())
      ? t('autoBackup.lastAt', { date: formatLong(toDateString(lastAt)), time: toTimeString(lastAt) })
      : t('autoBackup.lastNever');
  const describe = (message: string) => {
    const kind = classifyAutoBackupError(message);
    return kind === 'folder' ? t('autoBackup.errorFolder') : kind === 'space' ? t('autoBackup.errorSpace') : t('autoBackup.errorOther', { message });
  };
  const error = settings.auto_backup_error;

  const report = async (run: ReturnType<typeof autoBackupNow>) => {
    setRunning(true);
    const result = await run.finally(() => setRunning(false));
    if (result === 'written') Alert.alert(t('autoBackup.done'));
    // The run has just refreshed the settings, so the store holds its error.
    else if (result === 'failed') Alert.alert(t('autoBackup.failed'), describe(useSettingsStore.getState().settings?.auto_backup_error ?? ''));
  };

  const use = (uri: string) => {
    // A new folder starts fresh: the first backup goes there right away, whatever was written today.
    update({ auto_backup_dir: uri, auto_backup_error: null, auto_backup_hash: null, auto_backup_tried_at: null });
    void report(autoBackupNow(true));
  };

  const choose = async () => {
    let uri: string | null;
    try {
      uri = await pickBackupFolder();
    } catch (failure) {
      Alert.alert(t('common.error'), exportErrorMessage(failure, t));
      return;
    }
    if (!uri) return;
    // Backups already there may be the journal from the old phone: then the import comes first.
    if (uri !== dir && hasAutoBackups(storageFolder(uri))) {
      Alert.alert(t('autoBackup.existingTitle'), t('autoBackup.existingBody'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('autoBackup.existingUse'), onPress: () => use(uri) },
      ]);
      return;
    }
    use(uri);
  };

  const turnOff = () => {
    Alert.alert(t('autoBackup.offTitle'), t('autoBackup.offBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('autoBackup.off'),
        style: 'destructive',
        onPress: () => update({ auto_backup_dir: null, auto_backup_at: null, auto_backup_tried_at: null, auto_backup_error: null, auto_backup_hash: null }),
      },
    ]);
  };

  const saveOnce = () => {
    saveJson().catch((failure: unknown) => Alert.alert(t('common.error'), exportErrorMessage(failure, t)));
  };

  return (
    <Screen back title={t('autoBackup.title')} backLabel={t('common.back')}>
      <Card>
        <AppText variant="caption" muted>
          {t('autoBackup.folder')}
        </AppText>
        <AppText>{dir ? folderLabel(dir) : t('autoBackup.noFolder')}</AppText>
        {dir ? (
          <>
            <AppText muted>{lastLabel}</AppText>
            {error ? <AppText color={colors.danger}>{describe(error)}</AppText> : null}
          </>
        ) : null}
        <ListRow icon="folder-open-outline" label={dir ? t('autoBackup.change') : t('autoBackup.choose')} onPress={() => void choose()} />
        {dir ? (
          <>
            <ListRow
              icon="refresh-outline"
              label={t('backup.now')}
              value={running ? t('autoBackup.running') : undefined}
              onPress={running ? undefined : () => void report(autoBackupNow(true))}
            />
            <ListRow icon="close-circle-outline" label={t('autoBackup.off')} destructive onPress={turnOff} />
          </>
        ) : null}
      </Card>
      <AppText variant="caption" muted>
        {t('autoBackup.howItWorks', { keep: AUTO_BACKUP_KEEP })}
      </AppText>
      <AppText variant="caption" muted>
        {t('autoBackup.restore')}
      </AppText>
      {!dir ? (
        <Card>
          <ListRow
            icon="save-outline"
            label={t('settings.saveJson')}
            value={manualBackup === 'save' ? t('autoBackup.running') : undefined}
            onPress={manualBackup ? undefined : saveOnce}
          />
        </Card>
      ) : null}
    </Screen>
  );
}
