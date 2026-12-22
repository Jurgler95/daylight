import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { MiniEnvelope } from '@/components/capsules/MiniEnvelope';
import { openedOn } from '@/components/capsules/OpenedLetter';
import { AppText, Button, Card, PressableScale, Screen } from '@/components/ui';
import { getDb } from '@/db';
import type { Capsule, OpenedCapsule } from '@/db/repositories/capsules';
import { listCapsuleDrafts, removeCapsuleDraft, type CapsuleDraftKey } from '@/lib/capsules/draft';
import { capsuleDraftStorage } from '@/lib/capsules/draftFile';
import { capsuleState } from '@/lib/capsules/rules';
import { useCapsules } from '@/lib/capsules/useCapsules';
import { formatDayMonthYear } from '@/lib/dates';
import { useToday } from '@/lib/dates/useToday';
import { keptPhotoNames } from '@/lib/export/undoFile';
import { haptics } from '@/lib/haptics';
import { upper } from '@/lib/i18n/language';
import { filePhotoStore } from '@/lib/photos/fileStore';
import { sweepPhotos } from '@/lib/photos/store';
import { TOUCH_TARGET, spacing, useTheme } from '@/lib/theme';

const write = (reply: number | null) => router.push(reply === null ? '/capsule/new' : { pathname: '/capsule/new', params: { reply: String(reply) } });
const readDrafts = () => listCapsuleDrafts(capsuleDraftStorage, getDb());

/** "Mehr" › "Zeitkapseln": every letter to oneself, what is there first, then what is on its way. Never any content. */
export default function CapsulesScreen() {
  const { t } = useTranslation();
  const today = useToday();
  const capsules = useCapsules();
  // Not in the database, so read again whenever the writing screen was closed.
  const [drafts, setDrafts] = useState(readDrafts);
  useFocusEffect(useCallback(() => setDrafts(readDrafts()), []));

  const due = capsules.filter((capsule) => capsuleState(capsule, today) === 'due');
  const sealed = capsules.filter((capsule) => capsuleState(capsule, today) === 'sealed');
  const opened = capsules.filter((capsule): capsule is OpenedCapsule => capsule.opened_at !== null).sort((a, b) => b.opened_at.localeCompare(a.opened_at));
  const plainDraft = drafts.some((draft) => draft.reply_to === null);

  const discard = (key: CapsuleDraftKey) =>
    Alert.alert(t('capsules.list.discardTitle'), t('capsules.list.discardText'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('entry.discard'),
        style: 'destructive',
        onPress: () => {
          removeCapsuleDraft(capsuleDraftStorage, key);
          sweepPhotos(getDb(), filePhotoStore, keptPhotoNames());
          setDrafts(readDrafts());
        },
      },
    ]);

  const written = (id: number | null) => capsules.find((capsule) => capsule.id === id)?.written_on;

  return (
    <Screen back backLabel={t('common.back')} title={t('capsules.title')}>
      {capsules.length === 0 && drafts.length === 0 ? (
        <View style={styles.empty}>
          <MiniEnvelope width={112} />
          <AppText muted style={styles.emptyText}>
            {t('capsules.list.empty')}
          </AppText>
        </View>
      ) : null}
      {/* A draft that was begun is the new letter: one way to it, not two. */}
      {plainDraft ? null : <Button label={t('capsules.list.new')} onPress={() => write(null)} />}
      {drafts.map((draft) => {
        const answered = written(draft.reply_to);
        return (
          <Card key={draft.key}>
            <AppText variant="headline">{t('capsules.list.draft')}</AppText>
            <AppText muted>{answered ? t('capsules.replyTo', { date: formatDayMonthYear(answered) }) : t('capsules.list.draftHint')}</AppText>
            <View style={styles.actions}>
              <Button variant="secondary" label={t('entry.discard')} onPress={() => discard(draft.key)} style={styles.action} />
              <Button label={t('capsules.list.continue')} onPress={() => write(draft.reply_to)} style={styles.action} />
            </View>
          </Card>
        );
      })}
      <Section title={t('capsules.list.due')} capsules={due} line={() => t('capsules.letter.tapHere')} />
      <Section title={t('capsules.list.sealed')} capsules={sealed} line={(capsule) => t('capsules.opensOn', { date: formatDayMonthYear(capsule.open_on) })} />
      <Section
        title={t('capsules.list.opened')}
        capsules={opened}
        line={(capsule) => (capsule.opened_at === null ? '' : t('capsules.list.openedOn', { date: formatDayMonthYear(openedOn(capsule)) }))}
      />
    </Screen>
  );
}

function Section({ title, capsules, line }: { title: string; capsules: readonly Capsule[]; line: (capsule: Capsule) => string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (capsules.length === 0) return null;
  return (
    <Card>
      <AppText variant="caption" muted accessibilityRole="header">
        {upper(title)}
      </AppText>
      {capsules.map((capsule) => {
        const label = t('capsules.list.letter', { date: formatDayMonthYear(capsule.written_on) });
        const second = line(capsule);
        return (
          <PressableScale
            key={capsule.id}
            pressedScale={0.98}
            onPress={() => {
              haptics.tap();
              router.push({ pathname: '/capsule/[id]', params: { id: String(capsule.id) } });
            }}
            accessibilityRole="button"
            accessibilityLabel={`${label}, ${second}`}
            style={styles.row}
          >
            <MiniEnvelope open={capsule.opened_at !== null} />
            <View style={styles.text}>
              <AppText>{label}</AppText>
              <AppText variant="caption" muted>
                {second}
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </PressableScale>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xxl, paddingHorizontal: spacing.lg },
  emptyText: { textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  action: { flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, minHeight: TOUCH_TARGET + 16, paddingVertical: spacing.xs },
  text: { flex: 1, gap: 2 },
});
