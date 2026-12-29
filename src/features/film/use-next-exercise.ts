import { useIsFocused, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import type { SessionItem, SessionSummary } from '@/db/queries/schedule';
import { motion } from '@/theme';

import { justLogged } from './just-logged';

// Longer than the exercise takes to leave, for platforms that do not say when it ends.
const REVEALED_MS = 700;
/** Time to read "Logged" before moving on. */
const HOLD_MS = 450;

/**
 * Moves the session on to the next exercise in front of the athlete. The log
 * is saved while the exercise still covers the session: the session is kept
 * as it was until it is back in view, with the exercise marked as logged, then
 * that card leaves to the left and the next one comes in from the right.
 *
 * Uses the Animated of React Native: iOS misplaces a Reanimated view that
 * changes while another screen covers it.
 */
export function useNextExercise(session: SessionSummary) {
  const navigation = useNavigation();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  // Not `useAnimatedValue`: react-native-web does not have it.
  const [shift] = useState(() => new Animated.Value(0));
  const [seen, setSeen] = useState(session);
  const [held, setHeld] = useState<{ session: SessionSummary; logged: SessionItem } | null>(null);

  // Adjusted during render, so the next exercise never shows before its entrance.
  if (seen !== session) {
    setSeen(session);
    const logged = justLogged(seen, session);
    if (logged) setHeld({ session: seen, logged });
    // Nothing to move on to any more (session finished or deleted meanwhile).
    else if (held && !justLogged(held.session, session)) setHeld(null);
  }

  useEffect(() => {
    if (!held || !focused) return;
    shift.setValue(0);
    let left = false;
    let hold: ReturnType<typeof setTimeout> | undefined;
    const leave = Animated.timing(shift, {
      toValue: -1,
      duration: motion.base,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    const moveOn = () => {
      if (hold) return;
      hold = setTimeout(() => {
        leave.start(({ finished }) => {
          if (!finished) return;
          left = true;
          setHeld(null);
          shift.setValue(1);
          Animated.timing(shift, {
            toValue: 0,
            duration: motion.slow,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }).start();
        });
      }, HOLD_MS);
    };
    // Sent by the native stack; the generic navigation type does not know it.
    const unsubscribe = navigation.addListener('transitionEnd' as never, moveOn);
    const revealed = setTimeout(moveOn, REVEALED_MS);
    return () => {
      unsubscribe();
      clearTimeout(revealed);
      clearTimeout(hold);
      // Interrupted: back in place. Once gone, stopping would stop the entrance of the next one.
      if (!left) {
        leave.stop();
        shift.setValue(0);
      }
    };
  }, [held, focused, navigation, shift]);

  const offset = reduced ? 0 : motion.stepOffset;
  return {
    /** What to show: the session, or how it was before the log. */
    shown: held?.session ?? session,
    /** The exercise just logged, until the next one takes its place. */
    logged: held?.logged ?? null,
    style: {
      opacity: shift.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
      transform: [{ translateX: shift.interpolate({ inputRange: [-1, 0, 1], outputRange: [-offset, 0, offset] }) }],
    },
  };
}
