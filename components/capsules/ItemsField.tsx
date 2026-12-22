import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput } from 'react-native';

import { AppText, Card } from '@/components/ui';
import { cleanItems, ITEM_MAX_LENGTH, MAX_ITEMS_PER_KIND } from '@/lib/capsules/rules';
import { haptics } from '@/lib/haptics';
import { MAX_FONT_SCALE, radius, spacing, TOUCH_TARGET, useTheme } from '@/lib/theme';

interface Props {
  title: string;
  hint: string;
  placeholder: string;
  /** Spoken name of the line at `index`, counted from 1. */
  lineLabel: (index: number) => string;
  items: readonly string[];
  onChange: (items: string[]) => void;
}

/** "Vorhersagen" or "Fragen an dich": a card folded away until wanted, then with one empty line always ready. */
export function ItemsField({ title, hint, placeholder, lineLabel, items, onChange }: Props) {
  const { colors } = useTheme();
  const count = cleanItems(items).length;
  const [open, setOpen] = useState(count > 0);
  const last = items[items.length - 1];
  const lines = items.length < MAX_ITEMS_PER_KIND && (last === undefined || last.trim() !== '') ? [...items, ''] : [...items];

  return (
    <Card>
      <Pressable
        onPress={() => {
          haptics.tick();
          setOpen(!open);
        }}
        accessibilityRole="button"
        accessibilityLabel={count > 0 ? `${title}, ${count}` : title}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.head, { opacity: pressed ? 0.6 : 1 }]}
      >
        <AppText variant="headline" style={styles.title}>
          {title}
        </AppText>
        {count > 0 ? (
          <AppText variant="label" color={colors.accent}>
            {count}
          </AppText>
        ) : null}
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textMuted} />
      </Pressable>
      {open ? (
        <>
          <AppText variant="caption" muted>
            {hint}
          </AppText>
          {lines.map((line, i) => (
            <TextInput
              // Lines have no identity but their place.
              key={i}
              value={line}
              onChangeText={(text) => onChange(lines.map((other, at) => (at === i ? text : other)).slice(0, i === lines.length - 1 && !text ? i : undefined))}
              placeholder={placeholder}
              placeholderTextColor={colors.textMuted}
              accessibilityLabel={lineLabel(i + 1)}
              maxLength={ITEM_MAX_LENGTH}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              multiline
              scrollEnabled={false}
              submitBehavior="blurAndSubmit"
              style={[styles.line, { color: colors.text, backgroundColor: colors.surfaceMuted }]}
            />
          ))}
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: TOUCH_TARGET },
  title: { flex: 1 },
  line: { fontSize: 16, minHeight: TOUCH_TARGET + 4, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderRadius: radius.sm },
});
