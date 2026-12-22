import type { AccessibilityRole, ViewStyle } from 'react-native';
import { StyleSheet } from 'react-native';

import { AppText, PressableScale } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import { radius, spacing } from '@/lib/theme';

import { CHIP_FILL, usePost } from './post';

interface Props {
  label: string;
  onPress: () => void;
  /** `quiet` for the second choice next to a brass one. */
  tone?: 'brass' | 'quiet';
  disabled?: boolean;
  accessibilityRole?: AccessibilityRole;
  accessibilityHint?: string;
  style?: ViewStyle;
}

/** A button straight on the desk. The one of `components/ui` takes its colours from the theme. */
export function DeskButton({ label, onPress, tone = 'brass', disabled, accessibilityRole = 'button', accessibilityHint, style }: Props) {
  const post = usePost();
  const brass = tone === 'brass';
  return (
    <PressableScale
      disabled={disabled}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      style={[styles.button, brass ? { backgroundColor: post.brass, borderColor: post.brass } : { backgroundColor: CHIP_FILL, borderColor: post.chipLine }, style]}
    >
      <AppText variant="label" color={brass ? post.onBrass : post.onDesk} style={styles.label}>
        {label}
      </AppText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 48, paddingHorizontal: spacing.xl, paddingVertical: spacing.sm, borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 16, lineHeight: 22, textAlign: 'center' },
});
