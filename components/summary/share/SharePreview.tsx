import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type Svg from 'react-native-svg';

import { MoodBadge } from '@/components/mood/MoodBadge';
import { AppText, Button, ToggleRow } from '@/components/ui';
import { levelMood, type Catalog } from '@/lib/catalog/catalog';
import { formatShort, type DateString } from '@/lib/dates';
import { exportErrorMessage, saveBase64ToPickedDirectory, shareBase64 } from '@/lib/export/files';
import { useCloseOnLock } from '@/lib/lock/useCloseOnLock';
import type { Summary } from '@/lib/summary';
import { cardPrivacy, overviewDayChoices, SHOWN, storyCard, type CardPhoto, type Reveal, type ShareTarget } from '@/lib/summary/share';
import { TOUCH_TARGET, spacing, useTheme } from '@/lib/theme';

import { loadSharePhoto } from './photo';
import { CARD_HEIGHT, CARD_WIDTH, StoryCard } from './StoryCard';

interface Props {
  target: ShareTarget;
  summary: Summary;
  catalog: Catalog;
  today: DateString;
  onClose: () => void;
}

function fileName(target: ShareTarget, summary: Summary): string {
  const part = target.kind === 'day' ? target.day.date : target.kind === 'closing' ? 'closing' : target.section;
  return `daylight-${summary.period.key}-${part}.png`;
}

/** The label of the text switch, by what the card would show. */
const TEXT_LABELS = { words: 'summary.share.showWords', titles: 'summary.share.showTitles', names: 'summary.share.showNames', note: 'summary.share.showNote' } as const;

/**
 * The preview of one story card (E4, E11). It is only mounted while open, so no card is built on
 * the summary screen (E13). Every switch starts on (Paul, 2026-11-29) and can be switched off for
 * this card; the photos are read and scaled when the preview opens, and switching them off drops them.
 */
export function SharePreview({ target, summary, catalog, today, onClose }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const svg = useRef<Svg>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [reveal, setReveal] = useState<Reveal>({ ...SHOWN, photo: false });
  const [photos, setPhotos] = useState<ReadonlyMap<string, CardPhoto>>(new Map());
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  /** The day on the overview card; null is the best one. */
  const [overviewDate, setOverviewDate] = useState<DateString | null>(null);
  /** Whether the photo switch is meant to be on; starts on, so a newly picked day loads its photo too. */
  const photoWanted = useRef(true);
  /** Counts photo loads, so one that finishes after the switch went off is dropped. */
  const generation = useRef(0);
  useCloseOnLock(onClose);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );

  const context = useMemo(() => ({ t, catalog, today, overviewDate }), [t, catalog, today, overviewDate]);
  const privacy = useMemo(() => cardPrivacy(target, summary, context), [target, summary, context]);
  const card = useMemo(() => storyCard(target, summary, context, reveal, photos), [target, summary, context, reveal, photos]);
  // The overview offers the days the card has room for, once there is more than one. Not taken from
  // the card itself: a pick the card could not show would otherwise take the choice away with it.
  const dayChoices = useMemo(
    () => (target.kind === 'section' && target.section === 'overview' ? overviewDayChoices(summary, context) : []),
    [target, summary, context],
  );
  const scale = area.width > 0 ? Math.min(area.width / CARD_WIDTH, area.height / CARD_HEIGHT) : 0;

  const setText = (text: boolean) => setReveal((current) => ({ ...current, text }));
  const setActivities = (activities: boolean) => setReveal((current) => ({ ...current, activities }));
  const setPhoto = async (photo: boolean) => {
    photoWanted.current = photo;
    const run = ++generation.current;
    setReveal((current) => ({ ...current, photo }));
    if (!photo) {
      setPhotos(new Map());
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const loaded = new Map<string, CardPhoto>();
      for (const file of privacy.photos) loaded.set(file, await loadSharePhoto(file));
      if (run === generation.current) setPhotos(loaded);
    } catch (error) {
      if (run === generation.current) {
        setReveal((current) => ({ ...current, photo: false }));
        Alert.alert(t('common.error'), exportErrorMessage(error, t));
      }
    } finally {
      if (run === generation.current) setLoading(false);
    }
  };

  // Photos are on from the start: load them when the preview opens and again for another day on the overview.
  const photoKey = privacy.photos.join('|');
  useEffect(() => {
    if (privacy.photos.length > 0 && photoWanted.current) void setPhoto(true);
    // Only when the photos change; the switch handles every other change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoKey]);

  /** Renders the card as a PNG and hands it to `deliver`: saving it in a folder or sharing it. */
  const render = useCallback(
    async (deliver: (name: string, base64: string) => Promise<void>) => {
      const current = svg.current;
      if (!current || busy) return;
      setBusy(true);
      try {
        const base64 = await new Promise<string>((resolve) => current.toDataURL(resolve, { width: CARD_WIDTH, height: CARD_HEIGHT }));
        await deliver(fileName(target, summary), base64);
      } catch (error) {
        Alert.alert(t('common.error'), exportErrorMessage(error, t));
      } finally {
        setBusy(false);
      }
    },
    [busy, t, target, summary],
  );

  const save = () =>
    render(async (name, base64) => {
      if (await saveBase64ToPickedDirectory(name, 'image/png', base64)) Alert.alert(t('settings.saved'));
    });
  const share = () => render((name, base64) => shareBase64(name, 'image/png', base64));
  const textLabel = t(TEXT_LABELS[privacy.text ?? 'note']);
  const blocked = busy || loading || scale === 0;

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.header}>
          <AppText variant="headline" accessibilityRole="header" style={styles.flex}>
            {t('summary.share.title')}
          </AppText>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={8}
            style={({ pressed }) => [styles.close, { backgroundColor: colors.surface, opacity: pressed ? 0.6 : 1 }]}
          >
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
        </View>

        <View testID="share-area" style={styles.area} onLayout={(e) => setArea({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
          {scale > 0 ? (
            <View accessible accessibilityRole="image" accessibilityLabel={t('summary.share.preview')}>
              <StoryCard ref={svg} card={card} width={CARD_WIDTH * scale} height={CARD_HEIGHT * scale} />
            </View>
          ) : null}
          {loading ? <ActivityIndicator style={StyleSheet.absoluteFill} color={colors.accent} /> : null}
        </View>

        {dayChoices.length > 1 ? (
          <View style={styles.days}>
            <AppText variant="caption" muted>
              {t('summary.share.pickDay')}
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayRow}>
              {dayChoices.map((day) => {
                const selected = (dayChoices.some((choice) => choice.date === overviewDate) ? overviewDate : dayChoices[0]!.date) === day.date;
                const mood = levelMood(catalog, day.level);
                return (
                  <Pressable
                    key={day.date}
                    onPress={() => setOverviewDate(day.date)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${formatShort(day.date)}, ${mood.label}`}
                    style={[styles.dayChip, { backgroundColor: selected ? colors.accentSoft : colors.surface, borderColor: selected ? colors.accent : colors.border }]}
                  >
                    <MoodBadge level={day.level} icon={mood.icon} size={28} />
                    <AppText variant="label">{formatShort(day.date)}</AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {privacy.text || privacy.activities || privacy.photos.length ? (
          <View>
            {privacy.text ? <ToggleRow label={textLabel} value={reveal.text} onChange={setText} /> : null}
            {privacy.activities ? <ToggleRow label={t('summary.share.showActivities')} value={reveal.activities} onChange={setActivities} /> : null}
            {privacy.photos.length ? (
              <ToggleRow label={t(privacy.photos.length > 1 ? 'summary.share.showPhotos' : 'summary.share.showPhoto')} value={reveal.photo} onChange={setPhoto} />
            ) : null}
            <AppText variant="caption" muted>
              {t('summary.share.privacy')}
            </AppText>
          </View>
        ) : null}

        <View style={styles.actions}>
          <Button label={t('insights.pixels.save')} variant="secondary" onPress={save} disabled={blocked} style={styles.flex} />
          <Button label={t('insights.pixels.share')} onPress={share} disabled={blocked} style={styles.flex} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: spacing.lg, gap: spacing.md },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  close: { width: TOUCH_TARGET, height: TOUCH_TARGET, borderRadius: TOUCH_TARGET / 2, alignItems: 'center', justifyContent: 'center' },
  area: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: spacing.sm },
  days: { gap: spacing.xs },
  dayRow: { gap: spacing.sm },
  dayChip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: TOUCH_TARGET, paddingHorizontal: spacing.md, borderRadius: TOUCH_TARGET / 2, borderWidth: 1 },
});
