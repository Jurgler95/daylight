import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { router, usePathname } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, SlideInDown, SlideOutDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button } from '@/components/ui';
import { releasesSince, whatsNewPoints } from '@/lib/changelog/whatsNew';
import { currentLanguage } from '@/lib/i18n/language';
import { PROMPT_PATH } from '@/lib/notifications/prompt';
import { useOverlaySlot } from '@/lib/store/overlays';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { radius, spacing, useTheme, withAlpha } from '@/lib/theme';

/** Wait a moment after "Heute" appears, like the reminder sheet. */
const PROMPT_DELAY_MS = 600;

/**
 * After an update, once: the one to three most important changes since the version last seen, with
 * a way into the full changelog. Only on "Heute" and never over the lock screen; after the reminder
 * sheet and before the streak celebration and the stars.
 */
export function WhatsNewPrompt() {
  const current = Constants.expoConfig?.version;
  const seen = useSettingsStore((s) => s.settings?.changelog_seen ?? null);
  const update = useSettingsStore((s) => s.update);
  const pathname = usePathname();
  const language = currentLanguage();
  const points = useMemo(
    () => (current && seen && seen !== current ? whatsNewPoints(releasesSince(seen, current), language) : []),
    [current, seen, language],
  );
  const behind = !!current && !!seen && seen !== current;
  const [open, setOpen] = useState(false);
  const mine = useOverlaySlot('whatsNew', (behind && points.length > 0 && pathname === PROMPT_PATH) || open);

  // A version with nothing to tell (a downgrade, a build without its own entry) is noted quietly.
  useEffect(() => {
    if (behind && points.length === 0 && current) update({ changelog_seen: current });
  }, [behind, points.length, current, update]);

  useEffect(() => {
    if (!mine || open) return;
    const timeout = setTimeout(() => setOpen(true), PROMPT_DELAY_MS);
    return () => clearTimeout(timeout);
  }, [mine, open]);

  if (!mine || !open || !current) return null;

  const close = (showAll: boolean) => {
    update({ changelog_seen: current });
    setOpen(false);
    if (showAll) router.push('/more/changelog');
  };

  return <Sheet version={current} points={points} close={close} />;
}

function Sheet({ version, points, close }: { version: string; points: string[]; close: (showAll: boolean) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  // The Android back button answers like "OK".
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      close(false);
      return true;
    });
    return () => back.remove();
  }, [close]);

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeIn.duration(200)}
      exiting={reduceMotion ? undefined : FadeOut.duration(160)}
      style={[StyleSheet.absoluteFill, styles.backdrop, { backgroundColor: withAlpha(colors.scrim, 0.45) }]}
      accessibilityViewIsModal
    >
      <Animated.View
        entering={reduceMotion ? undefined : SlideInDown.duration(260).easing(Easing.out(Easing.cubic))}
        exiting={reduceMotion ? undefined : SlideOutDown.duration(160)}
        style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + spacing.xl }]}
      >
        <View style={[styles.icon, { backgroundColor: colors.accentSoft }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Ionicons name="sparkles-outline" size={28} color={colors.accent} />
        </View>
        <AppText variant="headline" accessibilityRole="header">
          {t('whatsNew.title', { version })}
        </AppText>
        {points.map((point) => (
          <View key={point} style={styles.bullet}>
            <AppText muted>{'•'}</AppText>
            <AppText style={styles.text}>{point}</AppText>
          </View>
        ))}
        <View style={styles.actions}>
          <Button label={t('whatsNew.all')} variant="secondary" onPress={() => close(true)} style={styles.action} />
          <Button label={t('whatsNew.ok')} onPress={() => close(false)} style={styles.action} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: { justifyContent: 'flex-end' },
  sheet: {
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    elevation: 18,
  },
  icon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  bullet: { flexDirection: 'row', gap: spacing.sm },
  text: { flex: 1 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  action: { flex: 1 },
});
