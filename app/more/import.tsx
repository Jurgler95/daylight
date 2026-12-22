import Constants from 'expo-constants';
import { router, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { IssueList } from '@/components/import/IssueList';
import { ActivityMapping, MoodMapping } from '@/components/import/Mapping';
import { AppText, Button, Card, EmptyState, Screen, Segmented, ToggleRow } from '@/components/ui';
import { getDb } from '@/db';
import type { ImportMode } from '@/lib/daylio/apply';
import type { ImportChoices } from '@/lib/daylio/plan';
import { usePendingImport, writePendingPhotos } from '@/lib/export/pending';
import { importWithUndo } from '@/lib/export/importWithUndo';
import { UNDO_MAX_AGE_DAYS } from '@/lib/export/undo';
import { fileUndoStorage, keptPhotoNames } from '@/lib/export/undoFile';
import { useImportUndo } from '@/lib/export/useImportUndo';
import { createdText, lostText, summaryText } from '@/lib/export/summary';
import { useImportPreview } from '@/lib/export/useImportPreview';
import { haptics } from '@/lib/haptics';
import { filePhotoStore } from '@/lib/photos/fileStore';
import { sweepPhotos } from '@/lib/photos/store';
import { mutate } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { radius, spacing, useTheme } from '@/lib/theme';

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
  /** While importing: photos written so far, then the entries being saved. */
  const [progress, setProgress] = useState<{ phase: 'photos' | 'saving'; done: number; total: number } | null>(null);
  const cancelled = useRef(false);
  const preview = useImportPreview(file, choices, mode);
  const { undoNow } = useImportUndo();
  const navigation = useNavigation();
  // Leaving without importing lets go of the file: it is closed and the picker's copy deleted.
  // A running import stops at the next photo; what it wrote by then is swept below.
  useEffect(
    () =>
      navigation.addListener('beforeRemove', () => {
        cancelled.current = true;
        usePendingImport.getState().set(null);
      }),
    [navigation],
  );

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
  // A replace deletes every stored experiment and letter the file does not bring again: said before, not after.
  // A JSON merge has no mapping step, so the card says what it adds besides entries (CSV: the mapping below does).
  const created = file.kind === 'json' && mode === 'merge' ? createdText(t, preview.summary.created) : null;
  const lost = lostText(t, preview.summary);
  const { entries, capsules } = preview.summary;
  const run = async () => {
    setBusy(true);
    cancelled.current = false;
    try {
      // Photos first, one at a time with the screen still drawing: a large backup holds thousands.
      // The import below finds them in place and writes only the entries, in one transaction.
      const complete = await writePendingPhotos(file, filePhotoStore, {
        onProgress: (done, total) => setProgress({ phase: 'photos', done, total }),
        cancelled: () => cancelled.current,
      });
      if (!complete) {
        sweepPhotos(getDb(), filePhotoStore, keptPhotoNames());
        return;
      }
      setProgress({ phase: 'saving', done: 0, total: 0 });
      // Long enough for the line above to be drawn before the transaction holds the thread.
      await new Promise((resolve) => setTimeout(resolve, 50));
      // Left in that pause: the file is closed already, and the photos written ahead belong to no entry.
      if (cancelled.current) {
        sweepPhotos(getDb(), filePhotoStore, keptPhotoNames());
        return;
      }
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
        // Only letters in the file: "0 entries imported" would read like a failure.
        entries === 0 ? t('capsules.import.done') : t('import.done', { count: added }),
        undoable ? t('importUndo.offer', { days: UNDO_MAX_AGE_DAYS }) : undefined,
        undoable
          ? [
              { text: t('importUndo.now'), style: 'destructive', onPress: undoNow },
              { text: t('importUndo.ok'), style: 'cancel' },
            ]
          : undefined,
      );
    } catch (error) {
      // Photos written before a failure belong to no entry.
      sweepPhotos(getDb(), filePhotoStore, keptPhotoNames());
      const message = error instanceof Error ? error.message : String(error);
      // A full phone shows up as the raw Java text; the photos of a large backup need room.
      Alert.alert(t('import.failed'), /no space left|ENOSPC/i.test(message) ? t('import.noSpace') : message.slice(0, 300));
    } finally {
      setBusy(false);
      setProgress(null);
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
        <Button label={t('import.run')} disabled={blocked || busy || (entries === 0 && capsules === 0)} onPress={confirm} />
        {progress ? <ImportProgress {...progress} /> : null}
      </Card>
    </Screen>
  );
}

/** A thin bar with "12 von 340 Fotos" while the photos are written, then a line while the entries are saved. */
function ImportProgress({ phase, done, total }: { phase: 'photos' | 'saving'; done: number; total: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (phase === 'saving') return <AppText muted>{t('import.progress.saving')}</AppText>;
  if (total === 0) return null;
  const label = t('import.progress.photos', { done, count: total });
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: total, now: done }} style={styles.progress}>
      <View style={[styles.track, { backgroundColor: colors.surface }]}>
        <View style={[styles.fill, { backgroundColor: colors.accent, width: `${Math.round((done / total) * 100)}%` }]} />
      </View>
      <AppText variant="caption" muted>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  progress: { gap: spacing.xs },
  track: { height: 8, borderRadius: radius.sm, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.sm },
});
