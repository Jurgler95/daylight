import { capsuleMarks } from '../marks';

const closed = (open_on: string) => ({ open_on, opened_at: null });
const opened = (open_on: string) => ({ open_on, opened_at: '2027-02-03T10:00:00.000Z' });

describe('capsuleMarks', () => {
  it('puts every letter on the day it opens, an opened one too, whenever that was', () => {
    expect([...capsuleMarks([closed('2027-01-01'), opened('2026-12-24')])]).toEqual([
      ['2027-01-01', { closed: true, opened: false }],
      ['2026-12-24', { closed: false, opened: true }],
    ]);
  });

  it('knows a day with both', () => {
    expect(capsuleMarks([opened('2027-01-01'), closed('2027-01-01')]).get('2027-01-01')).toEqual({ closed: true, opened: true });
  });

  it('keeps the object of an unchanged day and gives a changed one a new one', () => {
    const before = capsuleMarks([closed('2027-01-01'), closed('2027-02-01')]);
    const after = capsuleMarks([opened('2027-01-01'), closed('2027-02-01')], before);
    expect(after.get('2027-02-01')).toBe(before.get('2027-02-01'));
    expect(after.get('2027-01-01')).toEqual({ closed: false, opened: true });
    expect(before.get('2027-01-01')).toEqual({ closed: true, opened: false });
  });
});
