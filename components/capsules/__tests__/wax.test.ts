import { crackPath, WAX_POINTS, WAX_REACH, waxPath, waxPoints, waxRadius } from '../wax';

const distance = ([x, y]: [number, number], cx: number, cy: number) => Math.hypot(x - cx, y - cy);

describe('the outline of the seal', () => {
  it('has 48 points on a slightly uneven edge, the same every time', () => {
    const points = waxPoints(30, 32, 32);
    expect(points).toHaveLength(WAX_POINTS);
    expect(WAX_POINTS).toBe(48);
    expect(waxRadius(30, 0)).toBeCloseTo(30 * (1 + 0.05 * Math.sin(0.6) + 0.035 * Math.sin(2)));
    const radii = points.map((point) => distance(point, 32, 32));
    expect(Math.max(...radii)).toBeLessThanOrEqual(30 * WAX_REACH);
    expect(Math.min(...radii)).toBeGreaterThanOrEqual(30 * (2 - WAX_REACH));
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(1);
    expect(waxPath(30, 32, 32)).toBe(waxPath(30, 32, 32));
    expect(waxPath(30, 32, 32)).not.toContain('NaN');
  });

  it('breaks along one line, so both halves fit together', () => {
    const line = (side: 'left' | 'right') => crackPath(64, side).split(' L').slice(1, -1);
    expect(line('left')).toEqual(line('right'));
    expect(crackPath(64, 'left').startsWith('M0 0')).toBe(true);
    expect(crackPath(64, 'right').startsWith('M64 0')).toBe(true);
  });
});
