import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Directions,
  GestureDetector,
  useCompetingGestures,
  useFlingGesture,
} from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { haptic } from '@/lib/haptics';
import { motion, space } from '@/theme';

type SwipePagerProps = {
  /** Identifies the page shown: a new key plays the entrance. */
  pageKey: string;
  /** -1 when the last move went back in time, 1 forward. */
  direction: -1 | 1;
  onPrevious: () => void;
  onNext: () => void;
  children: ReactNode;
};

const ENTER_OFFSET = space[8];

/** Slides in from the side the athlete swiped from. */
function Page({ direction, children }: { direction: -1 | 1; children: ReactNode }) {
  const reduced = useReducedMotion();
  const shown = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    shown.value = withTiming(1, { duration: motion.base, easing: Easing.out(Easing.cubic) });
  }, [shown]);
  const style = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateX: (1 - shown.value) * ENTER_OFFSET * direction }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/**
 * Horizontal swipes move between periods: left for the next one, right for
 * the previous one. A fling does not compete with the vertical scroll.
 */
export function SwipePager({ pageKey, direction, onPrevious, onNext, children }: SwipePagerProps) {
  const toNext = useFlingGesture({
    direction: Directions.LEFT,
    runOnJS: true,
    onActivate: () => {
      haptic.light();
      onNext();
    },
  });
  const toPrevious = useFlingGesture({
    direction: Directions.RIGHT,
    runOnJS: true,
    onActivate: () => {
      haptic.light();
      onPrevious();
    },
  });
  const swipe = useCompetingGestures(toNext, toPrevious);

  return (
    <GestureDetector gesture={swipe}>
      <View collapsable={false} style={styles.root}>
        <Page key={pageKey} direction={direction}>
          {children}
        </Page>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
});
