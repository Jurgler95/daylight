import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { LastMoodError, MoodTakenError, NameTakenError } from '@/db/types';
import { mutate } from '@/lib/store/dataVersion';

/**
 * Runs a write from the management screens and turns the expected refusals into a message:
 * a taken name (the way out is merging), a mood that another one of its level already stands for,
 * and archiving the last mood. Returns whether it worked.
 */
export function useManageWrite(): (write: () => void) => boolean {
  return useRefusals(mutate);
}

/** The same messages for a check that writes nothing, so no screen reads again. */
export function useManageCheck(): (check: () => void) => boolean {
  return useRefusals((check) => check());
}

function useRefusals(run: (action: () => void) => void): (action: () => void) => boolean {
  const { t } = useTranslation();
  return (action) => {
    try {
      run(action);
      return true;
    } catch (error) {
      if (error instanceof NameTakenError) Alert.alert(t('manage.nameTaken', { name: error.taken }), t('manage.nameTakenHint'));
      else if (error instanceof MoodTakenError) Alert.alert(t('manage.moodTaken', { name: error.taken, level: error.level }), t('manage.moodTakenHint'));
      else if (error instanceof LastMoodError) Alert.alert(t('manage.lastMood'));
      else Alert.alert(t('common.error'), error instanceof Error ? error.message : String(error));
      return false;
    }
  };
}
