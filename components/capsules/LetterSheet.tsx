import { StyleSheet, View, type ViewProps } from 'react-native';

import { spacing } from '@/lib/theme';

import { usePost } from './post';

/** A sheet of letter paper lying on the desk. */
export function LetterSheet({ style, ...rest }: ViewProps) {
  const post = usePost();
  return <View {...rest} style={[styles.sheet, { backgroundColor: post.paper, borderColor: post.paperLine }, style]} />;
}

const styles = StyleSheet.create({
  // A drawn shadow, not `elevation`: that would shine through while the sheet fades in.
  sheet: { borderRadius: 6, borderWidth: 1, padding: spacing.xl, boxShadow: '0px 10px 24px rgba(0, 0, 0, 0.26)' },
});
