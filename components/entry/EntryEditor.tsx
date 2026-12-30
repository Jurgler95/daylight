import { Ionicons } from '@expo/vector-icons';
import { router, useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CheckInCard } from '@/components/experiments/CheckInCard';
import { MoodPicker } from '@/components/mood/MoodPicker';
import { TurningDayCard } from '@/components/turning/TurningDayCard';
import { AppText, Button, Card, CardMotion, EmptyState, ListRow, LogoBackdrop, TextField, ToggleRow } from '@/components/ui';
import { getDb } from '@/db';
import { createActivity, updateActivity } from '@/db/repositories/activities';
import { entryDetailsOnDateLatestFirst } from '@/db/repositories/entries';
import type { Activity } from '@/db/schema';
import { editorGroups, editorMoods } from '@/lib/catalog/catalog';
import { useCatalog } from '@/lib/catalog/useCatalog';
import { formatDayMonthYear, formatLong } from '@/lib/dates';
import { useToday } from '@/lib/dates/useToday';
import { useCollapsedGroups } from '@/lib/entry/collapsedGroups';
import { canTakeOver, pickValueSource, setScale, takeOverValues, toggleId } from '@/lib/entry/draft';
import { useEntryEditor, type EditorTarget } from '@/lib/entry/useEntryEditor';
import { useLockStore } from '@/lib/lock/store';
import { useManageWrite } from '@/lib/manage/useManageWrite';
import { useQuery } from '@/lib/store/dataVersion';
import { TOUCH_TARGET, spacing, useTheme } from '@/lib/theme';

import { ActivityGroupCard } from './ActivityGroupCard';
import { DateTimeRows } from './DateTimeRows';
import { PhotoField } from './PhotoField';
import { DurationInput } from './DurationInput';
import { NumberInput } from './NumberInput';
import { ScaleInput } from './ScaleInput';

/**
 * New and existing entries alike. Writes only on "Speichern"; leaving with changes (close button,
 * Android back, swipe) asks whether to save, discard or keep editing, so nothing typed is lost
 * without a decision. A draft left behind when Android ended the app is offered once on opening.
 */
export function EntryEditor({ target }: { target: EditorTarget }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const today = useToday();
  const catalog = useCatalog();
  const editor = useEntryEditor(target);
  const write = useManageWrite();
  const collapsed = useCollapsedGroups((s) => s.collapsed);
  const toggleCollapsed = useCollapsedGroups((s) => s.toggle);
  // "Werte von heute 14:30 übernehmen": a new entry offers the values of the day's last entry
  // that has any. Offered until used or until activities or scales are picked by hand, then gone
  // for good: a button coming and going above the chips would move them under the finger.
  const sourceDate = editor.isNew ? (editor.draft?.date ?? null) : null;
  const dayEntries = useQuery(() => (sourceDate ? entryDetailsOnDateLatestFirst(getDb(), sourceDate) : []), [sourceDate]);
  const [takeOverClosed, setTakeOverClosed] = useState(false);
  // Set right before a deliberate exit (saved or deleted), so the guard below lets it through.
  const leaving = useRef(false);
  // Not over the lock screen: the question waits until the app is unlocked.
  const locked = useLockStore((s) => s.locked);
  const offered = useRef(false);
  useEffect(() => {
    if (!editor.savedDraft || locked || offered.current) return;
    offered.current = true;
    Alert.alert(
      t('entry.draftTitle'),
      t('entry.draftBody'),
      [
        { text: t('entry.discard'), style: 'destructive', onPress: editor.discardSaved },
        { text: t('entry.draftContinue'), onPress: editor.resumeSaved },
      ],
      { cancelable: false },
    );
  }, [editor.savedDraft, locked]); // eslint-disable-line react-hooks/exhaustive-deps

  usePreventRemove(editor.dirty, ({ data }) => {
    if (leaving.current) {
      navigation.dispatch(data.action);
      return;
    }
    Alert.alert(t('entry.unsavedTitle'), undefined, [
      { text: t('entry.keepEditing'), style: 'cancel' },
      {
        text: t('entry.discard'),
        style: 'destructive',
        onPress: () => {
          editor.discard();
          navigation.dispatch(data.action);
        },
      },
      ...(editor.canSave
        ? [
            {
              text: t('entry.save'),
              onPress: () =>
                confirmTurningLoss(() => {
                  // Not saved (it was written already): stay.
                  if (editor.save()) navigation.dispatch(data.action);
                }),
            },
          ]
        : []),
    ]);
  });

  /** Moving the last entry of a turning point's day away takes the turning point with it: ask first. */
  const confirmTurningLoss = (then: () => void) => {
    const lost = editor.turningPointLostOnSave;
    if (!lost) return then();
    Alert.alert(t('entry.turningMoveTitle'), t('entry.turningLost', { title: lost.title }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('entry.turningMoveConfirm'), style: 'destructive', onPress: then },
    ]);
  };

  // Once only: a second tap while the modal closes would go back past the screen below.
  const leave = () => {
    if (leaving.current) return;
    leaving.current = true;
    router.back();
  };
  // A second tap on the close button, after the first one went through, would do the same.
  const close = () => {
    if (!leaving.current && navigation.isFocused()) router.back();
  };
  // Names still typed into a plus field, one commit per group. "Speichern" takes them first, then
  // saves on the next render, when the new activities are on the draft.
  const pendingNames = useRef(new Map<number, () => void>());
  const [saveQueued, setSaveQueued] = useState(false);
  const save = (namesTaken = false) => {
    if (!namesTaken && pendingNames.current.size > 0) {
      for (const commit of [...pendingNames.current.values()]) commit();
      setSaveQueued(true);
      return;
    }
    confirmTurningLoss(() => {
      if (editor.save()) leave();
    });
  };
  useEffect(() => {
    if (!saveQueued) return;
    setSaveQueued(false);
    save(true);
  }, [saveQueued]); // eslint-disable-line react-hooks/exhaustive-deps
  const lostOnDelete = editor.turningPointLostOnDelete;
  const remove = () =>
    Alert.alert(t('entry.deleteTitle'), lostOnDelete ? `${t('entry.deleteBody')} ${t('entry.turningLost', { title: lostOnDelete.title })}` : t('entry.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('entry.delete'),
        style: 'destructive',
        onPress: () => {
          if (leaving.current) return;
          editor.remove();
          leave();
        },
      },
    ]);

  const { draft } = editor;
  const header = (
    <View style={[styles.header, { paddingTop: insets.top + spacing.sm, borderBottomColor: colors.border }]}>
      <Pressable
        onPress={close}
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        style={({ pressed }) => [styles.close, { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.6 : 1 }]}
      >
        <Ionicons name="close" size={22} color={colors.text} />
      </Pressable>
      <View style={styles.flex}>
        <AppText variant="headline" accessibilityRole="header" numberOfLines={1}>
          {editor.isNew ? t('entry.newTitle') : t('entry.editTitle')}
        </AppText>
        {/* The draft's day, so it follows the date row below. Today needs no reminder. */}
        {draft && draft.date !== today ? (
          <AppText variant="caption" muted numberOfLines={1}>
            {draft.date.slice(0, 4) === today.slice(0, 4) ? formatLong(draft.date) : formatDayMonthYear(draft.date)}
          </AppText>
        ) : null}
      </View>
      {draft ? <Button label={t('entry.save')} disabled={!editor.canSave} onPress={() => save()} /> : null}
    </View>
  );

  if (!draft) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.background }]}>
        <LogoBackdrop />
        {header}
        <EmptyState icon="trash-outline" label={t('entry.gone')} />
      </View>
    );
  }

  const groups = editorGroups(catalog, draft.activity_ids);
  const takeOverAllowed = {
    activities: new Set(catalog.activities.filter((activity) => !activity.archived).map((activity) => activity.id)),
    scales: new Set(catalog.scales.filter((scale) => !scale.archived && scale.kind !== 'duration').map((scale) => scale.id)),
  };
  const valueSource = takeOverClosed ? undefined : pickValueSource(dayEntries ?? [], takeOverAllowed);
  const takeOver = valueSource && canTakeOver(draft, valueSource, takeOverAllowed) ? valueSource : null;
  /** A change of activities or scales by hand: the offer to take over is gone from then on. */
  const updateValues = (patch: Pick<Partial<typeof draft>, 'activity_ids' | 'scales'>) => {
    setTakeOverClosed(true);
    editor.update(patch);
  };
  // Created right away (it belongs to the catalog, not to this entry) and picked for this entry.
  // A name the group already has picks that activity instead of making a second one.
  const addActivity = (groupId: number, name: string) => {
    let created: Activity | undefined;
    if (!write(() => (created = createActivity(getDb(), { group_id: groupId, name })))) return false;
    const id = created?.id;
    if (id !== undefined && !draft.activity_ids.includes(id)) updateValues({ activity_ids: [...draft.activity_ids, id] });
    return true;
  };

  // Archiving belongs to the catalog too and happens at once. A chip picked on this entry stays
  // until taken off, like an archived activity on an old entry.
  const archiveActivity = (id: number) => {
    const activity = catalog.activityById.get(id);
    if (!activity) return;
    Alert.alert(
      t('entry.archiveActivity', { name: activity.name }),
      `${t('manage.archiveActivityHint')} ${t('entry.archiveActivityRestore', { more: t('tabs.settings'), activities: t('manage.activities') })}`,
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('manage.archive'), onPress: () => void write(() => updateActivity(getDb(), id, { archived: true })) },
      ],
    );
  };

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <LogoBackdrop />
      {header}
      {/* Scrolls the focused field, and the caret of a growing note, above the keyboard. */}
      <KeyboardAwareScrollView
        bottomOffset={spacing.xxxl}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxxl }]}
      >
        <CardMotion value>
          <Card>
            <MoodPicker moods={editorMoods(catalog, [draft.mood_id, editor.savedMoodId])} selected={draft.mood_id} onPick={(mood_id) => editor.update({ mood_id })} size={48} />
          </Card>

          <CheckInCard rows={editor.checkIns} date={draft.date} onTap={editor.tapCheckIn} />

          {takeOver ? (
            <Button
              variant="secondary"
              label={t(draft.date === today ? 'entry.takeOverToday' : 'entry.takeOverDay', { time: takeOver.time })}
              onPress={() => {
                const next = takeOverValues(draft, takeOver, takeOverAllowed);
                updateValues({ activity_ids: next.activity_ids, scales: next.scales });
              }}
            />
          ) : null}

          {groups.length > 0 ? (
            groups.map((item) => (
              <ActivityGroupCard
                key={item.group.id}
                item={item}
                selected={draft.activity_ids}
                collapsed={collapsed.includes(item.group.id)}
                selectedLabel={(count) => t('entry.selected', { count })}
                onToggleCollapsed={() => toggleCollapsed(item.group.id)}
                onToggle={(id) => updateValues({ activity_ids: toggleId(draft.activity_ids, id) })}
                addLabel={t('entry.addActivity', { group: item.group.name })}
                onAdd={(name) => addActivity(item.group.id, name)}
                onArchive={archiveActivity}
                onPending={(commit) => {
                  if (commit) pendingNames.current.set(item.group.id, commit);
                  else pendingNames.current.delete(item.group.id);
                }}
              />
            ))
          ) : (
            <Card tone="muted">
              <AppText muted>{t('entry.noActivities')}</AppText>
              <Button label={t('manage.activities')} variant="secondary" onPress={() => router.push('/more/activities')} />
            </Card>
          )}

          {catalog.scales.length > 0 ? (
            <Card>
              {catalog.scales.map((scale) =>
                scale.kind === 'duration' ? (
                  <DurationInput
                    key={scale.id}
                    label={scale.name}
                    value={draft.scales[scale.id] ?? null}
                    emptyLabel={t('entry.scaleEmpty')}
                    onChange={(value) => updateValues({ scales: setScale(draft.scales, scale.id, value) })}
                  />
                ) : scale.kind === 'number' ? (
                  <NumberInput
                    key={scale.id}
                    label={scale.name}
                    value={draft.scales[scale.id] ?? null}
                    unit={scale.unit}
                    decimals={scale.decimals}
                    invalidLabel={t('entry.numberInvalid')}
                    tooPreciseLabel={scale.decimals === 0 ? t('entry.numberWhole') : t('entry.numberDecimals', { count: scale.decimals })}
                    onChange={(value) => updateValues({ scales: setScale(draft.scales, scale.id, value) })}
                  />
                ) : (
                  <ScaleInput
                    key={scale.id}
                    label={scale.name}
                    min={scale.min}
                    max={scale.max}
                    value={draft.scales[scale.id] ?? null}
                    valueLabel={(value) => t('entry.scaleValue', { value, max: scale.max })}
                    emptyLabel={t('entry.scaleEmpty')}
                    onChange={(value) => updateValues({ scales: setScale(draft.scales, scale.id, value) })}
                  />
                ),
              )}
            </Card>
          ) : null}

          <Card>
            <TextField label={t('entry.note')} value={draft.note} multiline onChangeText={(note) => editor.update({ note })} />
          </Card>

          <PhotoField photos={draft.photos} onChange={(photos) => editor.update({ photos })} />

          <Card>
            <DateTimeRows
              date={draft.date}
              time={draft.time}
              maxDate={today}
              dateLabel={t('entry.date')}
              timeLabel={t('entry.time')}
              onChange={(patch) => editor.update(patch)}
            />
            {/* Belongs to the day, not to this entry, and is written with "Speichern" like the rest. */}
            <ToggleRow label={t('entry.markDay')} hint={t('entry.markDayHint')} value={editor.marked} onChange={(marked) => editor.update({ marked })} />
          </Card>

          {/* The day's turning point, or a way to set one, while the entry stays on its day. The editor
              stays open underneath, like on the way to the activities. */}
          {editor.savedDate !== null && draft.date === editor.savedDate ? <TurningDayCard date={editor.savedDate} /> : null}

          {/* A quiet way to what else a day can hold. The draft stays open underneath, and a new
              scale or activity shows up here on the way back. */}
          <Card tone="muted">
            <ListRow icon="pricetags-outline" label={t('entry.manageActivities')} onPress={() => router.push('/more/activities')} />
            <ListRow icon="options-outline" label={t('entry.manageScales')} onPress={() => router.push('/more/scales')} />
          </Card>

          {!editor.isNew ? <Button label={t('entry.delete')} variant="ghost" onPress={remove} /> : null}
        </CardMotion>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  close: { width: TOUCH_TARGET, height: TOUCH_TARGET, borderRadius: TOUCH_TARGET / 2, alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.lg, gap: spacing.lg },
});
