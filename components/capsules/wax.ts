/** The outline of a wax seal, pure: a drop pressed flat, never quite round, the same every time. */

export const WAX_POINTS = 48;

/** Distance of the edge from the middle at `angle`, for a seal of radius `r`. */
export function waxRadius(r: number, angle: number): number {
  return r * (1 + 0.05 * Math.sin(3 * angle + 0.6) + 0.035 * Math.sin(5 * angle + 2));
}

/** The farthest the edge can reach, so a seal of a given size never leaves its box. */
export const WAX_REACH = 1.085;

export function waxPoints(r: number, cx: number, cy: number): [number, number][] {
  return Array.from({ length: WAX_POINTS }, (_, i) => {
    const angle = (i / WAX_POINTS) * 2 * Math.PI;
    const radius = waxRadius(r, angle);
    return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
  });
}

/** Closed path through the middle of every edge, so 48 points read as one soft line. */
export function waxPath(r: number, cx: number, cy: number): string {
  const points = waxPoints(r, cx, cy);
  const middle = (i: number) => {
    const a = points[i % WAX_POINTS]!;
    const b = points[(i + 1) % WAX_POINTS]!;
    return `${((a[0] + b[0]) / 2).toFixed(2)} ${((a[1] + b[1]) / 2).toFixed(2)}`;
  };
  const curves = points.map((_, i) => {
    const control = points[(i + 1) % WAX_POINTS]!;
    return `Q${control[0].toFixed(2)} ${control[1].toFixed(2)} ${middle(i + 1)}`;
  });
  return `M${middle(0)} ${curves.join(' ')} Z`;
}

/** The crack from top to bottom, as shares of the seal's box. Both halves are cut along it. */
const CRACK = [
  [0.53, 0],
  [0.46, 0.17],
  [0.56, 0.33],
  [0.44, 0.52],
  [0.55, 0.69],
  [0.47, 0.84],
  [0.52, 1],
] as const;

/** One side of the box of `size` left or right of the crack. */
export function crackPath(size: number, side: 'left' | 'right'): string {
  const edge = side === 'left' ? 0 : size;
  const line = CRACK.map(([x, y]) => `L${(x * size).toFixed(2)} ${(y * size).toFixed(2)}`).join(' ');
  return `M${edge} 0 ${line} L${edge} ${size} Z`;
}
