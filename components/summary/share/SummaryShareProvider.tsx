import { Ionicons } from '@expo/vector-icons';
import { memo, useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import type { Catalog } from '@/lib/catalog/catalog';
import type { DateString } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import type { Summary } from '@/lib/summary';
import { TOUCH_TARGET, useTheme } from '@/lib/theme';

import { SummaryShare, type ShareTarget } from './index';
import { SharePreview } from './SharePreview';

const ShareButton = memo(function ShareButton({ target, onPress }: { target: ShareTarget; onPress: (target: ShareTarget) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        onPress(target);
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

interface Props {
  summary: Summary;
  catalog: Catalog;
  today: DateString;
  children: ReactNode;
}

/**
 * Fills every place for a share button on the summary screen. A button only remembers its target;
 * the card is built when the preview opens and is gone once it closes (E13).
 */
export function SummaryShareProvider({ summary, catalog, today, children }: Props) {
  const [target, setTarget] = useState<ShareTarget | null>(null);
  const render = useCallback((next: ShareTarget) => <ShareButton target={next} onPress={setTarget} />, []);
  const close = useCallback(() => setTarget(null), []);
  return (
    <SummaryShare value={render}>
      {children}
      {target ? <SharePreview target={target} summary={summary} catalog={catalog} today={today} onClose={close} /> : null}
    </SummaryShare>
  );
}

const styles = StyleSheet.create({
  button: { width: TOUCH_TARGET, height: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
});
