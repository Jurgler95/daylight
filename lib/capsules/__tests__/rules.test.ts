import type { DateString } from '@/lib/dates';

import {
  BODY_MAX_LENGTH,
  CAPSULE_MONTHS,
  capsuleProblem,
  capsuleState,
  cleanItems,
  defaultTerm,
  earliestOpenOn,
  latestOpenOn,
  newYearCardDue,
  newYearGreeting,
  openOnOf,
  openOnProblem,
  replyTerm,
  suggestedTerms,
} from '../rules';

const day = (value: string) => value as DateString;
const TODAY = day('2026-12-09');

describe('state', () => {
  it('follows from the dates and today', () => {
    const closed = { opened_at: null, open_on: '2027-03-09' };
    expect(capsuleState(closed, day('2027-03-08'))).toBe('sealed');
    expect(capsuleState(closed, day('2027-03-09'))).toBe('due');
    expect(capsuleState(closed, day('2028-01-01'))).toBe('due');
    // Opened stays opened, also with the clock set back.
    expect(capsuleState({ ...closed, opened_at: '2027-03-09T18:00:00.000Z' }, day('2027-01-01'))).toBe('opened');
  });
});

describe('time until it opens', () => {
  it('counts calendar months and stays inside the month at its end', () => {
    expect(openOnOf({ kind: 'months', months: 12 }, TODAY)).toBe('2027-12-09');
    expect(openOnOf({ kind: 'months', months: 1 }, day('2027-01-31'))).toBe('2027-02-28');
    expect(openOnOf({ kind: 'months', months: 1 }, day('2028-01-31'))).toBe('2028-02-29');
    expect(openOnOf({ kind: 'months', months: 12 }, day('2028-02-29'))).toBe('2029-02-28');
    expect(openOnOf({ kind: 'date', date: day('2027-05-05') }, TODAY)).toBe('2027-05-05');
  });

  it('is at least 7 days and at most 10 years', () => {
    expect(openOnProblem('2026-12-15', TODAY)).toBe('tooSoon');
    expect(openOnProblem('2026-12-16', TODAY)).toBeNull();
    expect(openOnProblem('2036-12-09', TODAY)).toBeNull();
    expect(openOnProblem('2036-12-10', TODAY)).toBe('tooLate');
    expect(openOnProblem('2027-02-30', TODAY)).toBe('invalidDate');
    expect(earliestOpenOn(TODAY)).toBe('2026-12-16');
    expect(latestOpenOn(day('2028-02-29'))).toBe('2038-02-28');
  });

  it('allows every suggestion on any day of a year', () => {
    for (let time = Date.UTC(2027, 0, 1); time < Date.UTC(2028, 11, 31); time += 86_400_000) {
      const today = day(new Date(time).toISOString().slice(0, 10));
      for (const term of suggestedTerms(today)) expect(openOnProblem(openOnOf(term, today), today)).toBeNull();
    }
  });

  it('starts with 3 months for the first letter and a year after that', () => {
    expect(defaultTerm(TODAY, true)).toEqual({ kind: 'months', months: 3 });
    expect(defaultTerm(TODAY, false)).toEqual({ kind: 'months', months: 12 });
  });
});

describe('new year', () => {
  it('runs from 26 December to 6 January', () => {
    expect(newYearGreeting(day('2026-12-25'))).toBeNull();
    expect(newYearGreeting(day('2026-12-26'))).toEqual({ year: 2027, openOn: '2028-01-01' });
    expect(newYearGreeting(day('2026-12-31'))).toEqual({ year: 2027, openOn: '2028-01-01' });
    expect(newYearGreeting(day('2027-01-01'))).toEqual({ year: 2027, openOn: '2028-01-01' });
    expect(newYearGreeting(day('2027-01-06'))).toEqual({ year: 2027, openOn: '2028-01-01' });
    expect(newYearGreeting(day('2027-01-07'))).toBeNull();
  });

  it('suggests its date first and chooses it, for the first letter too', () => {
    const date = { kind: 'date', date: '2028-01-01' };
    expect(suggestedTerms(day('2026-12-26'))[0]).toEqual(date);
    expect(suggestedTerms(day('2026-12-26'))).toHaveLength(CAPSULE_MONTHS.length + 1);
    expect(suggestedTerms(TODAY)).toEqual(CAPSULE_MONTHS.map((months) => ({ kind: 'months', months })));
    expect(defaultTerm(day('2027-01-06'), true)).toEqual(date);
    expect(defaultTerm(day('2026-12-26'), false)).toEqual(date);
  });

  it('keeps the card away once put away, across the turn of the year, until the next one', () => {
    expect(newYearCardDue(day('2026-12-27'), null)).toBe(true);
    expect(newYearCardDue(day('2026-12-27'), 2027)).toBe(false);
    expect(newYearCardDue(day('2027-01-02'), 2027)).toBe(false);
    expect(newYearCardDue(day('2027-12-26'), 2027)).toBe(true);
    expect(newYearCardDue(day('2027-01-07'), null)).toBe(false);
  });
});

describe('answer', () => {
  it('takes the suggestion the answered letter fell on', () => {
    expect(replyTerm({ written_on: '2026-12-09', open_on: '2027-12-09' }, day('2027-12-10'))).toEqual({ kind: 'months', months: 12 });
    expect(replyTerm({ written_on: '2027-01-31', open_on: '2027-02-28' }, day('2027-03-01'))).toEqual({ kind: 'months', months: 1 });
  });

  it('otherwise takes the same number of days, within the limits', () => {
    expect(replyTerm({ written_on: '2027-02-01', open_on: '2027-02-21' }, day('2027-03-01'))).toEqual({ kind: 'date', date: '2027-03-21' });
    expect(replyTerm({ written_on: '2027-02-01', open_on: '2027-02-04' }, day('2027-03-01'))).toEqual({ kind: 'date', date: '2027-03-08' });
    expect(replyTerm({ written_on: '2010-02-01', open_on: '2027-02-04' }, day('2027-03-01'))).toEqual({ kind: 'date', date: '2037-03-01' });
  });

  it('suggests the new year around it', () => {
    expect(replyTerm({ written_on: '2026-12-26', open_on: '2028-01-01' }, day('2028-01-01'))).toEqual({ kind: 'date', date: '2029-01-01' });
  });
});

describe('content', () => {
  const content = { body: 'Hallo', open_on: '2027-12-09', predictions: [], questions: [], photos: [] };
  const problem = (patch: Partial<Record<keyof typeof content, unknown>>) => capsuleProblem({ ...content, ...patch } as typeof content, TODAY);

  it('drops empty lines', () => {
    expect(cleanItems([' eins ', '', '  ', 'zwei'])).toEqual(['eins', 'zwei']);
  });

  it('checks every limit at its edge', () => {
    expect(problem({})).toBeNull();
    expect(problem({ body: ' \n ' })).toBe('body');
    expect(problem({ body: ` ${'a'.repeat(BODY_MAX_LENGTH)} ` })).toBeNull();
    expect(problem({ body: 'a'.repeat(BODY_MAX_LENGTH + 1) })).toBe('bodyTooLong');
    expect(problem({ open_on: '2026-12-10' })).toBe('tooSoon');
    const five = ['1', '2', '3', '4', '5'];
    expect(problem({ predictions: [...five, ' '], questions: five })).toBeNull();
    expect(problem({ predictions: [...five, '6'] })).toBe('tooManyItems');
    expect(problem({ questions: [...five, '6'] })).toBe('tooManyItems');
    expect(problem({ questions: ['a'.repeat(200)] })).toBeNull();
    expect(problem({ questions: ['a'.repeat(201)] })).toBe('itemTooLong');
    expect(problem({ photos: ['a.jpg', 'b.jpg', 'c.jpg'] })).toBeNull();
    expect(problem({ photos: ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg'] })).toBe('tooManyPhotos');
  });
});
