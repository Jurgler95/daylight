import type { PropsWithChildren } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText, Card } from '@/components/ui';
import { LARGE_FONT_SCALE, spacing } from '@/lib/theme';

import { MiniEnvelope } from './MiniEnvelope';

interface Props extends PropsWithChildren {
  title: string;
  body: string;
  /** A quiet line under the buttons, for what one of them means. */
  note?: string;
  /** An offer rather than news: as quiet as the cards for the reminder and the backup. */
  quiet?: boolean;
}

/** A card on "Heute" about letters: a small envelope, two lines and the buttons, which stack once the text is large. */
export function EnvelopeCard({ title, body, note, quiet = false, children }: Props) {
  const { fontScale } = useWindowDimensions();
  return (
    <Card tone={quiet ? 'muted' : 'surface'}>
      <View style={styles.head}>
        <MiniEnvelope width={quiet ? 40 : 48} />
        <View style={styles.text}>
          <AppText variant={quiet ? 'label' : 'headline'} accessibilityRole="header">
            {title}
          </AppText>
          <AppText variant="caption" muted>
            {body}
          </AppText>
        </View>
      </View>
      <View style={[styles.actions, fontScale >= LARGE_FONT_SCALE && styles.stacked]}>{children}</View>
      {note ? (
        <AppText variant="caption" muted>
          {note}
        </AppText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  text: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  stacked: { flexDirection: 'column', flexWrap: 'nowrap' },
});
