import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { PropsWithChildren, ReactNode, Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, type ScrollView, StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView, type KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { upper } from '@/lib/i18n/language';
import { TOUCH_TARGET, spacing, useTheme } from '@/lib/theme';

import { AppText } from './AppText';
import { PageGlow, PageGround } from './PageGround';

interface Props extends PropsWithChildren {
  title?: string;
  eyebrow?: string;
  scroll?: boolean;
  /** Shows a back button above the title, or above `sticky` when there is one. Used by every screen pushed on top of the tabs. */
  back?: boolean;
  backLabel?: string;
  /** Pinned above the scroll area, so it stays put while the content below moves. */
  sticky?: ReactNode;
  /** A new value starts the scroll area over at the top, e.g. when a tab above it switches. */
  contentKey?: string;
  /** The scroll view, to bring a part of the page into view. Only with `scroll`. */
  scrollRef?: Ref<ScrollView>;
  /** Pinned below the scroll area, like the button that finishes the page. */
  footer?: ReactNode;
}

export function Screen({ title, eyebrow, scroll = true, back, backLabel, sticky, contentKey, scrollRef, footer, children }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // Keeps a focused field near the bottom, like an "add" row, above the keyboard.
  const Container = scroll ? KeyboardAwareScrollView : View;
  const backButton = (
    <Pressable
      onPress={() => router.back()}
      accessibilityRole="button"
      accessibilityLabel={backLabel ?? t('common.back')}
      style={({ pressed }) => [styles.back, { backgroundColor: colors.accentSoft, opacity: pressed ? 0.6 : 1 }]}
    >
      <Ionicons name="chevron-back" size={22} color={colors.accent} />
    </Pressable>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <PageGround />
      {sticky ? (
        <View style={[styles.sticky, { paddingTop: insets.top + spacing.lg }]}>
          {back ? backButton : null}
          {sticky}
        </View>
      ) : null}
      <Container
        key={contentKey}
        // The keyboard aware view is a ScrollView underneath, with one extra method.
        ref={scroll ? (scrollRef as Ref<KeyboardAwareScrollViewRef> | undefined) : undefined}
        bottomOffset={scroll ? spacing.xxxl : undefined}
        keyboardShouldPersistTaps={scroll ? 'handled' : undefined}
        // Without the scroll view the padding moves onto the container itself, so a child list
        // can fill the remaining height and own its bottom inset.
        style={scroll ? styles.root : [styles.root, styles.content, { paddingTop: sticky ? spacing.lg : insets.top + spacing.lg }]}
        contentContainerStyle={
          scroll
            ? [
                styles.content,
                { paddingTop: sticky ? spacing.lg : insets.top + spacing.lg, paddingBottom: (footer ? 0 : insets.bottom) + spacing.xxl },
              ]
            : undefined
        }
        contentInsetAdjustmentBehavior={sticky ? 'never' : 'automatic'}
      >
        {back && !sticky ? backButton : null}
        {(eyebrow || title) && (
          <View style={styles.header}>
            {eyebrow ? (
              <AppText variant="caption" color={colors.accent} style={styles.eyebrow}>
                {upper(eyebrow)}
              </AppText>
            ) : null}
            {title ? (
              <AppText variant="title" accessibilityRole="header">
                {title}
              </AppText>
            ) : null}
          </View>
        )}
        {children}
      </Container>
      {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md, borderTopColor: colors.border }]}>{footer}</View> : null}
      {/* The status bar is transparent; without a backdrop the content scrolls under the clock and
          battery icons. Same background and glow as the top of the page, so it only shows once something
          scrolls beneath. With `sticky` the scroll area starts below the pinned part and needs none. */}
      {sticky ? null : (
        <View pointerEvents="none" style={[styles.statusBar, { height: insets.top, backgroundColor: colors.background }]}>
          <PageGlow />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  statusBar: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  content: { paddingHorizontal: spacing.lg, gap: spacing.md },
  // Outside the scroll view, so it keeps its place while the content below moves.
  sticky: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  header: { gap: spacing.xs, marginBottom: spacing.sm },
  back: { width: TOUCH_TARGET, height: TOUCH_TARGET, borderRadius: TOUCH_TARGET / 2, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { letterSpacing: 1 },
});
