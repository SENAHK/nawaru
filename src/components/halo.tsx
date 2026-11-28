import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { motion, useTheme } from '@/theme';

const HEIGHT = 460;
// The tint glow, relative to the violet one.
const TINT_STRENGTH = 0.8;

function Glow({ violet, rose, strength }: { violet: string; rose: string; strength: number }) {
  // Gradient ids are global on web.
  const id = useId();
  return (
    <Svg width="100%" height={HEIGHT} preserveAspectRatio="none" viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id={`${id}v`} cx="26" cy="14" r="60" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={violet} stopOpacity={strength} />
          <Stop offset="0.35" stopColor={violet} stopOpacity={strength * 0.6} />
          <Stop offset="0.7" stopColor={violet} stopOpacity={strength * 0.16} />
          <Stop offset="1" stopColor={violet} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id={`${id}r`} cx="86" cy="34" r="50" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={rose} stopOpacity={strength * 0.85} />
          <Stop offset="0.4" stopColor={rose} stopOpacity={strength * 0.45} />
          <Stop offset="0.75" stopColor={rose} stopOpacity={strength * 0.1} />
          <Stop offset="1" stopColor={rose} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width="100" height="100" fill={`url(#${id}v)`} />
      <Rect width="100" height="100" fill={`url(#${id}r)`} />
    </Svg>
  );
}

/**
 * The "light source" of a screen: a soft violet and rose glow behind its top,
 * fading into the background. Fixed: the content scrolls over it.
 */
export function Halo() {
  const { gradients } = useTheme();
  return (
    <View pointerEvents="none" style={styles.root}>
      <Glow violet={gradients.haloViolet} rose={gradients.haloRose} strength={gradients.haloOpacity} />
    </View>
  );
}

/**
 * A round glow in the colour of the element in front of it (the centred
 * carousel item, the icon of a detail screen). Fills its parent; a new colour
 * cross-fades with the previous one.
 */
export function TintGlow({ color }: { color: string }) {
  const { gradients } = useTheme();
  const id = useId();
  const strength = gradients.haloOpacity * TINT_STRENGTH;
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

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0, height: HEIGHT },
});
