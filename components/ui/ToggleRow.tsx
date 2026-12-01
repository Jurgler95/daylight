import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { haptics } from '@/lib/haptics';
import { TOUCH_TARGET, spacing, useTheme } from '@/lib/theme';

import { AppText } from './AppText';

interface Props {
  label: string;
  hint?: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}

/**
 * The whole row flips the switch, not only the small thumb at its end: the label is the bigger
 * target. Screen readers still find the switch on its own, with label and hint.
 */
export function ToggleRow({ label, hint, value, disabled, onChange }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptics.tick();
        onChange(!value);
      }}
      disabled={disabled}
      accessible={false}
      importantForAccessibility="no"
      style={({ pressed }) => [styles.row, { opacity: pressed && !disabled ? 0.7 : 1 }]}
    >
      <View style={styles.text}>
        <AppText>{label}</AppText>
        {hint ? (
          <AppText variant="caption" muted>
            {hint}
          </AppText>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={label}
        accessibilityHint={hint}
        trackColor={{ true: colors.accent, false: colors.surfaceMuted }}
        thumbColor={colors.switchThumb}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: TOUCH_TARGET + 4 },
  text: { flex: 1, gap: 2 },
});
