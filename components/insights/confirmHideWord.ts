import type { TFunction } from 'i18next';
import { AccessibilityInfo, Alert } from 'react-native';

import { haptics } from '@/lib/haptics';
import { hideFromWords } from '@/lib/insights/hiddenWords';

/**
 * "Wort ausblenden", asked first: from the page of a word and by holding its pill. The word leaves
 * every word list and summary; the notes stay as they are. `onHidden` runs once it is gone (the
 * page of the word goes back).
 */
export function confirmHideWord(t: TFunction, word: string, onHidden?: () => void): void {
  Alert.alert(t('insights.word.hideTitle', { word }), t('insights.word.hideBody', { more: t('tabs.settings'), list: t('hiddenWords.title') }), [
    { text: t('common.cancel'), style: 'cancel' },
    {
      text: t('insights.word.hideConfirm'),
      style: 'destructive',
      onPress: () => {
        hideFromWords(word);
        haptics.confirm();
        AccessibilityInfo.announceForAccessibility(t('insights.word.hidden', { word }));
        onHidden?.();
      },
    },
  ]);
}
