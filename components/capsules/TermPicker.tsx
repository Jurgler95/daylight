import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { AppText, PressableScale } from '@/components/ui';
import { earliestOpenOn, latestOpenOn, openOnOf, suggestedTerms, type CapsuleTerm } from '@/lib/capsules/rules';
import { formatDayMonthYear, toDateString, toLocalDate, type DateString } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { radius, spacing } from '@/lib/theme';

import { CHIP_FILL, usePost } from './post';

const sameTerm = (a: CapsuleTerm | null, b: CapsuleTerm) =>
  a !== null && (a.kind === 'months' ? b.kind === 'months' && a.months === b.months : b.kind === 'date' && a.date === b.date);

function termLabel(t: TFunction, term: CapsuleTerm): string {
  if (term.kind === 'date') return formatDayMonthYear(term.date);
  return term.months % 12 === 0 ? t('capsules.write.years', { count: term.months / 12 }) : t('capsules.write.months', { count: term.months });
}

interface Props {
  term: CapsuleTerm | null;
  today: DateString;
  onChange: (term: CapsuleTerm) => void;
}

/** "Wann darf er aufgehen?": the suggested times, any other day, and the day that comes out of it. */
export function TermPicker({ term, today, onChange }: Props) {
  const { t } = useTranslation();
  const post = usePost();
  const [iosOpen, setIosOpen] = useState(false);
  const suggested = suggestedTerms(today);
  const custom = term !== null && !suggested.some((choice) => sameTerm(term, choice));
  const min = earliestOpenOn(today);
  const max = latestOpenOn(today);
  const value = toLocalDate(term ? openOnOf(term, today) : min);

  const commit = (picked?: Date) => {
    if (!picked) return;
    const day = toDateString(picked);
    onChange({ kind: 'date', date: day < min ? min : day > max ? max : day });
  };
  const openCalendar = () => {
    if (Platform.OS !== 'android') return setIosOpen((open) => !open);
    DateTimePickerAndroid.open({
      value,
      mode: 'date',
      minimumDate: toLocalDate(min, '00:00'),
      maximumDate: toLocalDate(max, '23:59'),
      onChange: (event, picked) => {
        if (event.type === 'set') commit(picked);
      },
    });
  };

  const chip = (key: string, label: string, selected: boolean, onPress: () => void) => (
    <PressableScale
      key={key}
      onPress={() => {
        haptics.on();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      style={[styles.chip, selected ? { backgroundColor: post.brass, borderColor: post.brass } : { backgroundColor: CHIP_FILL, borderColor: post.chipLine }]}
    >
      <AppText variant="label" color={selected ? post.onBrass : post.onDesk}>
        {label}
      </AppText>
    </PressableScale>
  );

  return (
    <View style={styles.root}>
      <AppText variant="headline" color={post.onDesk} accessibilityRole="header">
        {t('capsules.write.when')}
      </AppText>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {suggested.map((choice) => chip(choice.kind === 'date' ? choice.date : String(choice.months), termLabel(t, choice), sameTerm(term, choice), () => onChange(choice)))}
        {chip('custom', t('capsules.write.custom'), custom, openCalendar)}
      </View>
      {iosOpen ? <DateTimePicker value={value} mode="date" minimumDate={toLocalDate(min)} maximumDate={toLocalDate(max)} onChange={(_, date) => commit(date)} /> : null}
      <AppText color={term ? post.onDeskSoft : post.brass} accessibilityLiveRegion="polite">
        {term ? t('capsules.opensOn', { date: formatDayMonthYear(openOnOf(term, today)) }) : t('capsules.write.missingTerm')}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill, borderWidth: 1 },
});
