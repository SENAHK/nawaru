import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@/theme';

const HEIGHT = 460;

/**
 * The "light source" of a screen: a soft violet and rose glow behind its top,
 * fading into the background. Fixed: the content scrolls over it.
 */
export function Halo() {
  const { gradients } = useTheme();
  // Gradient ids are global on web.
  const id = useId();
  const { haloViolet: violet, haloRose: rose, haloOpacity: strength } = gradients;
  return (
    <View pointerEvents="none" style={styles.root}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0, height: HEIGHT },
});
