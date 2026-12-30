import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { IconPicker } from '@/components/manage/IconPicker';
import { NameField } from '@/components/manage/NameField';
import { MoodBadge } from '@/components/mood/MoodBadge';
import { AppText, Button, Card, EmptyState, Screen, Segmented, ToggleRow } from '@/components/ui';
import { getDb } from '@/db';
import { assertMoodFree, getMood, moodUsage, updateMood } from '@/db/repositories/moods';
import { MOOD_LEVELS, type MoodLevel } from '@/db/schema';
import type { IconName } from '@/lib/icons';
import { useManageCheck, useManageWrite } from '@/lib/manage/useManageWrite';
import { useQuery } from '@/lib/store/dataVersion';
import { spacing, useTheme } from '@/lib/theme';

export default function MoodScreen() {
  const { t } = useTranslation();
  const { mood: moodColors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const moodId = Number(id);
  const write = useManageWrite();
  const check = useManageCheck();
  const mood = useQuery(() => getMood(getDb(), moodId), [moodId]);
  const uses = useQuery(() => moodUsage(getDb()).get(moodId) ?? 0, [moodId]);

  if (!mood) {
    return (
      <Screen back title={t('manage.moods')}>
        <EmptyState icon="help-circle-outline" label={t('manage.gone')} />
      </Screen>
    );
  }
  const level = mood.level as MoodLevel;

  // Entries take their level from the mood, so this recolours old ones too: ask first.
  const changeLevel = (next: MoodLevel) => {
    if (next === level) return;
    if (!check(() => assertMoodFree(getDb(), mood.id, mood.label, next))) return;
    Alert.alert(t('manage.levelChangeTitle', { level: next, name: mood.label }), t('manage.levelChangeBody', { level: next }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('manage.levelChange'), onPress: () => write(() => updateMood(getDb(), mood.id, { level: next })) },
    ]);
  };

  return (
    <Screen back title={mood.label}>
      <Card>
        <View style={styles.preview}>
          <MoodBadge level={level} icon={mood.icon as IconName} size={64} />
          <AppText muted>{t('manage.usage', { count: uses })}</AppText>
        </View>
        {uses > 0 ? (
          <Button variant="secondary" label={t('insights.activity.insights')} onPress={() => router.push({ pathname: '/mood/[level]', params: { level: String(level) } })} />
        ) : null}
        {/* Keyed on the id, so the field starts over if the route is reused for another mood. */}
        <NameField key={mood.id} label={t('manage.name')} value={mood.label} onCommit={(label) => write(() => updateMood(getDb(), mood.id, { label }))} />
        <Segmented
          label={t('manage.level')}
          options={[...MOOD_LEVELS].reverse().map((value) => ({ value, label: String(value) }))}
          value={level}
          onChange={changeLevel}
        />
        <IconPicker value={mood.icon as IconName} color={moodColors[level].strong} onChange={(icon) => write(() => updateMood(getDb(), mood.id, { icon }))} />
      </Card>
      <Card>
        <ToggleRow
          label={t('manage.archive')}
          hint={t('manage.archiveMoodHint')}
          value={mood.archived}
          onChange={(archived) => write(() => updateMood(getDb(), mood.id, { archived }))}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center', gap: spacing.sm },
});
