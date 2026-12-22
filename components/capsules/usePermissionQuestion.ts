import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { notificationsAvailable, requestCapsulePermission, useNotificationPermission } from '@/lib/notifications';

/**
 * Whether to be told when a letter is there, asked only while the permission is missing. "Nein" holds
 * as long as the screen is open; only "Ja, bitte" brings up the system's dialog. `state` is null when
 * there is nothing to ask or say.
 */
export function usePermissionQuestion() {
  const { t } = useTranslation();
  const missing = useNotificationPermission((s) => s.granted === false);
  const [answer, setAnswer] = useState<'asking' | 'granted' | 'denied' | 'no' | null>(null);
  const hidden = !notificationsAvailable() || answer === 'no' || (answer === null && !missing);
  return {
    state: hidden ? null : (answer ?? 'open'),
    yes: () => {
      setAnswer('asking');
      void requestCapsulePermission(t('capsules.notify.channel')).then(setAnswer);
    },
    no: () => setAnswer('no'),
  };
}
