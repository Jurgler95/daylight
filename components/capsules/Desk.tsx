import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { withAlpha } from '@/lib/theme';

import { usePost } from './post';

/** The ground of every letter screen: a fir green desk in the evening, a lamp somewhere up on the right. */
export function Desk({ children }: PropsWithChildren) {
  const post = usePost();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { backgroundColor: post.desk }]}>
      <StatusBar style="light" />
      <LinearGradient colors={[post.desk, post.deskLow]} style={StyleSheet.absoluteFill} />
      <View style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Svg width="100%" height="60%">
          <Defs>
            <RadialGradient id="lamp" cx="92%" cy="0%" rx="110%" ry="75%">
              <Stop offset="0" stopColor={post.brass} stopOpacity={0.1} />
              <Stop offset="1" stopColor={post.brass} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#lamp)" />
        </Svg>
      </View>
      {children}
      {/* Paper scrolls away below the status bar, whose signs are light. */}
      <LinearGradient
        colors={[post.desk, post.desk, withAlpha(post.desk, 0)]}
        locations={[0, 0.7, 1]}
        pointerEvents="none"
        style={[styles.top, { height: insets.top }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
});
