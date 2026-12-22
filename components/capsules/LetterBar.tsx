import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, LogoBackdrop, SeasonScatter } from '@/components/ui';
import { useAppearance } from '@/lib/seasons/useDesign';
import { spacing, TOUCH_TARGET, useTheme, withAlpha } from '@/lib/theme';

/** Height of the bar at the top of a letter, the status bar included. */
export function useBarHeight(): number {
  return useSafeAreaInsets().top + spacing.sm + TOUCH_TARGET + spacing.md;
}

/** The page a letter is written and read on: the same ground as every `Screen`. */
export function LetterGround() {
  const { colors } = useTheme();
  const glow = useAppearance()?.glow ?? colors.glow;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]} pointerEvents="none">
      <LinearGradient colors={[glow, withAlpha(glow, 0)]} style={styles.glow} />
      <LogoBackdrop />
      <SeasonScatter />
    </View>
  );
}

/** Round button at the top of a letter, as in the entry editor. */
export function RoundButton({ icon, label, onPress }: { icon: 'close' | 'trash-outline'; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={spacing.xs}
      style={({ pressed }) => [styles.button, { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.6 : 1 }]}
    >
      <Ionicons name={icon} size={icon === 'close' ? 22 : 20} color={colors.text} />
    </Pressable>
  );
}

/** What the page scrolls away under: its title between the buttons, which the screen lays on top. */
export function LetterBar({ title, buttons = 1 }: { title: string; buttons?: 1 | 2 }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const height = useBarHeight();
  const room = TOUCH_TARGET + spacing.md;
  return (
    <View
      style={[
        styles.bar,
        { height, paddingTop: insets.top + spacing.sm, paddingLeft: spacing.lg + room, paddingRight: spacing.lg + (buttons === 2 ? room : 0), borderBottomColor: colors.border },
      ]}
    >
      <AppText variant="headline" accessibilityRole="header" numberOfLines={1}>
        {title}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: 360 },
  button: { width: TOUCH_TARGET, height: TOUCH_TARGET, borderRadius: TOUCH_TARGET / 2, alignItems: 'center', justifyContent: 'center' },
  bar: { justifyContent: 'center', paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
