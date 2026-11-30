import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { IssueList } from '@/components/import/IssueList';
import { ActivityMapping, MoodMapping } from '@/components/import/Mapping';
import { AppText, Button, Card, EmptyState, Screen, Segmented, ToggleRow } from '@/components/ui';
import { getDb } from '@/db';
import type { ImportMode } from '@/lib/daylio/apply';
import type { ImportChoices } from '@/lib/daylio/plan';
import { usePendingImport } from '@/lib/export/pending';
import { importWithUndo } from '@/lib/export/importWithUndo';
import { UNDO_MAX_AGE_DAYS } from '@/lib/export/undo';
import { fileUndoStorage, keptPhotoNames } from '@/lib/export/undoFile';
import { useImportUndo } from '@/lib/export/useImportUndo';
import { createdText, summaryText } from '@/lib/export/summary';
import { useImportPreview } from '@/lib/export/useImportPreview';
import { haptics } from '@/lib/haptics';
import { filePhotoStore } from '@/lib/photos/fileStore';
import { mutate } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { useTheme } from '@/lib/theme';

/** Preview, mapping and confirmation. Nothing is written before "Importieren". */
export default function ImportScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const file = usePendingImport((s) => s.file);
  const setFile = usePendingImport((s) => s.set);
  const reloadSettings = useSettingsStore((s) => s.load);
  const [mode, setMode] = useState<ImportMode>('merge');
  const [choices, setChoices] = useState<ImportChoices>({});
  const [skipErrors, setSkipErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const preview = useImportPreview(file, choices, mode);
  const { undoNow } = useImportUndo();

  if (!file || !preview) {
    return (
      <Screen back title={t('import.title')} backLabel={t('common.back')}>
        <EmptyState icon="document-outline" label={t('import.noFile')} />
      </Screen>
    );
  }

  const blocked = preview.errors.length > 0 && !skipErrors;
  // A Pixels file counts days, not rows.
  const errorKeys = file.kind === 'csv' && file.parsed.unit === 'day' ? 'import.dayError' : 'import.error';
  // A replace deletes every stored experiment the file does not bring again (E16): said before, not after.
  // A JSON merge has no mapping step, so the card says what it adds besides entries (CSV: the mapping below does).
  const created = file.kind === 'json' && mode === 'merge' ? createdText(t, preview.summary.created) : null;
  const lost = preview.summary.experimentsLost > 0 ? t('experiments.import.lost', { count: preview.summary.experimentsLost }) : null;
  const run = () => {
    setBusy(true);
    try {
      const { added, undoable } = mutate(() =>
        importWithUndo(
          getDb(),
          file,
          { mode, choices, skipErrors, store: filePhotoStore, keep: keptPhotoNames() },
          { storage: fileUndoStorage, appVersion: Constants.expoConfig?.version ?? '0.0.0' },
        ),
      );
      reloadSettings();
      haptics.confirm();
      setFile(null);
      router.back();
      Alert.alert(
        t('import.done', { count: added }),
        undoable ? t('importUndo.offer', { days: UNDO_MAX_AGE_DAYS }) : undefined,
        undoable
          ? [
              { text: t('importUndo.now'), style: 'destructive', onPress: undoNow },
              { text: t('importUndo.ok'), style: 'cancel' },
            ]
          : undefined,
      );
    } catch (error) {
      Alert.alert(t('import.failed'), error instanceof Error ? error.message.slice(0, 300) : String(error));
    } finally {
      setBusy(false);
    }
  };
  const confirm = () => {
    if (mode === 'merge') return run();
    Alert.alert(t('import.replaceConfirm'), [t(file.kind === 'csv' ? 'import.replaceWarningCsv' : 'import.replaceWarningJson'), lost].filter(Boolean).join(' '), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('import.replace'), style: 'destructive', onPress: run },
    ]);
  };

  return (
    <Screen back title={t('import.title')} eyebrow={file.name} backLabel={t('common.back')}>
      <Card tone="accent">
        <AppText>{summaryText(t, preview.summary)}</AppText>
        {created ? <AppText variant="caption">{created}</AppText> : null}
      </Card>
      {preview.errors.length > 0 || preview.warnings.length > 0 ? (
        <Card>
          <IssueList
            title={t('import.errorsTitle', { count: preview.errors.length })}
            color={colors.danger}
            lines={preview.errors.map((error) => t(`${errorKeys}.${error.code}`, { line: error.line, value: error.value }))}
          />
          {preview.errors.length > 0 ? <ToggleRow label={t('import.skipErrors')} value={skipErrors} onChange={setSkipErrors} /> : null}
          <IssueList
            title={t('import.warningsTitle', { count: preview.warnings.length })}
            lines={preview.warnings.map((warning) => t(`import.warning.${warning.code}`, { line: warning.line, value: warning.value }))}
          />
        </Card>
      ) : null}
      <MoodMapping
        moods={preview.newMoods}
        onChange={(key, level) => setChoices((c) => ({ ...c, moodLevels: { ...c.moodLevels, [key]: level } }))}
      />
      <ActivityMapping
        activities={preview.newActivities}
        groups={preview.groupNames}
        onChange={(key, group) => setChoices((c) => ({ ...c, activityGroups: { ...c.activityGroups, [key]: group } }))}
      />
      <Card>
        <Segmented
          label={t('import.mode')}
          options={[
            { value: 'merge', label: t('import.merge') },
            { value: 'replace', label: t('import.replace') },
          ]}
          value={mode}
          onChange={setMode}
        />
        {mode === 'replace' ? (
          <AppText variant="caption" color={colors.danger}>
            {t(file.kind === 'csv' ? 'import.replaceWarningCsv' : 'import.replaceWarningJson')}
          </AppText>
        ) : null}
        {mode === 'replace' && lost ? (
          <AppText variant="label" color={colors.danger}>
            {lost}
          </AppText>
        ) : null}
        <Button label={t('import.run')} disabled={blocked || busy || preview.summary.entries === 0} onPress={confirm} />
      </Card>
    </Screen>
  );
}
