import { Ionicons } from '@expo/vector-icons';
import { useState, type PropsWithChildren } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { TOUCH_TARGET, spacing, useTheme } from '@/lib/theme';

/** The rest of a card behind "Mehr zeigen": usual ranges, explanations, the latest days. */
export function MoreSection({ children }: PropsWithChildren) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const label = t(open ? 'insights.sleep.less' : 'insights.sleep.more');
  return (
    <View style={styles.more}>
      <Pressable
        onPress={() => setOpen((value) => !value)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={label}
        hitSlop={8}
        style={styles.toggle}
      >
        <AppText variant="label" color={colors.accent}>
          {label}
        </AppText>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.accent} />
      </Pressable>
      {open ? <View style={styles.content}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  more: { gap: spacing.sm },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: TOUCH_TARGET, alignSelf: 'flex-start' },
  content: { gap: spacing.sm },
});
