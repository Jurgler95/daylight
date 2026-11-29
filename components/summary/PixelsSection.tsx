import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';
import Svg from 'react-native-svg';

import { InsightCard } from '@/components/insights/InsightCard';
import { PixelCells } from '@/components/insights/PixelCells';
import { PixelsFullscreen } from '@/components/insights/PixelsFullscreen';
import type { MoodLevel } from '@/db/schema';
import { levelMood, type Catalog } from '@/lib/catalog/catalog';
import type { DateString } from '@/lib/dates';
import { pixelsSpoken } from '@/lib/insights';
import type { YearSummary } from '@/lib/summary';

import { ShareButton } from './share';

const PIXEL_ROWS = 12;

interface Props {
  summary: YearSummary;
  catalog: Catalog;
  today: DateString;
  openDay: (date: DateString) => void;
}

/** The year in pixels, small; tapping opens the large view with its own PNG export. */
export function PixelsSection({ summary, catalog, today, openDay }: Props) {
  const { t } = useTranslation();
  const [width, setWidth] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const close = useCallback(() => setExpanded(false), []);
  const cell = Math.max(3, Math.floor(width / 31));
  const label = (level: MoodLevel) => levelMood(catalog, level).label;
  const spoken = pixelsSpoken(t, summary.pixels, label);
  return (
    <InsightCard title={t('insights.pixels.title')} action={<ShareButton section="pixels" />}>
      <Pressable
        onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
        onPress={() => setExpanded(true)}
        accessibilityRole="button"
        accessibilityLabel={`${t('insights.pixels.expand')}. ${spoken}`}
        style={{ height: width > 0 ? cell * PIXEL_ROWS : 0 }}
      >
        {width > 0 ? (
          <Svg width={width} height={cell * PIXEL_ROWS}>
            <PixelCells months={summary.pixels} cell={cell} gap={1} maxRadius={2} />
          </Svg>
        ) : null}
      </Pressable>
      {expanded ? (
        <PixelsFullscreen
          visible
          onClose={close}
          year={summary.period.year}
          years={[summary.period.year]}
          onYear={() => undefined}
          months={summary.pixels}
          today={today}
          title={t('insights.pixels.title')}
          moodLabel={label}
          summary={spoken}
          onOpen={openDay}
        />
      ) : null}
    </InsightCard>
  );
}
