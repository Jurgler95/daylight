import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, EmptyState, Screen } from '@/components/ui';
import { showInWords, useHiddenWords } from '@/lib/insights/hiddenWords';
import { spacing } from '@/lib/theme';

/**
 * The words taken out of the word lists ("Wort ausblenden"), A to Z, each to bring back. Fillers like
 * "und" or "the" are left out by the app itself and never show up here.
 */
export default function HiddenWordsScreen() {
  const { t } = useTranslation();
  const hidden = useHiddenWords();

  const show = (word: string, spelling: string) => {
    showInWords(word);
    AccessibilityInfo.announceForAccessibility(t('hiddenWords.shown', { word: spelling }));
  };

  return (
    <Screen back backLabel={t('common.back')} title={t('hiddenWords.title')}>
      <AppText muted>{t('hiddenWords.hint')}</AppText>
      {hidden.length === 0 ? (
        <EmptyState icon="eye-off-outline" label={t('hiddenWords.empty')} />
      ) : (
        <Card>
          {hidden.map((row) => (
            <View key={row.word} style={styles.row}>
              <AppText style={styles.flex}>{row.spelling}</AppText>
              <Button
                label={t('hiddenWords.show')}
                accessibilityLabel={t('hiddenWords.showLabel', { word: row.spelling })}
                variant="ghost"
                onPress={() => show(row.word, row.spelling)}
              />
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
