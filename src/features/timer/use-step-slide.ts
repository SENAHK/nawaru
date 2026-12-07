import { useEffect, useRef } from 'react';
import { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { motion } from '@/theme';

import type { TimerState } from './types';

/**
 * Slide of the timer content when it moves to another step: the new step
 * comes in from the right going forward, from the left going back. A new
 * step list ("Add set", "Skip set") moves the index without moving the timer:
 * no slide then. With "Reduce Motion" on, Reanimated jumps to the end state.
 */
export function useStepSlide(timer: TimerState) {
  const { stepIndex, steps } = timer;
  const previous = useRef({ stepIndex, steps });
  const shift = useSharedValue(0);

  useEffect(() => {
    const before = previous.current;
    previous.current = { stepIndex, steps };
    if (before.steps !== steps || before.stepIndex === stepIndex) return;
    const direction = stepIndex > before.stepIndex ? 1 : -1;
    shift.value = direction;
    shift.value = withTiming(0, { duration: motion.slow, easing: Easing.out(Easing.cubic) });
  }, [stepIndex, steps, shift]);

  return useAnimatedStyle(() => ({
    opacity: 1 - Math.abs(shift.value),
    transform: [{ translateX: shift.value * motion.stepOffset }],
  }));
}
