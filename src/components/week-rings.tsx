import { useEffect, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { motion, size, space, useTheme } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export type RingDay = {
  /** One-letter weekday. */
  label: string;
  /** Spoken description: "Monday, 1 of 2 sessions done". */
  accessibilityLabel: string;
  done: number;
  planned: number;
  /** A past day with nothing done out of what was planned. */
  missed: boolean;
  isToday: boolean;
};

type RingProps = { fraction: number; missed: boolean; isToday: boolean; index: number; diameter: number };

function Ring({ fraction, missed, isToday, index, diameter }: RingProps) {
  const { colors, gradients } = useTheme();
  const id = useId();
  const stroke = isToday ? size.ringStrokeToday : size.ringStroke;
  const r = (diameter - size.ringStrokeToday) / 2;
  const circumference = 2 * Math.PI * r;
  const progress = useSharedValue(0);

  // Rings fill one after the other.
  useEffect(() => {
    progress.value = withDelay(
      index * motion.stagger,
      withTiming(fraction, { duration: motion.slow, easing: Easing.out(Easing.cubic) }),
    );
  }, [fraction, index, progress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  return (
    <View style={{ width: diameter, height: diameter }}>
      <Svg width={diameter} height={diameter}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={gradients.accent[0]} />
            <Stop offset="1" stopColor={gradients.accent[1]} />
          </LinearGradient>
        </Defs>
        <Circle
          cx={diameter / 2}
          cy={diameter / 2}
          r={r}
          stroke={missed ? colors.missedSubtle : colors.trackStrong}
          strokeWidth={stroke}
          fill={missed ? colors.missedSubtle : 'none'}
        />
        {fraction > 0 ? (
          <AnimatedCircle
            cx={diameter / 2}
            cy={diameter / 2}
            r={r}
            stroke={`url(#${id})`}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={circumference}
            animatedProps={animatedProps}
            transform={`rotate(-90 ${diameter / 2} ${diameter / 2})`}
          />
        ) : null}
      </Svg>
      {missed ? (
        <View style={styles.mark}>
          <AppText variant="bodyStrong" color="textSecondary" maxFontSizeMultiplier={1}>
            ?
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Seven thin rings, one per day of the week: filled by sessions done over
 * planned, a grey "?" for a missed day, a thicker stroke for today.
 */
export function WeekRings({ days, diameter = size.ring }: { days: RingDay[]; diameter?: number }) {
  return (
    <View style={styles.root}>
      {days.map((day, index) => (
        <View key={index} accessible accessibilityLabel={day.accessibilityLabel} style={styles.day}>
          <Ring
            fraction={day.planned > 0 ? Math.min(1, day.done / day.planned) : day.done > 0 ? 1 : 0}
            missed={day.missed}
            isToday={day.isToday}
            index={index}
            diameter={diameter}
          />
          {/* Primary colour: the labels sit where the screen halo is strongest. */}
          <AppText variant="caption">
            {day.label}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: space[2] },
  mark: { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' },
});
