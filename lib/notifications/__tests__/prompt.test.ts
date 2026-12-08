import { REMINDER_CARD_DAYS, shouldOfferReminder, shouldOfferReminderCard, type CardInput, type PromptInput } from '../prompt';

const input = (overrides: Partial<PromptInput> = {}): PromptInput => ({
  available: true,
  reminderEnabled: false,
  promptDone: false,
  pathname: '/',
  entryDays: 1,
  ...overrides,
});

describe('shouldOfferReminder', () => {
  it('offers the reminder on "Heute" to whoever has not answered yet', () => {
    expect(shouldOfferReminder(input())).toBe(true);
  });

  it('waits for the first entry: before it there is nothing to be reminded of', () => {
    expect(shouldOfferReminder(input({ entryDays: 0 }))).toBe(false);
  });

  it('never asks again once answered', () => {
    expect(shouldOfferReminder(input({ promptDone: true }))).toBe(false);
  });

  it('never asks whoever has the reminder on already', () => {
    expect(shouldOfferReminder(input({ reminderEnabled: true }))).toBe(false);
  });

  it('waits for "Heute": not over the editor, an import or a settings page', () => {
    for (const pathname of ['/entry/new', '/more/import', '/more/reminders', '/calendar']) {
      expect(shouldOfferReminder(input({ pathname }))).toBe(false);
    }
  });

  it('stays away where reminders cannot be set', () => {
    expect(shouldOfferReminder(input({ available: false }))).toBe(false);
  });
});

const card = (overrides: Partial<CardInput> = {}): CardInput => ({
  available: true,
  reminderEnabled: false,
  promptDone: true,
  cardDone: false,
  entryDays: REMINDER_CARD_DAYS,
  ...overrides,
});

describe('shouldOfferReminderCard', () => {
  it('offers it once more to whoever said "Später", after a few days with an entry', () => {
    expect(shouldOfferReminderCard(card())).toBe(true);
    expect(shouldOfferReminderCard(card({ entryDays: REMINDER_CARD_DAYS - 1 }))).toBe(false);
  });

  it('never before the sheet was answered, and never after the card was', () => {
    expect(shouldOfferReminderCard(card({ promptDone: false }))).toBe(false);
    expect(shouldOfferReminderCard(card({ cardDone: true }))).toBe(false);
  });

  it('never to whoever has the reminder on, nor where reminders cannot be set', () => {
    expect(shouldOfferReminderCard(card({ reminderEnabled: true }))).toBe(false);
    expect(shouldOfferReminderCard(card({ available: false }))).toBe(false);
  });
});
