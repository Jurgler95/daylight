import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { CapsuleRow } from '@/components/capsules/CapsuleRow';
import { MiniEnvelope } from '@/components/capsules/MiniEnvelope';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { getDb } from '@/db';
import type { Capsule, OpenedCapsule } from '@/db/repositories/capsules';
import { listCapsuleDrafts, removeCapsuleDraft, type CapsuleDraftKey } from '@/lib/capsules/draft';
import { capsuleDraftStorage } from '@/lib/capsules/draftFile';
import { capsuleState } from '@/lib/capsules/rules';
import { useCapsules } from '@/lib/capsules/useCapsules';
import { formatDayMonthYear, type DateString } from '@/lib/dates';
import { useToday } from '@/lib/dates/useToday';
import { keptPhotoNames } from '@/lib/export/undoFile';
import { upper } from '@/lib/i18n/language';
import { filePhotoStore } from '@/lib/photos/fileStore';
import { sweepPhotos } from '@/lib/photos/store';
import { spacing } from '@/lib/theme';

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
      <Section title={t('capsules.list.due')} capsules={due} today={today} />
      <Section title={t('capsules.list.sealed')} capsules={sealed} today={today} />
      <Section title={t('capsules.list.opened')} capsules={opened} today={today} />
    </Screen>
  );
}

function Section({ title, capsules, today }: { title: string; capsules: readonly Capsule[]; today: DateString }) {
  if (capsules.length === 0) return null;
  return (
    <Card>
      <AppText variant="caption" muted accessibilityRole="header">
        {upper(title)}
      </AppText>
      {capsules.map((capsule) => (
        <CapsuleRow key={capsule.id} capsule={capsule} today={today} />
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xxl, paddingHorizontal: spacing.lg },
  emptyText: { textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  action: { flexGrow: 1 },
});
