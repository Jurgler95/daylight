import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptics } from '@/lib/haptics';
import { TOUCH_TARGET, radius, spacing, useTheme } from '@/lib/theme';

import { AppText } from './AppText';

interface Props {
  label: string;
  value: number | null;
  /** Shown when the value is null, e.g. "Automatisch". */
  emptyLabel?: string;
  unit?: string;
  min: number;
  max: number;
  onChange: (value: number | null) => void;
}

/**
 * Plus/minus row. Stepping below `min` clears the value when an empty label is given.
 * For a screen reader the row is one adjustable element: swipe up or down to change it.
 */
export function StepperRow({ label, value, emptyLabel, unit, min, max, onChange }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  const canStep = (delta: number) => {
    if (value === null) return true;
    const next = value + delta;
    return (next >= min && next <= max) || !!emptyLabel;
  };
  const step = (delta: number) => {
    if (!canStep(delta)) return;
    haptics.tick();
    if (value === null) return onChange(clamp(delta > 0 ? min : max));
    const next = value + delta;
    if (next < min || next > max) return onChange(null);
    onChange(next);
  };
  const display = value === null ? (emptyLabel ?? '-') : unit ? `${value} ${unit}` : String(value);
  const canDown = canStep(-1);
  const canUp = canStep(1);

  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: display }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => step(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      <AppText style={styles.label}>{label}</AppText>
      <View style={[styles.controls, { backgroundColor: colors.surfaceMuted }]}>
        <Pressable
          onPress={() => step(-1)}
          disabled={!canDown}
          accessibilityRole="button"
          accessibilityLabel={t('common.decrease', { label })}
          accessibilityState={{ disabled: !canDown }}
          style={({ pressed }) => [styles.button, { opacity: !canDown ? 0.3 : pressed ? 0.6 : 1 }]}
        >
          <Ionicons name="remove" size={20} color={colors.text} />
        </Pressable>
        <AppText variant="label" style={styles.value}>
          {display}
        </AppText>
        <Pressable
          onPress={() => step(1)}
          disabled={!canUp}
          accessibilityRole="button"
          accessibilityLabel={t('common.increase', { label })}
          accessibilityState={{ disabled: !canUp }}
          style={({ pressed }) => [styles.button, { opacity: !canUp ? 0.3 : pressed ? 0.6 : 1 }]}
        >
          <Ionicons name="add" size={20} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: TOUCH_TARGET + 4 },
  label: { flex: 1 },
  controls: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill },
  button: { width: TOUCH_TARGET, height: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  value: { minWidth: 76, textAlign: 'center' },
});
