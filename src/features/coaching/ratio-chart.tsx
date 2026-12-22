import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { loadZone } from '@/features/stats/metrics';
import { useZoneColors, zoneInfo } from '@/features/stats/stat-blocks';
import { formatShortDate } from '@/lib/format';
import { border, space, useTheme } from '@/theme';

import type { WeekRatio } from './history';

const HEIGHT = 150;
const LABEL_WIDTH = space[8];
const PAD = space[3];
const MARKER = 4;
const LINE = 1.75;
const OPTIMAL = { from: 0.8, to: 1.3 };
const HIGH = 1.5;

/** Load ratio at the end of each week, over the optimal zone. */
export function RatioChart({ weeks }: { weeks: WeekRatio[] }) {
  const { colors } = useTheme();
  const zoneColor = useZoneColors();
  const [width, setWidth] = useState(0);
  const max = Math.max(2, ...weeks.map((week) => week.ratio ?? 0));
  const plot = Math.max(1, width - LABEL_WIDTH - PAD);
  const x = (index: number) => LABEL_WIDTH + (weeks.length > 1 ? (index / (weeks.length - 1)) * plot : plot / 2);
  const y = (ratio: number) => PAD + (1 - ratio / max) * (HEIGHT - PAD * 2);
  // A week without a ratio breaks the line.
  const path = weeks
    .map(({ ratio }, index) =>
      ratio == null ? '' : `${index > 0 && weeks[index - 1].ratio != null ? 'L' : 'M'}${x(index).toFixed(1)} ${y(ratio).toFixed(1)}`,
    )
    .join('');
  const summary = weeks
    .map(({ monday, ratio }) =>
      `week of ${formatShortDate(monday)}: ${ratio == null ? 'not enough history' : `${ratio.toFixed(2)}, ${zoneInfo[loadZone(ratio)].label}`}`,
    )
    .join('; ');

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Load ratio, ${summary}`}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View style={styles.plot}>
        {width > 0 ? (
          <>
            <Svg width={width} height={HEIGHT}>
              <Rect
                x={LABEL_WIDTH}
                y={y(OPTIMAL.to)}
                width={plot + PAD}
                height={y(OPTIMAL.from) - y(OPTIMAL.to)}
                fill={colors.successSubtle}
              />
              <Line
                x1={LABEL_WIDTH}
                x2={width}
                y1={y(HIGH)}
                y2={y(HIGH)}
                stroke={colors.trackStrong}
                strokeWidth={border.hairline}
                strokeDasharray="2 6"
              />
              <Path d={path} stroke={colors.textSecondary} strokeWidth={LINE} strokeLinejoin="round" fill="none" />
              {weeks.map(({ monday, ratio }, index) =>
                ratio == null ? null : (
                  <Circle
                    key={monday}
                    cx={x(index)}
                    cy={y(ratio)}
                    r={index === weeks.length - 1 ? MARKER + 2 : MARKER}
                    fill={zoneColor[loadZone(ratio)]}
                    stroke={colors.card}
                    strokeWidth={LINE}
                  />
                ),
              )}
            </Svg>
            {[OPTIMAL.from, OPTIMAL.to, HIGH].map((value) => (
              <AppText
                key={value}
                variant="caption"
                color="textSecondary"
                maxFontSizeMultiplier={1}
                style={[styles.label, { top: y(value) - space[2] }]}>
                {value.toFixed(1)}
              </AppText>
            ))}
          </>
        ) : null}
      </View>
      <View style={styles.dates}>
        <AppText variant="caption" color="textSecondary">
          {formatShortDate(weeks[0].monday)}
        </AppText>
        <AppText variant="caption" color="textSecondary">
          This week
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plot: { height: HEIGHT },
  label: { position: 'absolute', left: 0, width: LABEL_WIDTH - space[2], textAlign: 'right' },
  dates: { flexDirection: 'row', justifyContent: 'space-between', paddingLeft: LABEL_WIDTH },
});
