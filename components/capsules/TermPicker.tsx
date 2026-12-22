import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { AppText, Chip } from '@/components/ui';
import { earliestOpenOn, latestOpenOn, openOnOf, suggestedTerms, type CapsuleTerm } from '@/lib/capsules/rules';
import { formatDayMonthYear, toDateString, toLocalDate, type DateString } from '@/lib/dates';
import { spacing, useTheme } from '@/lib/theme';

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
  const { colors } = useTheme();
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

  return (
    <View style={styles.root}>
      <AppText variant="headline" accessibilityRole="header">
        {t('capsules.write.when')}
      </AppText>
      <View style={styles.chips}>
        {suggested.map((choice) => (
          <Chip
            key={choice.kind === 'date' ? choice.date : choice.months}
            label={termLabel(t, choice)}
            selected={sameTerm(term, choice)}
            onPress={() => onChange(choice)}
          />
        ))}
        <Chip label={t('capsules.write.custom')} selected={custom} onPress={openCalendar} />
      </View>
      {iosOpen ? <DateTimePicker value={value} mode="date" minimumDate={toLocalDate(min)} maximumDate={toLocalDate(max)} onChange={(_, date) => commit(date)} /> : null}
      <AppText variant="label" color={term ? colors.textMuted : colors.danger} accessibilityLiveRegion="polite">
        {term ? t('capsules.opensOn', { date: formatDayMonthYear(openOnOf(term, today)) }) : t('capsules.write.missingTerm')}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
