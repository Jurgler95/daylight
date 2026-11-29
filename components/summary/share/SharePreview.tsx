import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type Svg from 'react-native-svg';

import { AppText, Button, ToggleRow } from '@/components/ui';
import type { Catalog } from '@/lib/catalog/catalog';
import type { DateString } from '@/lib/dates';
import { exportErrorMessage, saveBase64ToPickedDirectory, shareBase64 } from '@/lib/export/files';
import { useCloseOnLock } from '@/lib/lock/useCloseOnLock';
import type { Summary } from '@/lib/summary';
import { cardPrivacy, SHOWN, storyCard, type CardPhoto, type Reveal, type ShareTarget } from '@/lib/summary/share';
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
  /** Counts photo loads, so one that finishes after the switch went off is dropped. */
  const generation = useRef(0);
  useCloseOnLock(onClose);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );

  const privacy = useMemo(() => cardPrivacy(target, summary, { t, catalog, today }), [target, summary, t, catalog, today]);
  const card = useMemo(() => storyCard(target, summary, { t, catalog, today }, reveal, photos), [target, summary, t, catalog, today, reveal, photos]);
  const scale = area.width > 0 ? Math.min(area.width / CARD_WIDTH, area.height / CARD_HEIGHT) : 0;

  const setText = (text: boolean) => setReveal((current) => ({ ...current, text }));
  const setActivities = (activities: boolean) => setReveal((current) => ({ ...current, activities }));
  const setPhoto = async (photo: boolean) => {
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

  // Photos are on from the start: load them once when the preview opens.
  useEffect(() => {
    if (privacy.photos.length > 0) void setPhoto(true);
    // Only on opening; the switch handles every later change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
  const textLabel = privacy.text === 'words' ? t('summary.share.showWords') : privacy.text === 'titles' ? t('summary.share.showTitles') : t('summary.share.showNote');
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
});
