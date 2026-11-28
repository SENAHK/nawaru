import { useEffect, useId, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { diffDays } from '@/lib/dates';
import { formatShortDate } from '@/lib/format';
import { border, motion, radius, space, useTheme } from '@/theme';

import type { Point } from './stats';

const HEIGHT = 180;
const PAD = { top: space[3], right: space[3], bottom: space[6], left: space[10] };
const MARKER = 4;
const DIAMOND = 5;
const LINE = 1.75;
const AREA_OPACITY = 0.22;

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Five-branch star centred on (cx, cy): the mark of the record. */
function starPath(cx: number, cy: number, outer: number): string {
  return Array.from({ length: 10 }, (_, index) => {
    const r = index % 2 === 0 ? outer : outer * 0.45;
    const angle = (Math.PI / 5) * index - Math.PI / 2;
    return `${index === 0 ? 'M' : 'L'}${(cx + r * Math.cos(angle)).toFixed(1)} ${(cy + r * Math.sin(angle)).toFixed(1)}`;
  }).join('') + 'Z';
}

type LineChartProps = {
  points: Point[];
  /** Test references, drawn as diamonds. */
  references: Point[];
  /** Value shown in the tooltip. */
  format: (kg: number) => string;
  /** Compact value for the axis, without the unit ("+26", "130%"). */
  axisFormat: (kg: number) => string;
};

/**
 * One series over time (best set per day): thin line that draws itself, soft
 * gradient under it, hollow points, a star on the record and diamonds on the
 * test references. Tap or drag to read a day; the reading stays until the
 * next touch (docs/screens.md S12).
 */
export function LineChart({ points, references, format, axisFormat }: LineChartProps) {
  const { colors } = useTheme();
  const gradientId = useId();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);

  const all = [...points, ...references];
  const dates = all.map((point) => point.date).sort();
  const first = dates[0];
  const span = Math.max(1, diffDays(first, dates.at(-1)!));
  const values = all.map((point) => point.kg);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const pad = Math.max(1, (rawMax - rawMin) * 0.15);
  const min = Math.floor(rawMin - pad);
  const max = Math.ceil(rawMax + pad);

  const plotWidth = Math.max(1, width - PAD.left - PAD.right);
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const x = (date: string) =>
    PAD.left + (all.length === 1 ? plotWidth / 2 : (diffDays(first, date) / span) * plotWidth);
  const y = (kg: number) => PAD.top + (1 - (kg - min) / (max - min)) * plotHeight;

  const path = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${x(point.date).toFixed(1)},${y(point.kg).toFixed(1)}`)
    .join(' ');
  const ticks = [max, (max + min) / 2, min];
  const baseline = HEIGHT - PAD.bottom;
  const area =
    points.length > 1
      ? `${path} L${x(points.at(-1)!.date).toFixed(1)},${baseline} L${x(points[0].date).toFixed(1)},${baseline} Z`
      : '';
  const length = points.reduce(
    (sum, point, index) =>
      index === 0
        ? 0
        : sum + Math.hypot(x(point.date) - x(points[index - 1].date), y(point.kg) - y(points[index - 1].kg)),
    0,
  );
  // The record: the heaviest day, the first time it was reached.
  const record = points.reduce<Point | null>((best, point) => (!best || point.kg > best.kg ? point : best), null);

  const drawn = useSharedValue(0);
  useEffect(() => {
    if (width > 0) drawn.value = withTiming(1, { duration: motion.slow * 2, easing: Easing.out(Easing.cubic) });
  }, [drawn, width]);
  const lineProps = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - drawn.value) }));
  const areaProps = useAnimatedProps(() => ({ opacity: drawn.value }));

  // The tooltip follows the nearest day under the finger.
  const pick = (event: GestureResponderEvent) => {
    if (points.length === 0) return;
    const touchX = event.nativeEvent.locationX;
    let nearest = 0;
    points.forEach((point, index) => {
      if (Math.abs(x(point.date) - touchX) < Math.abs(x(points[nearest].date) - touchX)) nearest = index;
    });
    setSelected(nearest);
  };

  const active = selected != null ? points[selected] : null;
  const activeReference = active ? references.find((ref) => ref.date === active.date) : null;
  const summary = points.map((point) => `${formatShortDate(point.date)}: ${format(point.kg)}`).join(', ');

  return (
    <View style={styles.root}>
      <View
        onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Best set per day. ${summary}`}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={pick}
        onResponderMove={pick}
        style={styles.plot}>
        {width > 0 ? (
          <Svg width={width} height={HEIGHT}>
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colors.accent} stopOpacity={AREA_OPACITY} />
                <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            {ticks.map((tick) => (
              <Line
                key={tick}
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(tick)}
                y2={y(tick)}
                stroke={colors.border}
                strokeWidth={border.hairline}
                strokeDasharray="2 6"
              />
            ))}
            {active ? (
              <Line
                x1={x(active.date)}
                x2={x(active.date)}
                y1={PAD.top}
                y2={HEIGHT - PAD.bottom}
                stroke={colors.trackStrong}
                strokeWidth={border.hairline}
              />
            ) : null}
            {points.length > 1 ? (
              <>
                <AnimatedPath d={area} fill={`url(#${gradientId})`} animatedProps={areaProps} />
                <AnimatedPath
                  d={path}
                  stroke={colors.accent}
                  strokeWidth={LINE}
                  fill="none"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={length}
                  animatedProps={lineProps}
                />
              </>
            ) : null}
            {references.map((ref) => (
              <Path
                key={`ref:${ref.date}:${ref.kg}`}
                d={`M${x(ref.date)} ${y(ref.kg) - DIAMOND}L${x(ref.date) + DIAMOND} ${y(ref.kg)}L${x(ref.date)} ${y(ref.kg) + DIAMOND}L${x(ref.date) - DIAMOND} ${y(ref.kg)}Z`}
                fill={colors.textPrimary}
                stroke={colors.card}
                strokeWidth={LINE}
                strokeLinejoin="round"
              />
            ))}
            {/* Drawn last: the record stays visible over a reference of the same day. */}
            {points.map((point, index) =>
              point === record ? (
                <Path
                  key={point.date}
                  d={starPath(x(point.date), y(point.kg), index === selected ? MARKER * 3 : MARKER * 2.6)}
                  fill={colors.accent}
                  stroke={colors.card}
                  strokeWidth={LINE}
                  strokeLinejoin="round"
                />
              ) : (
                <Circle
                  key={point.date}
                  cx={x(point.date)}
                  cy={y(point.kg)}
                  r={index === selected ? MARKER + 2 : MARKER}
                  fill={colors.card}
                  stroke={colors.accent}
                  strokeWidth={LINE}
                />
              ),
            )}
          </Svg>
        ) : null}

        {width > 0
          ? ticks.map((tick) => (
              <AppText
                key={tick}
                variant="caption"
                color="textSecondary"
                style={[styles.yLabel, { top: y(tick) - space[2] }]}>
                {axisFormat(tick)}
              </AppText>
            ))
          : null}
        <View style={styles.xLabels} pointerEvents="none">
          <AppText variant="caption" color="textSecondary">
            {formatShortDate(first)}
          </AppText>
          {dates.length > 1 ? (
            <AppText variant="caption" color="textSecondary">
              {formatShortDate(dates.at(-1)!)}
            </AppText>
          ) : null}
        </View>

        {active ? (
          <View
            pointerEvents="none"
            style={[
              styles.tooltip,
              { backgroundColor: colors.textPrimary },
              x(active.date) > width / 2 ? { right: width - x(active.date) + space[2] } : { left: x(active.date) + space[2] },
            ]}>
            <AppText variant="caption" color="textInverse">
              {formatShortDate(active.date)}
            </AppText>
            <AppText variant="bodyStrong" color="textInverse">
              {format(active.kg)}
            </AppText>
            {activeReference ? (
              <AppText variant="caption" color="textInverse">
                Reference {format(activeReference.kg)}
              </AppText>
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { borderColor: colors.accent }]} />
          <AppText variant="caption" color="textSecondary">
            Best set per day
          </AppText>
        </View>
        {record ? (
          <View style={styles.legendItem}>
            <Svg width={space[3]} height={space[3]}>
              <Path d={starPath(space[3] / 2, space[3] / 2, space[3] / 2)} fill={colors.accent} />
            </Svg>
            <AppText variant="caption" color="textSecondary">
              Record
            </AppText>
          </View>
        ) : null}
        {references.length > 0 ? (
          <View style={styles.legendItem}>
            <View style={[styles.legendDiamond, { backgroundColor: colors.textPrimary }]} />
            <AppText variant="caption" color="textSecondary">
              Test reference
            </AppText>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[2] },
  plot: { height: HEIGHT },
  yLabel: { position: 'absolute', left: 0, width: PAD.left - space[2], textAlign: 'right' },
  xLabels: {
    position: 'absolute',
    left: PAD.left,
    right: PAD.right,
    bottom: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  tooltip: {
    position: 'absolute',
    top: 0,
    paddingVertical: space[1],
    paddingHorizontal: space[2],
    borderRadius: radius.md,
    borderCurve: 'continuous',
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[4] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  legendDot: { width: space[2], height: space[2], borderRadius: radius.full, borderWidth: LINE },
  legendDiamond: { width: DIAMOND + 2, height: DIAMOND + 2, transform: [{ rotate: '45deg' }] },
});
