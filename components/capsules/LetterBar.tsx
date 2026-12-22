import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, PageGround } from '@/components/ui';
import { spacing, TOUCH_TARGET, useTheme } from '@/lib/theme';

/** Height of the bar at the top of a letter, the status bar included. */
export function useBarHeight(): number {
  return useSafeAreaInsets().top + spacing.sm + TOUCH_TARGET + spacing.md;
}

/** The page a letter is written and read on: the same ground as every `Screen`. */
export function LetterGround() {
  const { colors } = useTheme();
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]} pointerEvents="none">
      <PageGround />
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
  button: { width: TOUCH_TARGET, height: TOUCH_TARGET, borderRadius: TOUCH_TARGET / 2, alignItems: 'center', justifyContent: 'center' },
  bar: { justifyContent: 'center', paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
