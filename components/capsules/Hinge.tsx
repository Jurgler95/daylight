import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

const PERSPECTIVE = 900;

interface Props {
  /** Height of the part that turns. */
  height: number;
  /** Where the hinge lies, from the top of the parent. */
  at: number;
  /** The side on which the part lies while `turn` is 0. */
  from: 'above' | 'below';
  /** 0 to 1: half a turn towards the eye, over to the other side. */
  turn: SharedValue<number>;
  /** Seen until it stands upright, drawn on the side it comes from. */
  front?: ReactNode;
  /** Seen afterwards, drawn on the side it goes to. */
  back?: ReactNode;
  style?: ViewStyle;
}

/**
 * Paper turning on a fold. Android turns a view around its middle and ignores the depth of any other
 * origin, which lets the fold wander. So each side sits in a box twice its height whose middle is
 * the fold. Front and back are two views that swap when the paper stands upright.
 */
export function Hinge({ height, at, from, turn, front, back, style }: Props) {
  const sign = from === 'below' ? 1 : -1;
  const frontStyle = useAnimatedStyle(() => ({
    opacity: turn.value < 0.5 ? 1 : 0,
    transform: [{ perspective: PERSPECTIVE }, { rotateX: `${sign * Math.min(turn.value, 0.5) * 180}deg` }],
  }));
  const backStyle = useAnimatedStyle(() => ({
    opacity: turn.value < 0.5 ? 0 : 1,
    transform: [{ perspective: PERSPECTIVE }, { rotateX: `${sign * (Math.max(turn.value, 0.5) - 1) * 180}deg` }],
  }));
  const box = [styles.box, { top: at - height, height: height * 2 }, style];
  const below = { top: height, height };
  const above = { top: 0, height };
  return (
    <>
      {front ? (
        <Animated.View style={[box, frontStyle]}>
          <View style={[styles.side, from === 'below' ? below : above]}>{front}</View>
        </Animated.View>
      ) : null}
      {back ? (
        <Animated.View style={[box, backStyle]}>
          <View style={[styles.side, from === 'below' ? above : below]}>{back}</View>
        </Animated.View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute', left: 0, right: 0 },
  side: { position: 'absolute', left: 0, right: 0 },
});
