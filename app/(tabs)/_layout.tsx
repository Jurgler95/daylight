import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { Fragment, useEffect, type ComponentProps } from 'react';
import { StyleSheet, Text, View, type ColorValue } from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '@/lib/haptics';
import { useSelectedDayStore } from '@/lib/store/selectedDay';
import { useStreaksEnabled } from '@/lib/streak/enabled';
import { useTheme } from '@/lib/theme';

type Icon = keyof typeof Ionicons.glyphMap;

const TABS: { name: string; key: string; icon: Icon; active: Icon }[] = [
  { name: 'index', key: 'today', icon: 'sunny-outline', active: 'sunny' },
  { name: 'calendar', key: 'calendar', icon: 'calendar-outline', active: 'calendar' },
  { name: 'insights', key: 'insights', icon: 'analytics-outline', active: 'analytics' },
  { name: 'achievements', key: 'achievements', icon: 'trophy-outline', active: 'trophy' },
  { name: 'settings', key: 'settings', icon: 'ellipsis-horizontal-circle-outline', active: 'ellipsis-horizontal-circle' },
];

/**
 * Android back walks through the tabs in the order they were visited, like the browser back button.
 * When that history runs out on any tab other than "Heute", back lands on "Heute" first, so the app
 * only closes from the home tab.
 */
const backToHomeRouter: ComponentProps<typeof Tabs>['UNSTABLE_router'] = (original) => ({
  getStateForAction(state, action, options) {
    const result = original.getStateForAction(state, action, options);
    if (result !== null || action.type !== 'GO_BACK') return result;
    const home = state.routes.findIndex((route) => route.name === 'index');
    const homeRoute = state.routes[home];
    if (!homeRoute || home === state.index) return null;
    return { ...state, index: home, history: [{ type: 'route', key: homeRoute.key }] };
  },
});

export default function TabsLayout() {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const streaksOn = useStreaksEnabled();

  return (
    <Tabs
      backBehavior="history"
      UNSTABLE_router={backToHomeRouter}
      // The React Compiler caches formatted dates and numbers by their arguments only, so a language
      // switch would leave them in the old language. The other tabs start over in the new one;
      // "Mehr" stays, it is where the switch was made and keeps its scroll position.
      screenLayout={({ route, children }) => (
        <Fragment key={route.name === 'settings' ? route.name : `${route.name}-${i18n.language}`}>{children}</Fragment>
      )}
      screenOptions={{
        headerShown: false,
        // Tabs out of sight skip the re-render every write triggers and catch up when shown again.
        freezeOnBlur: true,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        // The system navigation bar (Android three-button or gesture pill) sits inside the bottom inset,
        // so the tab bar grows by that inset instead of being covered by it.
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: 0,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          elevation: 12,
          shadowColor: colors.accent,
          shadowOpacity: 0.15,
          shadowRadius: 12,
          height: 68 + insets.bottom,
          paddingTop: 8,
          paddingBottom: insets.bottom,
        },
        // From 768 dp wide (tablets, landscape) the label would move beside the icon, where the 56 dp
        // pill runs under it. Keep the phone layout everywhere.
        tabBarLabelPosition: 'below-icon',
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: t(`tabs.${tab.key}`),
            // With "Serien und Auszeichnungen" off the achievements leave the tab bar; the screen stays registered.
            ...(tab.name === 'achievements' && !streaksOn ? { href: null } : {}),
            // Large system fonts cut the labels to "Calendri…": grow a little, then shrink to fit.
            tabBarLabel: ({ color }) => (
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.3} style={[styles.label, { color }]}>
                {t(`tabs.${tab.key}`)}
              </Text>
            ),
            tabBarIcon: ({ color, focused }) => (
              <TabIcon name={focused ? tab.active : tab.icon} color={color} focused={focused} pill={colors.accentSoft} />
            ),
          }}
          listeners={{
            tabPress: () => {
              haptics.tick();
              // The tab is called "Heute", so tapping it always comes back to today, also after a day was opened from the calendar.
              if (tab.name === 'index') useSelectedDayStore.getState().pick(null);
            },
          }}
        />
      ))}
    </Tabs>
  );
}

/** Sits on a blue pill and gives a bouncy hop when its tab becomes the active one. */
function TabIcon({ name, color, focused, pill }: { name: Icon; color: ColorValue; focused: boolean; pill: string }) {
  const scale = useSharedValue(1);
  useEffect(() => {
    if (focused) scale.value = withSequence(withTiming(1.25, { duration: 90 }), withSpring(1, { damping: 6, stiffness: 260 }));
  }, [focused, scale]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <View style={[styles.pill, focused && { backgroundColor: pill }]}>
      <Animated.View style={animated}>
        <Ionicons name={name} size={24} color={color} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { width: 56, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11, fontWeight: '700', paddingHorizontal: 2 },
});
