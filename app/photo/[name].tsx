import { Ionicons } from '@expo/vector-icons';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { FlatList } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { viewerPhotos } from '@/components/photo/openPhoto';
import { Photo } from '@/components/photo/Photo';
import { ZoomableView } from '@/components/photo/ZoomableView';
import { MAX_FONT_SCALE, TOUCH_TARGET, spacing } from '@/lib/theme';

/**
 * A photo on its own, whole and on black. Pinch or double tap to zoom in. With several photos in the
 * entry, swipe left and right to page through them; a zoomed photo holds the pager still.
 */
export default function PhotoScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { name, all } = useLocalSearchParams<{ name: string; all?: string }>();
  const photos = useMemo(() => viewerPhotos(name, all), [name, all]);
  const start = Math.max(0, photos.indexOf(name ?? ''));
  const [index, setIndex] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  if (photos.length === 0) return <Redirect href="/" />;

  return (
    <View style={styles.root}>
      <FlatList
        data={photos}
        keyExtractor={(item) => item}
        horizontal
        pagingEnabled
        scrollEnabled={!zoomed && photos.length > 1}
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={start}
        getItemLayout={(_data, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index: i }) => (
          <View style={{ width }}>
            <ZoomableView active={i === index} onZoomedChange={setZoomed}>
              <Photo
                name={item}
                fit="contain"
                style={styles.flex}
                accessibilityLabel={
                  photos.length > 1 ? t('photo.position', { index: i + 1, count: photos.length }) : t('photo.label')
                }
              />
            </ZoomableView>
          </View>
        )}
      />
      {photos.length > 1 ? (
        <View pointerEvents="none" style={[styles.counter, { top: insets.top + spacing.sm }]}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.counterText}>
            {index + 1} / {photos.length}
          </Text>
        </View>
      ) : null}
      <Pressable
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        style={({ pressed }) => [styles.close, { top: insets.top + spacing.sm, opacity: pressed ? 0.6 : 1 }]}
      >
        <Ionicons name="close" size={24} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  flex: { flex: 1 },
  counter: {
    position: 'absolute',
    left: spacing.lg,
    height: TOUCH_TARGET,
    paddingHorizontal: spacing.md,
    borderRadius: TOUCH_TARGET / 2,
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  counterText: { color: '#FFFFFF', fontSize: 15, fontVariant: ['tabular-nums'] },
  close: {
    position: 'absolute',
    right: spacing.lg,
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderRadius: TOUCH_TARGET / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
});
