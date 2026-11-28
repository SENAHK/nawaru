import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { motion, useTheme } from '@/theme';

/**
 * A round glow in the colour of the element in front of it (the centred
 * carousel item). The only glow drawn straight on the plain screen
 * background. Fills its parent; a new colour cross-fades with the previous one.
 */
export function TintGlow({ color }: { color: string }) {
  const { gradients } = useTheme();
  const id = useId();
  const strength = gradients.tintOpacity;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View
        key={color}
        entering={FadeIn.duration(motion.slow)}
        exiting={FadeOut.duration(motion.slow)}
        style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id={id} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={color} stopOpacity={strength} />
              <Stop offset="0.5" stopColor={color} stopOpacity={strength * 0.4} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width="100" height="100" fill={`url(#${id})`} />
        </Svg>
      </Animated.View>
    </View>
  );
}
