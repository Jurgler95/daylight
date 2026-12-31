import { Ionicons } from '@expo/vector-icons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Screen } from '@/components/ui';
import { getDb } from '@/db';
import { templateStatuses } from '@/db/repositories/templates';
import { currentLanguage } from '@/lib/i18n/language';
import { useQuery } from '@/lib/store/dataVersion';
import { GROUP_TEMPLATES, templateActivityName, templateGroup } from '@/lib/templates/catalog';
import { TOUCH_TARGET, spacing, useTheme } from '@/lib/theme';

const PREVIEW = 4;

/** Ready-made groups to take over. One whose group is there says so and stays open while something is missing. */
export default function TemplatesScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const language = currentLanguage();
  const statuses = useQuery(() => templateStatuses(getDb(), GROUP_TEMPLATES), [language]);

  return (
    <Screen back title={t('templates.title')}>
      <AppText muted>{t('templates.intro')}</AppText>
      {GROUP_TEMPLATES.map((template, index) => {
        const status = statuses[index]!;
        const more = template.activities.length - PREVIEW;
        const { name, text } = templateGroup(template.key);
        const complete = status.items.every((item) => item.state === 'present');
        const label = t(status.added ? 'templates.addMissing' : 'templates.open');
        return (
          <Card key={template.key}>
            <AppText variant="headline" accessibilityRole="header">
              {name}
            </AppText>
            <AppText muted>{text}</AppText>
            <View style={styles.preview}>
              {template.activities.slice(0, PREVIEW).map((activity) => (
                <View key={activity.key} style={styles.item}>
                  <MaterialCommunityIcons name={activity.icon} size={18} color={colors.text} />
                  <AppText variant="label" style={styles.shrink}>
                    {templateActivityName(activity.key)}
                  </AppText>
                </View>
              ))}
              {more > 0 ? (
                <AppText variant="label" muted>
                  {t('templates.more', { count: more })}
                </AppText>
              ) : null}
            </View>
            {status.added ? (
              <View style={styles.added}>
                <Ionicons name="checkmark" size={18} color={colors.accent} />
                <AppText variant="label" color={colors.accent} style={styles.shrink}>
                  {status.group && status.group.name !== name ? t('templates.addedAs', { group: status.group.name }) : t('templates.added')}
                </AppText>
              </View>
            ) : null}
            {complete ? null : (
              <Button
                variant="secondary"
                label={label}
                accessibilityLabel={`${name}, ${label}`}
                onPress={() => router.push({ pathname: '/more/template/[key]', params: { key: template.key } })}
              />
            )}
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.sm, paddingVertical: spacing.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, maxWidth: '100%' },
  shrink: { flexShrink: 1 },
  added: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, minHeight: TOUCH_TARGET },
});
