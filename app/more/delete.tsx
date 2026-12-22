import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, TextInput } from 'react-native';

import { AppText, Button, Card, Screen } from '@/components/ui';
import { dropDatabaseFile, getDb, runMigrations } from '@/db';
import { listCapsuleHeads } from '@/db/repositories/capsules';
import { removeAllCapsuleDrafts } from '@/lib/capsules/draft';
import { capsuleDraftStorage } from '@/lib/capsules/draftFile';
import { capsuleReminderKey, capsuleState } from '@/lib/capsules/rules';
import { today } from '@/lib/dates';
import { fileDraftStorage } from '@/lib/entry/draftFile';
import { removeAllSavedDrafts } from '@/lib/entry/savedDrafts';
import { deleteCachedCopies } from '@/lib/export/files';
import { removeImportUndo } from '@/lib/export/undo';
import { fileUndoStorage } from '@/lib/export/undoFile';
import { revokeAccess } from '@/lib/health/client';
import { cancelAll, dismissReminders } from '@/lib/notifications';
import { resetTomorrow } from '@/lib/outlook/useGoodTomorrow';
import { resetBacktest } from '@/lib/outlook/useOutlook';
import { deleteAllPhotoFiles } from '@/lib/photos/fileStore';
import { mutate } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { MAX_FONT_SCALE, TOUCH_TARGET, radius, spacing, useTheme } from '@/lib/theme';

/** Takes "Post von dir" off the screen, `cancelAll` only stops what is still to come. Afterwards nobody knows the letters any more. */
async function dismissCapsuleReminders(): Promise<void> {
  try {
    const now = today();
    await dismissReminders(listCapsuleHeads(getDb()).filter((capsule) => capsuleState(capsule, now) === 'due').map((capsule) => capsuleReminderKey(capsule.id)));
  } catch {
    // Must not stand in the way of deleting.
  }
}

/** Deletes the database file itself and migrates a fresh one, after the word is typed. */
export default function DeleteDataScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const load = useSettingsStore((s) => s.load);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const word = t('settings.deleteWord');
  const confirmed = typed.trim().toUpperCase() === word;

  const run = async () => {
    setBusy(true);
    try {
      // First: the journal as it was before the last import is a whole copy of it. If it will not go,
      // nothing else is deleted and the error says so, instead of "deleted" with a copy left behind.
      removeImportUndo(fileUndoStorage);
      // The settings that switched the reminder on are about to go; so are its scheduled dates.
      await cancelAll().catch(() => undefined);
      await dismissCapsuleReminders();
      // Nothing is left that Health Connect access would be for.
      await revokeAccess().catch(() => undefined);
      dropDatabaseFile();
      deleteAllPhotoFiles();
      removeAllSavedDrafts(fileDraftStorage);
      removeAllCapsuleDrafts(capsuleDraftStorage);
      deleteCachedCopies();
      // Outlook results computed from the old diary, in memory and on disk. Running computations
      // stop too, so none of them writes an old result back while the new database is set up.
      resetBacktest();
      resetTomorrow();
      await runMigrations();
      mutate(() => load());
      router.back();
      Alert.alert(t('settings.deleted'));
    } catch (error) {
      Alert.alert(t('common.error'), error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen back title={t('settings.deleteAll')} backLabel={t('common.back')}>
      <Card>
        <AppText>{t('settings.deleteBody')}</AppText>
        <AppText muted>{t('settings.deleteBackupHint')}</AppText>
      </Card>
      <Card>
        <AppText variant="label">{t('settings.deleteConfirm', { word })}</AppText>
        <TextInput
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          value={typed}
          onChangeText={setTyped}
          autoCapitalize="characters"
          autoCorrect={false}
          accessibilityLabel={t('settings.deleteConfirm', { word })}
          placeholder={word}
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { backgroundColor: colors.surfaceMuted, color: colors.text }]}
        />
        <Button label={t('settings.deleteAll')} disabled={!confirmed || busy} onPress={() => void run()} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: TOUCH_TARGET, borderRadius: radius.sm, paddingHorizontal: spacing.lg, fontSize: 16 },
});
