import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { radius } from '@/lib/theme';

import { CHIP_FILL, usePost } from './post';

/** Round button at the top of a letter screen: close, delete. Its ground is opaque, for paper may scroll below it. */
export function DeskIconButton({ icon, label, onPress }: { icon: 'close' | 'trash-outline'; label: string; onPress: () => void }) {
  const post = usePost();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.button, { backgroundColor: post.deskLow, opacity: pressed ? 0.6 : 1 }]}
    >
      <View style={[StyleSheet.absoluteFill, styles.fill]} />
      <Ionicons name={icon} size={icon === 'close' ? 24 : 20} color={post.onDesk} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  fill: { borderRadius: radius.pill, backgroundColor: CHIP_FILL },
});
