import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui';
import { cleanItems, ITEM_MAX_LENGTH, MAX_ITEMS_PER_KIND } from '@/lib/capsules/rules';
import { MAX_FONT_SCALE, radius, spacing, withAlpha } from '@/lib/theme';

import { LetterSheet } from './LetterSheet';
import { CHIP_FILL, usePost } from './post';

interface Props {
  title: string;
  hint: string;
  placeholder: string;
  /** Spoken name of the line at `index`, counted from 1. */
  lineLabel: (index: number) => string;
  items: readonly string[];
  onChange: (items: string[]) => void;
}

/** "Vorhersagen" or "Fragen an dich": folded away until wanted, then a small sheet with one empty line always ready. */
export function ItemsField({ title, hint, placeholder, lineLabel, items, onChange }: Props) {
  const post = usePost();
  const count = cleanItems(items).length;
  const [open, setOpen] = useState(count > 0);
  const last = items[items.length - 1];
  const lines = items.length < MAX_ITEMS_PER_KIND && (last === undefined || last.trim() !== '') ? [...items, ''] : [...items];

  return (
    <View style={styles.root}>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityLabel={count > 0 ? `${title}, ${count}` : title}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.head, { borderColor: post.chipLine, opacity: pressed ? 0.7 : 1 }]}
      >
        <AppText variant="label" color={post.onDesk} style={styles.title}>
          {title}
        </AppText>
        {count > 0 ? (
          <View style={[styles.count, { backgroundColor: post.brass }]}>
            <AppText variant="caption" color={post.onBrass}>
              {count}
            </AppText>
          </View>
        ) : null}
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={post.onDeskSoft} />
      </Pressable>
      {open ? (
        <LetterSheet style={styles.sheet}>
          <AppText variant="caption" color={post.inkSoft}>
            {hint}
          </AppText>
          {lines.map((line, i) => (
            <TextInput
              // Lines have no identity but their place.
              key={i}
              value={line}
              onChangeText={(text) => onChange(lines.map((other, at) => (at === i ? text : other)).slice(0, i === lines.length - 1 && !text ? i : undefined))}
              placeholder={placeholder}
              placeholderTextColor={post.inkSoft}
              cursorColor={post.stamp}
              selectionColor={withAlpha(post.stamp, 0.4)}
              accessibilityLabel={lineLabel(i + 1)}
              maxLength={ITEM_MAX_LENGTH}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              multiline
              scrollEnabled={false}
              submitBehavior="blurAndSubmit"
              style={[styles.line, { color: post.ink, borderBottomColor: post.paperLine }]}
            />
          ))}
        </LetterSheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.lg, borderRadius: radius.md, borderWidth: 1, backgroundColor: CHIP_FILL },
  title: { flex: 1, fontSize: 16, lineHeight: 22 },
  count: { minWidth: 24, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.pill, alignItems: 'center' },
  sheet: { paddingVertical: spacing.lg, gap: spacing.xs },
  line: { fontFamily: 'serif', fontSize: 17, lineHeight: 24, minHeight: 48, paddingVertical: spacing.md, paddingHorizontal: 0, borderBottomWidth: 1 },
});
