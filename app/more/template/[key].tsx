import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, ToastAndroid, View } from 'react-native';

import { AppText, Button, Card, Chip, EmptyState, Screen } from '@/components/ui';
import { getDb } from '@/db';
import { addTemplate, templateStatus, type TemplateItem, type TemplateStatus } from '@/db/repositories/templates';
import { haptics } from '@/lib/haptics';
import { currentLanguage } from '@/lib/i18n/language';
import { useManageWrite } from '@/lib/manage/useManageWrite';
import { useQuery } from '@/lib/store/dataVersion';
import { findTemplate, templateGroup, type GroupTemplate, type TemplateActivityKey } from '@/lib/templates/catalog';
import { templateSelection } from '@/lib/templates/selection';
import { TOUCH_TARGET, spacing, useTheme } from '@/lib/theme';

export default function TemplateScreen() {
  const { t } = useTranslation();
  const { key } = useLocalSearchParams<{ key: string }>();
  const template = findTemplate(key);
  if (!template) {
    return (
      <Screen back title={t('templates.title')}>
        <EmptyState icon="help-circle-outline" label={t('manage.gone')} />
      </Screen>
    );
  }
  return <TemplatePicker key={template.key} template={template} />;
}

/**
 * What starts out chosen is up to `templateSelection`. What the template's own group has is listed
 * apart, nothing to choose there.
 */
function TemplatePicker({ template }: { template: GroupTemplate }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const write = useManageWrite();
  const { name } = templateGroup(template.key);
  const status = useQuery(() => templateStatus(getDb(), template), [template, currentLanguage()]);
  // The page as it was when it was finished: it slides away as it stood instead of emptying on the way.
  const [left, setLeft] = useState<TemplateStatus | null>(null);
  const { items, group, mood, added } = left ?? status;
  // Only what was tapped, so the start follows the journal.
  const [tapped, setTapped] = useState<Partial<Record<TemplateActivityKey, boolean>>>({});
  const done = useRef(false);

  const { open, preselected, selectable } = templateSelection({ added, items });
  const present = items.filter((item) => item.state === 'present');
  const isChosen = (item: TemplateItem) => tapped[item.key] ?? preselected.includes(item);
  const chosen = open.filter(isChosen);
  const selectSome = added ? 'templates.selectRest' : 'templates.selectSuggested';
  const selectLabel = selectable.length < open.length ? selectSome : 'templates.selectAll';
  const noteOf = ({ state, other }: TemplateItem) => {
    if (other) return t(other.archived ? 'templates.elsewhereArchived' : 'templates.elsewhere', { group: other.group });
    return state === 'archived' ? t('templates.archived') : null;
  };
  const toggleAll = () => {
    haptics.tick();
    setTapped(Object.fromEntries(open.map((item) => [item.key, chosen.length === 0 && selectable.includes(item)])));
  };
  const add = () => {
    // The page stays on screen while it slides away; a second tap must not leave another page.
    if (done.current || chosen.length === 0) return;
    if (!write(() => addTemplate(getDb(), template.key, chosen.map((item) => item.key)))) return;
    done.current = true;
    setLeft(status);
    if (Platform.OS === 'android') ToastAndroid.show(group ? t('templates.toastInto', { group: group.name }) : t('templates.toast', { name }), ToastAndroid.SHORT);
    router.dismissTo('/more/activities');
  };

  return (
    <Screen
      back
      title={name}
      footer={
        open.length > 0 ? (
          <Button label={chosen.length === 0 ? t('templates.nothing') : t('templates.add', { count: chosen.length })} disabled={chosen.length === 0} onPress={add} />
        ) : undefined
      }
    >
      {open.length > 0 ? (
        <>
          <AppText muted>{t('templates.hint')}</AppText>
          {group ? <AppText muted>{t(group.archived ? 'templates.comesBack' : 'templates.into', { group: group.name })}</AppText> : null}
          <Card>
            <View style={styles.head}>
              <AppText variant="label" style={styles.flex}>
                {t('templates.chosen', { chosen: chosen.length, total: open.length })}
              </AppText>
              <Pressable onPress={toggleAll} accessibilityRole="button" style={({ pressed }) => [styles.toggle, { opacity: pressed ? 0.6 : 1 }]}>
                <AppText variant="label" color={colors.accent}>
                  {t(chosen.length === 0 ? selectLabel : 'templates.deselectAll')}
                </AppText>
              </Pressable>
            </View>
            <View style={styles.chips}>
              {open.map((item) => {
                const selected = isChosen(item);
                const note = noteOf(item);
                return (
                  <View key={item.key} style={styles.item}>
                    <Chip
                      label={item.name}
                      accessibilityLabel={note ? `${item.name}, ${note}` : undefined}
                      icon={item.icon}
                      selected={selected}
                      onPress={() => setTapped((before) => ({ ...before, [item.key]: !selected }))}
                    />
                    {note ? (
                      <AppText variant="caption" muted style={styles.note} importantForAccessibility="no">
                        {note}
                      </AppText>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </Card>
          {mood === 'marked' ? (
            <Card tone="muted">
              <AppText variant="label">{t('manage.describesMood')}</AppText>
              <AppText muted>{t('templates.marked')}</AppText>
            </Card>
          ) : null}
          {mood === 'unmarked' ? (
            <Card tone="muted">
              <AppText muted>{t('templates.unmarked', { group: group?.name, label: t('manage.describesMood') })}</AppText>
            </Card>
          ) : null}
        </>
      ) : null}
      {present.length > 0 ? (
        <Card tone="muted">
          <AppText variant="label">{t('templates.present')}</AppText>
          <AppText muted>{present.map((item) => item.name).join(', ')}</AppText>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  toggle: { minHeight: TOUCH_TARGET, justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  item: { maxWidth: '100%', gap: spacing.xs },
  note: { paddingHorizontal: spacing.lg },
});
