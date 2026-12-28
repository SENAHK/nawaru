import { useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { motion, opacity } from '@/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressableScaleProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

const REST = 1;
const PRESSED_OPACITY = 1 - (1 - opacity.pressed) * 0.5;

/**
 * Pressable that shrinks slightly while pressed. With "Reduce Motion" on, it
 * jumps to its pressed state.
 *
 * Uses the Animated of React Native, not Reanimated: on iOS, a Reanimated view
 * that appears while another screen covers its own ends up at the top left.
 */
export function PressableScale({ style, children, disabled, onPressIn, onPressOut, ...rest }: PressableScaleProps) {
  // Not `useAnimatedValue`: react-native-web does not have it.
  const [pressed] = useState(() => new Animated.Value(0));
  const reducedMotion = useReducedMotion();
  // The animated opacity comes last: start from the one asked for, e.g. disabled.
  const asked = StyleSheet.flatten(style)?.opacity;
  const baseOpacity = typeof asked === 'number' ? asked : REST;
  const animate = (toValue: number, duration: number) =>
    Animated.timing(pressed, {
      toValue,
      duration: reducedMotion ? 0 : duration,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    }).start();
  return (
    <AnimatedPressable
      disabled={disabled}
      onPressIn={(event) => {
        animate(1, motion.fast);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        animate(0, motion.base);
        onPressOut?.(event);
      }}
      style={[
        style,
        {
          transform: [{ scale: pressed.interpolate({ inputRange: [0, 1], outputRange: [REST, motion.pressScale] }) }],
          opacity: pressed.interpolate({ inputRange: [0, 1], outputRange: [baseOpacity, baseOpacity * PRESSED_OPACITY] }),
        },
      ]}
      {...rest}>
      {children}
    </AnimatedPressable>
  );
}
