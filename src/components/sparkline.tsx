import { useEffect } from 'react';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { motion, useTheme } from '@/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

type SparklineProps = {
  /** Oldest first. `null` is a missing or future point, drawn greyed. */
  values: (number | null)[];
  color: string;
  width?: number;
  height?: number;
};

const DEFAULT_WIDTH = 96;
const DEFAULT_HEIGHT = 28;
const POINT_RADIUS = 2.75;
const LINE = 1.5;

type SparkPoint = { x: number; y: number; known: boolean };

/** Missing points sit at the level of the last known value. */
function layout(
  values: (number | null)[],
  first: number,
  xOf: (index: number) => number,
  yOf: (value: number) => number,
): SparkPoint[] {
  const points: SparkPoint[] = [];
  let last = first;
  values.forEach((value, index) => {
    if (value != null) last = value;
    points.push({ x: xOf(index), y: yOf(last), known: value != null });
  });
  return points;
}

/** Thin trend line with hollow points; draws itself when it appears. */
export function Sparkline({ values, color, width = DEFAULT_WIDTH, height = DEFAULT_HEIGHT }: SparklineProps) {
  const { colors } = useTheme();
  const known = values.filter((value): value is number => value != null);
  const min = Math.min(...known);
  const max = Math.max(...known);
  const pad = POINT_RADIUS + LINE;
  const stepX = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0;
  const yOf = (value: number) =>
    max === min ? height / 2 : pad + (1 - (value - min) / (max - min)) * (height - pad * 2);

  const points = layout(values, known[0] ?? 0, (index) => pad + index * stepX, yOf);
  const lastKnown = points.findLastIndex((point) => point.known);
  const solid = points.slice(0, lastKnown + 1);
  const ghost = points.slice(Math.max(0, lastKnown));
  const toPath = (list: SparkPoint[]) => list.map((point, index) => `${index ? 'L' : 'M'}${point.x} ${point.y}`).join('');
  const length = solid.reduce(
    (sum, point, index) => (index ? sum + Math.hypot(point.x - solid[index - 1].x, point.y - solid[index - 1].y) : 0),
    0,
  );

  const drawn = useSharedValue(0);
  useEffect(() => {
    drawn.value = withTiming(1, { duration: motion.slow, easing: Easing.out(Easing.cubic) });
  }, [drawn]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - drawn.value) }));

  if (known.length === 0) return null;
  return (
    <Svg width={width} height={height} aria-hidden>
      {ghost.length > 1 ? <Path d={toPath(ghost)} stroke={colors.track} strokeWidth={LINE} fill="none" /> : null}
      <AnimatedPath
        d={toPath(solid)}
        stroke={color}
        strokeWidth={LINE}
        strokeLinejoin="round"
        fill="none"
        strokeDasharray={length || undefined}
        animatedProps={animatedProps}
      />
      {points.map((point, index) => (
        <Circle
          key={index}
          cx={point.x}
          cy={point.y}
          r={POINT_RADIUS}
          stroke={point.known ? color : colors.track}
          strokeWidth={LINE}
          fill={colors.card}
        />
      ))}
    </Svg>
  );
}
