import { useEffect, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { haptic } from '@/lib/haptics';
import { motion, radius, space, useTheme } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// A short, discreet celebration: a ring closes, then sparks fly out of it.
// Played for a new reference, a record or a finished session.

const DIAMETER = 96;
const STROKE = 5;
const SPARKS = 8;
const SPARK_TRAVEL = space[10];
const DURATION_MS = motion.slow * 3;
// The ring is closed at this point of the animation; the sparks start there.
const CLOSED_AT = 0.45;

let current = 0;
const listeners = new Set<() => void>();

/** Plays the celebration once, over whatever screen is shown. */
export function celebrate(): void {
  current += 1;
  haptic.success();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function Spark({ index, progress, color }: { index: number; progress: SharedValue<number>; color: string }) {
  const angle = (index / SPARKS) * Math.PI * 2;
  const style = useAnimatedStyle(() => {
    const flight = Math.max(0, (progress.value - CLOSED_AT) / (1 - CLOSED_AT));
    const distance = DIAMETER / 2 + flight * SPARK_TRAVEL;
    return {
      opacity: flight === 0 ? 0 : 1 - flight,
      transform: [
        { translateX: Math.cos(angle) * distance },
        { translateY: Math.sin(angle) * distance },
        { scale: 1 - flight * 0.5 },
      ],
    };
  });
  return <Animated.View style={[styles.spark, { backgroundColor: color }, style]} />;
}

function Burst({ onDone }: { onDone: () => void }) {
  const { colors, gradients } = useTheme();
  const progress = useSharedValue(0);
  const r = (DIAMETER - STROKE) / 2;
  const circumference = 2 * Math.PI * r;

  useEffect(() => {
    progress.value = withTiming(1, { duration: DURATION_MS, easing: Easing.out(Easing.cubic) });
    const id = setTimeout(onDone, DURATION_MS + motion.base);
    return () => clearTimeout(id);
  }, [progress, onDone]);

  const ring = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - Math.min(1, progress.value / CLOSED_AT)),
  }));
  const fade = useAnimatedStyle(() => ({
    opacity: progress.value < 0.8 ? 1 : (1 - progress.value) / 0.2,
    transform: [{ scale: 0.9 + Math.min(1, progress.value / CLOSED_AT) * 0.1 }],
  }));
  const check = useAnimatedStyle(() => ({ opacity: progress.value >= CLOSED_AT ? 1 : 0 }));

  return (
    <Animated.View style={[styles.burst, fade]}>
      <View style={[styles.disc, { backgroundColor: colors.surface, boxShadow: `0 8px 24px ${colors.shadow}` }]}>
        <Svg width={DIAMETER} height={DIAMETER}>
          <Circle cx={DIAMETER / 2} cy={DIAMETER / 2} r={r} stroke={colors.track} strokeWidth={STROKE} fill="none" />
          <AnimatedCircle
            cx={DIAMETER / 2}
            cy={DIAMETER / 2}
            r={r}
            stroke={gradients.accent[1]}
            strokeWidth={STROKE}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={circumference}
            animatedProps={ring}
            transform={`rotate(-90 ${DIAMETER / 2} ${DIAMETER / 2})`}
          />
        </Svg>
        <Animated.View style={[styles.check, check]}>
          <Svg width={DIAMETER / 2} height={DIAMETER / 2} viewBox="0 0 24 24">
            <Path
              d="M5 12.5l4.5 4.5L19 7.5"
              stroke={colors.accentText}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
        </Animated.View>
      </View>
      {Array.from({ length: SPARKS }, (_, index) => (
        <Spark
          key={index}
          index={index}
          progress={progress}
          color={index % 2 === 0 ? gradients.accent[1] : gradients.haloRose}
        />
      ))}
    </Animated.View>
  );
}

/** Mounted once, above the navigator. With "Reduce Motion" on, nothing is drawn. */
export function CelebrationHost() {
  const id = useSyncExternalStore(subscribe, () => current);
  const reduced = useReducedMotion();
  const dismiss = () => {
    if (current === id) {
      current = 0;
      for (const listener of listeners) listener();
    }
  };
  if (id === 0 || reduced) return null;
  return (
    <View pointerEvents="none" accessibilityElementsHidden style={styles.host}>
      <Burst key={id} onDone={dismiss} />
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' },
  burst: { width: DIAMETER, height: DIAMETER, alignItems: 'center', justifyContent: 'center' },
  disc: { width: DIAMETER, height: DIAMETER, borderRadius: radius.full },
  check: { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' },
  spark: { position: 'absolute', width: space[2], height: space[2], borderRadius: radius.full },
});
