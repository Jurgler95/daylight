import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, View } from 'react-native';

import { MiniEnvelope } from '@/components/capsules/MiniEnvelope';
import { DAWN } from '@/components/turning/dawn';
import { AppText } from '@/components/ui';
import { isAhead, type CalendarMarker, type CapsuleMark } from '@/lib/calendar/dayLabel';
import { useTheme } from '@/lib/theme';

interface Props {
  marker: CalendarMarker | undefined;
  /** Letters to oneself that open on this day. Only the calendar passes them, never the day strip. */
  letters?: CapsuleMark;
  isToday: boolean;
  isFuture: boolean;
  dayOfMonth: number;
  /** The day the hint for a good next day points at: a small arrow badge, like the turning point's flag. */
  promising?: boolean;
}

/** Height of the drawing, so rows around it can be fixed for virtualisation. */
export const DAY_GLYPH_HEIGHT = 58;

/**
 * The drawing of a single day, shared by the month list and the day strip. The mood is shown by
 * colour and icon together, never by colour alone: soft fill with the mood icon = entry,
 * small dot below = several entries, accent ring = today, pale blue disc = past day without entry,
 * small dark badge with a flag = turning point (top right),
 * accent badge with an arrow = the day the hint for a good next day points at (top right),
 * violet badge with a bookmark = a day marked with "Tag markieren" (bottom left, so it never covers the flag).
 * small envelope = a letter to oneself opens on this day (bottom right, in the middle of an otherwise empty day
 * ahead), closed before open when the day has both.
 * Each badge has its own symbol, so none rests on its colour; the spoken label names them too.
 * A future day may carry a hollow ring in the colour of the outlook's level, with the level's icon
 * inside, faint; planned activities take the place of that icon (two at most, a dot for more).
 *
 * The circle is `collapsable={false}`: transparent and without a ring React Native leaves it out of the
 * native tree, and when the outlook arrives later (day strip) the new view gets only what changed, the
 * border but not its radius, so the rings came out square.
 */
export function DayGlyph({ marker, letters, isToday, isFuture, dayOfMonth, promising = false }: Props) {
  const { colors, mood: moodColors } = useTheme();
  const arrow = promising ? (
    <View style={[styles.flag, { backgroundColor: colors.accent, borderColor: colors.background }]}>
      <MaterialCommunityIcons name="arrow-up" size={10} color={colors.textOnAccent} />
    </View>
  ) : null;
  const envelope = letters ? (
    <View style={isFuture && !marker ? null : styles.letter}>
      <MiniEnvelope open={!letters.closed} width={isFuture && !marker ? 26 : 20} />
    </View>
  ) : null;
  if (isAhead(marker)) {
    const ring = marker.outlook ? moodColors[marker.outlook.level].strong : null;
    return (
      <View style={styles.glyph}>
        <AppText variant="caption" color={colors.textMuted}>
          {dayOfMonth}
        </AppText>
        <View collapsable={false} style={[styles.circle, ring ? { borderWidth: 2, borderColor: ring } : null]}>
          <View style={styles.planned}>
            {marker.planned.length === 0 && marker.outlook && ring ? (
              <MaterialCommunityIcons name={marker.outlook.icon} size={18} color={ring} style={styles.faint} />
            ) : (
              marker.planned.slice(0, 2).map((plan) => (
                <MaterialCommunityIcons key={plan.icon + plan.name} name={plan.icon} size={marker.planned.length > 1 ? 12 : 16} color={colors.textMuted} />
              ))
            )}
          </View>
          {arrow}
          {envelope}
        </View>
        <View style={styles.footer}>
          {marker.planned.length > 2 ? <View style={[styles.dot, { backgroundColor: colors.textMuted }]} /> : null}
        </View>
      </View>
    );
  }
  const mood = marker ? moodColors[marker.level] : null;
  return (
    <View style={styles.glyph}>
      <AppText variant="caption" color={isToday ? colors.accent : colors.textMuted} style={isToday && styles.today}>
        {dayOfMonth}
      </AppText>
      <View
        collapsable={false}
        style={[
          styles.circle,
          { backgroundColor: mood ? mood.soft : isFuture ? 'transparent' : colors.border },
          isToday && { borderWidth: 2, borderColor: colors.accent },
        ]}
      >
        {marker && mood ? <MaterialCommunityIcons name={marker.icon} size={20} color={mood.strong} /> : null}
        {marker?.turning ? (
          <View style={[styles.flag, { backgroundColor: DAWN.skyMid, borderColor: colors.background }]}>
            <MaterialCommunityIcons name="flag-variant" size={9} color={DAWN.sun} />
          </View>
        ) : null}
        {marker?.marked ? (
          <View style={[styles.flag, styles.bookmark, { backgroundColor: colors.marked, borderColor: colors.background }]}>
            <MaterialCommunityIcons name="bookmark" size={9} color={colors.textOnAccent} />
          </View>
        ) : null}
        {arrow}
        {envelope}
      </View>
      <View style={styles.footer}>
        {marker && mood && marker.count > 1 ? <View style={[styles.dot, { backgroundColor: mood.strong }]} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  glyph: { height: DAY_GLYPH_HEIGHT, alignItems: 'center', gap: 2 },
  today: { fontWeight: '700' },
  circle: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  footer: { height: 5, alignItems: 'center', justifyContent: 'center' },
  planned: { flexDirection: 'row', gap: 1 },
  faint: { opacity: 0.7 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  // Pinned to the top right of the circle, like a badge.
  flag: { position: 'absolute', top: -3, right: -4, width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  letter: { position: 'absolute', bottom: -4, right: -7 },
  // The same badge, pinned to the bottom left instead.
  bookmark: { top: undefined, right: undefined, bottom: -3, left: -4 },
});
