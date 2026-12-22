import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Photo } from '@/components/photo/Photo';
import { openPhoto } from '@/components/photo/openPhoto';
import { radius, spacing, TOUCH_TARGET, useTheme } from '@/lib/theme';

interface Props {
  photos: readonly string[];
  /** With it, every photo is small and can be taken off again; without, a tap shows it full screen. */
  onRemove?: (name: string) => void;
}

const THUMB = 84;

/** The photos of a letter side by side, one alone across the width. File names are never spoken. */
export function LetterPhotos({ photos, onRemove }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (photos.length === 0) return null;
  const count = photos.length;
  const fill = [styles.fill, { backgroundColor: colors.surfaceMuted }];
  return (
    <View style={[styles.row, onRemove && styles.small]}>
      {photos.map((name, i) => {
        const label = t('photo.position', { index: i + 1, count });
        if (!onRemove) {
          return (
            <Pressable
              key={name}
              onPress={() => openPhoto(name, photos)}
              accessibilityRole="imagebutton"
              accessibilityLabel={label}
              accessibilityHint={t('photo.open')}
              style={({ pressed }) => [styles.share, { aspectRatio: count === 1 ? 4 / 3 : 1, opacity: pressed ? 0.8 : 1 }]}
            >
              <Photo name={name} style={fill} />
            </Pressable>
          );
        }
        return (
          <View key={name} style={styles.thumb}>
            <View accessible accessibilityRole="image" accessibilityLabel={label} style={styles.fill}>
              <Photo name={name} style={fill} />
            </View>
            <Pressable
              onPress={() => onRemove(name)}
              accessibilityRole="button"
              accessibilityLabel={t('capsules.write.removePhoto', { index: i + 1 })}
              style={({ pressed }) => [styles.remove, { opacity: pressed ? 0.6 : 1 }]}
            >
              <View style={[styles.cross, { backgroundColor: colors.text, borderColor: colors.surface }]}>
                <Ionicons name="close" size={15} color={colors.surface} />
              </View>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  small: { flexWrap: 'wrap', gap: spacing.lg },
  share: { flex: 1 },
  fill: { width: '100%', height: '100%', borderRadius: radius.sm },
  thumb: { width: THUMB, height: THUMB },
  // Centred on the corner of the photo, the target larger than the circle to be seen.
  remove: { position: 'absolute', top: -TOUCH_TARGET / 2 + 6, right: -TOUCH_TARGET / 2 + 6, width: TOUCH_TARGET, height: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  cross: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
});
