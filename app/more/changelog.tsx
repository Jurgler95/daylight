import Constants from 'expo-constants';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card, Screen } from '@/components/ui';
import { changesIn, type Release } from '@/lib/changelog';
import { groupForChangelog } from '@/lib/changelog/whatsNew';
import { formatLong, isDateString } from '@/lib/dates';
import { currentLanguage } from '@/lib/i18n/language';
import { spacing, TOUCH_TARGET, useTheme } from '@/lib/theme';

/**
 * Every version, newest first. A store release sums up the GitHub-only versions since the store
 * release before it; those fold away under it and open on a tap.
 */
export default function ChangelogScreen() {
  const { t } = useTranslation();
  const current = Constants.expoConfig?.version;

  return (
    <Screen back title={t('changelog.title')} backLabel={t('common.back')}>
      {groupForChangelog().map(({ release, included }) => (
        <Card key={release.version} tone={release.version === current ? 'accent' : 'surface'}>
          <Entry release={release} />
          {included.length > 0 ? <Included releases={included} current={current} /> : null}
        </Card>
      ))}
    </Screen>
  );
}

function Entry({ release, small = false }: { release: Release; small?: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <View style={styles.header}>
        <AppText variant={small ? 'label' : 'headline'}>{t('changelog.version', { version: release.version })}</AppText>
        <AppText variant="caption" muted>
          {isDateString(release.date) ? formatLong(release.date) : release.date}
        </AppText>
      </View>
      {changesIn(release, currentLanguage()).map((change) => (
        <View key={change} style={styles.bullet}>
          <AppText muted>{'•'}</AppText>
          <AppText style={styles.text}>{change}</AppText>
        </View>
      ))}
    </>
  );
}

function Included({ releases, current }: { releases: Release[]; current: string | undefined }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(() => releases.some((r) => r.version === current));
  const newest = releases[0]?.version ?? '';
  const oldest = releases[releases.length - 1]?.version ?? newest;

  return (
    <View style={[styles.included, { borderTopColor: colors.border }]}>
      <AppText variant="caption" muted>
        {releases.length === 1 ? t('changelog.includesOne', { version: oldest }) : t('changelog.includesRange', { from: oldest, to: newest })}
      </AppText>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.toggle, { opacity: pressed ? 0.6 : 1 }]}
      >
        <AppText color={colors.accent}>{open ? t('changelog.hideIncluded') : t('changelog.showIncluded')}</AppText>
      </Pressable>
      {open
        ? releases.map((release) => (
            <View key={release.version} style={styles.sub}>
              <Entry release={release} small />
            </View>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.xs },
  bullet: { flexDirection: 'row', gap: spacing.sm },
  text: { flex: 1 },
  included: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm, gap: spacing.xs },
  toggle: { minHeight: TOUCH_TARGET, justifyContent: 'center' },
  sub: { gap: spacing.xs, marginTop: spacing.sm },
});
