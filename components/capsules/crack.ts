/** The crack through the seal from top to bottom, as shares of its box. Both halves are cut along it. */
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
