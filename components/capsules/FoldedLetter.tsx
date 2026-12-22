import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';

import { cardOutline, CARD_FRAME } from '@/components/ui/Card';
import { spacing, typography, useTheme } from '@/lib/theme';

import { Hinge } from './Hinge';
import type { Pose } from './script';
import { useSky } from './sky';

/** The letter itself: the app's own text, with a little more air between the lines. */
export const LETTER_TEXT = { ...typography.body, lineHeight: 25 } as const;

/** Height of the letter in a scene, as a share of its width. */
const LETTER_RATIO = 0.8;
/** How dark paper gets while it stands upright, away from the light. */
const FOLD_SHADE = 0.2;

/** The sheet as it lies on the page: its width, and how high a letter is at least. */
export function useLetterSize(): { width: number; height: number } {
  const width = useWindowDimensions().width - spacing.lg * 2;
  // In whole thirds of a point, so the three parts meet without a gap.
  return { width, height: Math.round((width * LETTER_RATIO) / 3) * 3 };
}

/** As much of a letter as the folded sheet can show at all; a long one need not be laid out three times. */
export const faceText = (body: string) => body.slice(0, 600);

/**
 * Stands in for the sheet while it is folded, always the same size however long the letter is. Three
 * thirds, each a window onto the same text; the lower one folds up, then the upper one down over it.
 */
export function FoldedLetter({ pose, children }: { pose: SharedValue<Pose>; children: ReactNode }) {
  const { colors } = useTheme();
  const sky = useSky();
  const { width, height } = useLetterSize();
  const third = height / 3;
  const lower = useDerivedValue(() => pose.value.lower);
  const upper = useDerivedValue(() => pose.value.upper);
  const paper = { backgroundColor: colors.surface, borderColor: cardOutline(colors) };

  const part = (index: 0 | 1 | 2) => (
    <View style={[styles.part, { height: third }]}>
      <View style={[styles.sheet, paper, { top: -index * third, width, height }]}>{children}</View>
    </View>
  );
  /** The blank back of a third, round where the sheet ends. */
  const back = (round: object) => <View style={[styles.back, { backgroundColor: sky.paperBack, borderColor: cardOutline(colors), height: third }, round]} />;

  return (
    <View style={{ width, height }}>
      <View style={{ position: 'absolute', top: third, left: 0, right: 0 }}>{part(1)}</View>
      <Hinge
        height={third}
        at={third * 2}
        from="below"
        turn={lower}
        front={<Shaded turn={lower} style={styles.bottom}>{part(2)}</Shaded>}
        back={<Shaded turn={lower} style={styles.top}>{back(styles.top)}</Shaded>}
      />
      <Hinge
        height={third}
        at={third}
        from="above"
        turn={upper}
        front={<Shaded turn={upper} style={styles.top}>{part(0)}</Shaded>}
        back={<Shaded turn={upper} style={styles.bottom}>{back(styles.bottom)}</Shaded>}
      />
    </View>
  );
}

function Shaded({ turn, style, children }: { turn: SharedValue<number>; style: object; children: ReactNode }) {
  const sky = useSky();
  const shade = useAnimatedStyle(() => ({ opacity: FOLD_SHADE * Math.sin(turn.value * Math.PI) }));
  return (
    <>
      {children}
      <Animated.View style={[StyleSheet.absoluteFill, style, { backgroundColor: sky.shade }, shade]} />
    </>
  );
}

const ROUND = CARD_FRAME.borderRadius;
const styles = StyleSheet.create({
  part: { overflow: 'hidden' },
  // Frame and margin of the letter's card.
  sheet: { ...CARD_FRAME, position: 'absolute', left: 0, padding: spacing.xl, overflow: 'hidden' },
  back: { borderWidth: CARD_FRAME.borderWidth },
  top: { borderTopLeftRadius: ROUND, borderTopRightRadius: ROUND },
  bottom: { borderBottomLeftRadius: ROUND, borderBottomRightRadius: ROUND },
});
