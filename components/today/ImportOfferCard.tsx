import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText, Button, Card } from '@/components/ui';
import { getDb } from '@/db';
import { firstEntryDate } from '@/db/repositories/entries';
import { exportErrorMessage } from '@/lib/export/files';
import { useDataTransfer } from '@/lib/export/useDataTransfer';
import { useQuery } from '@/lib/store/dataVersion';
import { spacing } from '@/lib/theme';

/**
 * For someone who just switched: while the journal is empty, "Heute" offers to bring the old one
 * over, the same import as under "Mehr". It goes with the first entry, so it needs no "Später".
 */
export function ImportOfferCard() {
  const { t } = useTranslation();
  const transfer = useDataTransfer();
  const empty = useQuery(() => firstEntryDate(getDb()) === null, []);
  if (!empty) return null;

  const pick = () => {
    transfer.pickImport().catch((error: unknown) => Alert.alert(t('common.error'), exportErrorMessage(error, t)));
  };

  return (
    <Card tone="muted">
      <View style={styles.text}>
        <AppText variant="label">{t('importOffer.title')}</AppText>
        <AppText variant="caption" muted>
          {t('importOffer.body')}
        </AppText>
      </View>
      <View style={styles.actions}>
        <Button label={t('importOffer.action')} variant="secondary" onPress={pick} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  text: { gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
