import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Photo } from '@/components/photo/Photo';
import { openPhoto } from '@/components/photo/openPhoto';
import { spacing } from '@/lib/theme';

/** Laid down by hand, always the same way. */
const TILT = ['-3deg', '2deg', '-1deg'] as const;
const TARGET = 48;

interface Props {
  photos: readonly string[];
  size: number;
  /** With it, every print can be taken off again; without, a tap shows it full screen. */
  onRemove?: (name: string) => void;
}

/** The photos of a letter as prints with a white border. File names are never spoken. */
export function PhotoPrints({ photos, size, onRemove }: Props) {
  const { t } = useTranslation();
  if (photos.length === 0) return null;
  const count = photos.length;
  return (
    <View style={styles.row}>
      {photos.map((name, i) => {
        const label = t('photo.position', { index: i + 1, count });
        const tilt = { transform: [{ rotate: TILT[i % TILT.length]! }] };
        const print = <Photo name={name} style={{ width: size - 8, height: size - 8 }} />;
        if (!onRemove) {
          return (
            <Pressable
              key={name}
              onPress={() => openPhoto(name, photos)}
              accessibilityRole="imagebutton"
              accessibilityLabel={label}
              accessibilityHint={t('photo.open')}
              style={({ pressed }) => [styles.print, tilt, { opacity: pressed ? 0.8 : 1 }]}
            >
              {print}
            </Pressable>
          );
        }
        return (
          <View key={name}>
            <View accessible accessibilityRole="image" accessibilityLabel={label} style={[styles.print, tilt]}>
              {print}
            </View>
            <Pressable
              onPress={() => onRemove(name)}
              accessibilityRole="button"
              accessibilityLabel={t('capsules.write.removePhoto', { index: i + 1 })}
              style={({ pressed }) => [styles.remove, { opacity: pressed ? 0.6 : 1 }]}
            >
              <View style={styles.cross}>
                <Ionicons name="close" size={15} color="#FFFFFF" />
              </View>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  // White in both schemes, like the paper of a print.
  print: { padding: 4, backgroundColor: '#FFFFFF', boxShadow: '0px 2px 6px rgba(0, 0, 0, 0.28)' },
  // Centred on the corner of the print, the target larger than the circle to be seen.
  remove: { position: 'absolute', top: -TARGET / 2 + 6, right: -TARGET / 2 + 6, width: TARGET, height: TARGET, alignItems: 'center', justifyContent: 'center' },
  cross: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#24312D', borderWidth: 1.5, borderColor: '#FFFFFF' },
});
