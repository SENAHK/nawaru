import { useEffect, useRef } from 'react';
import { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { motion } from '@/theme';

import { stepDirection } from './machine';
import type { TimerState } from './types';

/**
 * Slide of the timer content when it moves to another step: the new step
 * comes in from the right going forward, from the left going back or when the
 * step restarts (`stepDirection`). With "Reduce Motion" on, Reanimated jumps to the end state.
 */
export function useStepSlide(timer: TimerState) {
  const previous = useRef(timer);
  const shift = useSharedValue(0);

  useEffect(() => {
    const before = previous.current;
    previous.current = timer;
    const direction = stepDirection(before, timer);
    if (direction === 0) return;
    shift.value = direction;
    shift.value = withTiming(0, { duration: motion.slow, easing: Easing.out(Easing.cubic) });
  }, [timer, shift]);

  return useAnimatedStyle(() => ({
    opacity: 1 - Math.abs(shift.value),
    transform: [{ translateX: shift.value * motion.stepOffset }],
  }));
}
