import { useEffect, type ReactNode } from 'react';
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { motion } from '@/theme';

type EnterProps = {
  /** Position in the screen: each step delays the entrance a little more. */
  index?: number;
  /** False for a plain fade, without the rise. */
  rise?: boolean;
  style?: StyleProp<ViewStyle>;
  onLayout?: (event: LayoutChangeEvent) => void;
  children: ReactNode;
};

/**
 * Entrance of a block: fade with a slight rise, staggered by `index`. With
 * "Reduce Motion" on, Reanimated jumps to the end state.
 */
export function Enter({ index = 0, rise = true, style, onLayout, children }: EnterProps) {
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.value = withDelay(
      index * motion.stagger,
      withTiming(1, { duration: motion.slow, easing: Easing.out(Easing.cubic) }),
    );
  }, [index, shown]);
  const animated = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: rise ? (1 - shown.value) * motion.enterOffset : 0 }],
  }));
  return (
    <Animated.View style={[style, animated]} onLayout={onLayout}>
      {children}
    </Animated.View>
  );
}
