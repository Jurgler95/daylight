import { Rect } from 'react-native-svg';

import type { DateString } from '@/lib/dates';
import type { PixelMonth } from '@/lib/insights';
import { useTheme } from '@/lib/theme';

interface Props {
  months: readonly PixelMonth[];
  /** Side of a cell including the gap. */
  cell: number;
  gap: number;
  /** Corner radius at most; small cells get a quarter of their side. */
  maxRadius: number;
  /** Room left of the cells, e.g. for month labels. */
  left?: number;
  /** Days after this one are drawn faint. */
  today?: DateString;
}

/** The year in pixels as twelve rows of day cells in the mood colour, for inside an `Svg`. */
export function PixelCells({ months, cell, gap, maxRadius, left = 0, today }: Props) {
  const { colors, mood } = useTheme();
  return months.flatMap((month, row) =>
    month.levels.map((level, col) => {
      const date = `${month.month.slice(0, 8)}${String(col + 1).padStart(2, '0')}`;
      return (
        <Rect
          key={date}
          x={left + col * cell}
          y={row * cell}
          width={cell - gap}
          height={cell - gap}
          rx={Math.min(maxRadius, cell / 4)}
          fill={level ? mood[level].strong : colors.surfaceMuted}
          opacity={today && date > today ? 0.4 : 1}
        />
      );
    }),
  );
}
