import { crackPath } from '../crack';

it('breaks the seal along one line, so both halves fit together', () => {
  const line = (side: 'left' | 'right') => crackPath(64, side).split(' L').slice(1, -1);
  expect(line('left')).toEqual(line('right'));
  expect(crackPath(64, 'left').startsWith('M0 0')).toBe(true);
  expect(crackPath(64, 'right').startsWith('M64 0')).toBe(true);
});
