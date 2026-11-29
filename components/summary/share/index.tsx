import { Ionicons } from '@expo/vector-icons';
import { createContext, memo, use } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import { haptics } from '@/lib/haptics';
import type { BlockSection, SummaryDay } from '@/lib/summary';
import type { ShareTarget } from '@/lib/summary/share';
import { TOUCH_TARGET, useTheme } from '@/lib/theme';

export type { ShareTarget };

/** Opens the preview of a story card; `SummaryShareProvider` gives it on the summary screen. */
export const SummaryShare = createContext<((target: ShareTarget) => void) | null>(null);

interface Props {
  /** A section, a day, or neither for the end of the summary. */
  section?: BlockSection;
  day?: SummaryDay;
}

/**
 * The share button of a section, a day or the end of the summary (E4, E11), empty where no
 * `SummaryShare` is provided. Plain props, so `memo` keeps it as long as its section or day stays.
 */
export const ShareButton = memo(function ShareButton({ section, day }: Props) {
  const open = use(SummaryShare);
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (!open) return null;
  const target: ShareTarget = day ? { kind: 'day', day } : section ? { kind: 'section', section } : { kind: 'closing' };
  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        open(target);
      }}
      accessibilityRole="button"
      accessibilityLabel={t('summary.share.button')}
      hitSlop={4}
      style={({ pressed }) => [styles.button, { opacity: pressed ? 0.6 : 1 }]}
    >
      <Ionicons name="share-social-outline" size={20} color={colors.textMuted} />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  button: { width: TOUCH_TARGET, height: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
});
