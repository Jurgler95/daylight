import { Stack, router, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { StarToast } from '@/components/achievements/StarToast';
import { WhatsNewPrompt } from '@/components/changelog/WhatsNewPrompt';
import { DraftPrompt } from '@/components/entry/DraftPrompt';
import { HealthSyncIndicator } from '@/components/health/HealthSyncIndicator';
import { LockScreen } from '@/components/lock/LockScreen';
import { ReminderPrompt } from '@/components/reminders/ReminderPrompt';
import { StreakCelebration } from '@/components/streak/StreakCelebration';
import { AppText, Button, LogoBackdrop } from '@/components/ui';
import { useOpenCounter } from '@/lib/achievements/useOpenCounter';
import { today } from '@/lib/dates';
import { useAutoBackup } from '@/lib/export/useAutoBackup';
import { useHealthSync } from '@/lib/health/useHealthSync';
import { linkPath, navigatorGone, navigatorReady } from '@/lib/links/earlyLink';
import { useAppLock } from '@/lib/lock';
import { useReminderSync } from '@/lib/notifications';
import { DesignProvider } from '@/lib/seasons/useDesign';
import { useLauncherIcon } from '@/lib/seasons/useLauncherIcon';
import { spacing, useTheme } from '@/lib/theme';
import { ThemeProvider } from '@/lib/theme/ThemeProvider';
import { useAppBootstrap } from '@/lib/useAppBootstrap';
import { useWidgetSync } from '@/lib/widget/useWidgetSync';

import '@/lib/i18n';

void SplashScreen.preventAutoHideAsync();

/**
 * Longest the splash screen waits for the first screen to lay out, so a screen that never reports
 * its layout can never keep the app hidden.
 */
const SPLASH_FALLBACK_MS = 3000;

let splashHidden = false;
/** Hides the splash screen once; later calls do nothing. */
function hideSplash() {
  if (splashHidden) return;
  splashHidden = true;
  SplashScreen.hide();
}

/**
 * Hides the splash screen one frame after the first screen has laid out, so it gives way to the
 * finished screen and never to an empty page while the navigator is still being drawn.
 */
function hideSplashAfterLayout() {
  requestAnimationFrame(hideSplash);
}

/**
 * The tabs lie under every screen reached by a link, so a tap on a reminder that opens the editor
 * on a cold start still leads back to "Heute".
 */
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <KeyboardProvider>
          {/* Light or dark from "Mehr" › "Design" › "Erscheinungsbild" and the device; before the settings load, the device's. */}
          <ThemeProvider>
            <Root />
          </ThemeProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Keeps the splash screen up until the database is migrated, the settings are loaded and the first
 * screen has laid out (`hideSplashAfterLayout` in `AppShell`). The error screen hides it at once.
 */
function Root() {
  const bootstrap = useAppBootstrap();
  const { colors, scheme } = useTheme();
  const { t } = useTranslation();

  useEffect(() => {
    if (bootstrap.state === 'error') hideSplash();
    if (bootstrap.state !== 'ready') return;
    const fallback = setTimeout(hideSplash, SPLASH_FALLBACK_MS);
    return () => clearTimeout(fallback);
  }, [bootstrap.state]);

  if (bootstrap.state === 'loading') return null;

  if (bootstrap.state === 'error') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <LogoBackdrop />
        <AppText variant="headline">{t('common.error')}</AppText>
        <AppText muted>{bootstrap.error.message}</AppText>
        <Button label={t('common.retry')} onPress={bootstrap.retry} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <AppShell />
    </>
  );
}

/**
 * Everything that needs a migrated database and loaded settings lives below this component.
 * The lock screen lies over the navigator instead of replacing it: an entry being written when the
 * phone went to sleep is still there after unlocking. Underneath, nothing is reachable for touch or
 * the screen reader, and FLAG_SECURE keeps it out of the recents preview. Today's seasonal design
 * is worked out once here for every screen (`DesignProvider`).
 */
function AppShell() {
  const { colors } = useTheme();
  const { locked } = useAppLock();

  // The navigator stands: a link tapped while the app was loading opens now.
  useEffect(() => {
    const { link, token } = navigatorReady();
    if (link) router.navigate(linkPath(link) as Href);
    return () => navigatorGone(token);
  }, []);

  return (
    <DesignProvider>
      <ReminderSync />
      <OpenCounter />
      <HealthSync />
      <LauncherIcon />
      <WidgetSync />
      <AutoBackup />
      {/* A draft Android ended the app over, offered once after unlocking. */}
      <DraftPrompt />
      <View style={styles.flex} onLayout={hideSplashAfterLayout} importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={locked}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="(tabs)" />
          {/* One open editor per day: a reminder's link for another day opens on top and keeps the draft below,
              one for the same day comes back to the draft that is open. Once that is saved the screen is
              gone, so the next new entry of the day starts in a fresh editor. */}
          <Stack.Screen name="entry/new" options={{ presentation: 'modal' }} dangerouslySingular={(_, params) => (typeof params.date === 'string' ? params.date : today())} />
          <Stack.Screen name="entry/[id]" options={{ presentation: 'modal' }} />
          {/* Leaves the daylight palette from beginning to end: setting a turning point happens at dawn. */}
          <Stack.Screen name="turning/new" options={{ presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: '#0B1433' } }} />
          {/* Letters to oneself: written and read on an ordinary page, sealed and opened in the open sky. */}
          <Stack.Screen name="capsule/new" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
          <Stack.Screen name="capsule/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
          <Stack.Screen name="photo/[name]" options={{ presentation: 'fullScreenModal', contentStyle: { backgroundColor: '#000000' } }} />
        </Stack>
      </View>
      {locked ? (
        <View style={StyleSheet.absoluteFill}>
          <LockScreen />
        </View>
      ) : (
        <>
          <HealthSyncIndicator />
          {/* One at a time, by priority (`lib/store/overlays.ts`): the reminder start sheet, then the
              changes after an update, then the streak celebration, then the stars. */}
          <ReminderPrompt />
          <WhatsNewPrompt />
          <StreakCelebration />
          <StarToast />
        </>
      )}
    </DesignProvider>
  );
}

/**
 * Its own component because it re-renders on every write; inside `AppShell` that would re-render
 * the whole navigator, and every screen in it, on each tap (Zyklus).
 */
function ReminderSync() {
  useReminderSync();
  return null;
}

/** Counts openings for the achievements; its own component so the count never re-renders the navigator. */
function OpenCounter() {
  useOpenCounter();
  return null;
}

/** Its own component for the same reason as `ReminderSync`. */
function HealthSync() {
  useHealthSync();
  return null;
}

/** Follows the seasonal design on the home screen; its own component for the same reason as `ReminderSync`. */
function LauncherIcon() {
  useLauncherIcon();
  return null;
}

/** Keeps the mood widget on the home screen up to date; its own component for the same reason as `ReminderSync`. */
function WidgetSync() {
  useWidgetSync();
  return null;
}

/** Writes the automatic backup on start and after changes; its own component for the same reason as `ReminderSync`. */
function AutoBackup() {
  useAutoBackup();
  return null;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl },
});
