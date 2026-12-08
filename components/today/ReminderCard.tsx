import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { useTurnOnReminder } from '@/components/reminders/ReminderPrompt';
import { AppText, Button, Card } from '@/components/ui';
import { getDb } from '@/db';
import { countEntryDays } from '@/db/repositories/entries';
import { notificationsAvailable, shouldOfferReminderCard } from '@/lib/notifications';
import { PROMPT_DEFAULT_TIME } from '@/lib/notifications/prompt';
import { useQuery } from '@/lib/store/dataVersion';
import { useOverlayStore } from '@/lib/store/overlays';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { spacing, useTheme } from '@/lib/theme';

/**
 * The second and last offer of the evening reminder, for whoever said "Später" to the sheet after
 * the first entry and has kept writing for a few days (`shouldOfferReminderCard`). A quiet card on
 * "Heute", never a popup, with the time already set. "Erinnern" asks for the permission, "Nicht
 * jetzt" puts it away; after either it never comes again. It waits while a sheet, a celebration or
 * the star message is up, so nothing stacks.
 */
export function ReminderCard() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const settings = useSettingsStore((s) => s.settings);
  const update = useSettingsStore((s) => s.update);
  const busy = useOverlayStore((s) => s.waiting.length > 0 || s.celebration !== null);
  const entryDays = useQuery(() => countEntryDays(getDb()), []);
  const turnOn = useTurnOnReminder();
  const [asking, setAsking] = useState(false);

  if (settings === null || busy) return null;
  const show = shouldOfferReminderCard({
    available: notificationsAvailable(),
    reminderEnabled: settings.reminder_enabled,
    promptDone: settings.reminder_prompt_done,
    cardDone: settings.reminder_card_done,
    entryDays,
  });
  if (!show) return null;

  const time = settings.reminder_time || PROMPT_DEFAULT_TIME;
  const remind = () => {
    if (asking) return;
    setAsking(true);
    void turnOn(time).then((granted) => {
      setAsking(false);
      if (!granted) Alert.alert(t('reminderPrompt.title'), t('reminderPrompt.denied'));
    });
  };

  return (
    <Card tone="muted">
      <View style={styles.head}>
        <Ionicons name="notifications-outline" size={20} color={colors.accent} />
        <View style={styles.text}>
          <AppText variant="label">{t('reminderCard.title', { count: entryDays })}</AppText>
          <AppText variant="caption" muted>
            {t('reminderCard.body', { time })}
          </AppText>
        </View>
      </View>
      <View style={styles.actions}>
        <Button label={t('reminderPrompt.remind')} accessibilityHint={t('reminderPrompt.remindHint')} variant="secondary" disabled={asking} onPress={remind} />
        <Button label={t('reminderCard.later')} accessibilityHint={t('reminderCard.laterHint')} variant="ghost" disabled={asking} onPress={() => update({ reminder_card_done: true })} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  text: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
