import { StyleSheet, View } from 'react-native';

import { AppText, PressableScale } from '@/components/ui';
import type { Mood, MoodLevel } from '@/db/schema';
import { haptics } from '@/lib/haptics';
import type { IconName } from '@/lib/icons';
import { TOUCH_TARGET, spacing, useTheme } from '@/lib/theme';

import { MoodBadge } from './MoodBadge';

/** As many as fit one line on any phone; more of them wrap into rows of this many. */
const PER_ROW = 5;

interface Props {
  moods: readonly Mood[];
  selected?: number | null;
  onPick: (moodId: number) => void;
  /** Badge diameter; the Today card uses a larger one than the editor. */
  size?: number;
}

/**
 * The moods, best first: up to five share one row, more wrap into equal columns. Tapping one picks
 * it; the icon and name carry the meaning.
 */
export function MoodPicker({ moods, selected = null, onPick, size = 52 }: Props) {
  const { colors, mood: moodColors } = useTheme();
  const wraps = moods.length > PER_ROW;
  return (
    <View style={[styles.row, wraps && styles.wrap]} accessibilityRole="radiogroup">
      {moods.map((mood) => {
        const level = mood.level as MoodLevel;
        const active = mood.id === selected;
        return (
          <PressableScale
            key={mood.id}
            pressedScale={0.9}
            onPress={() => {
              haptics.on();
              onPick(mood.id);
            }}
            accessibilityRole="radio"
            accessibilityLabel={mood.label}
            accessibilityState={{ selected: active }}
            style={[styles.item, wraps ? styles.column : styles.share]}
          >
            <MoodBadge level={level} icon={mood.icon as IconName} size={size} filled={active} />
            <AppText variant="caption" numberOfLines={1} color={active ? moodColors[level].strong : colors.textMuted}>
              {mood.label}
            </AppText>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  wrap: { flexWrap: 'wrap', rowGap: spacing.md },
  share: { flex: 1 },
  // A hair under a fifth: five exact fifths can round to more than the line and drop the last one.
  column: { width: '19.99%' },
  item: { minWidth: 0, minHeight: TOUCH_TARGET, alignItems: 'center', gap: spacing.xs },
});
