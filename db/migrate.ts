import Constants from 'expo-constants';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import migrations from '@/drizzle/migrations';
import { deviceLanguage } from '@/lib/i18n/language';

import { getDb } from './client';
import { ensureDefaults } from './repositories/defaults';
import { ensureSettings, settleChangelogSeen, settleReminderPrompt, updateSettings } from './repositories/settings';
import { tidyStandards } from './repositories/standards';

/**
 * Runs all pending Drizzle migrations, then guarantees the settings singleton and the default
 * moods and groups exist, named in the app's language and each only once. Called once at app start before any screen renders.
 */
export async function runMigrations(): Promise<void> {
  const db = getDb();
  await migrate(db, migrations);
  // Before the settings store loads, so the first start names moods and groups in the device's language.
  // Stored right away, so the choice stays put when the device language changes later.
  // One transaction: an app killed halfway through the first start never keeps half the defaults.
  db.transaction((tx) => {
    let language = ensureSettings(tx).language;
    if (!language) {
      language = deviceLanguage();
      updateSettings(tx, { language });
    }
    ensureDefaults(tx, language);
    // Standard moods, groups and activities in the app's language and each only once, also for
    // journals set up in another language or merged with a backup from one (before this existed).
    tidyStandards(tx, language);
    settleReminderPrompt(tx);
    settleChangelogSeen(tx, Constants.expoConfig?.version);
  });
}
