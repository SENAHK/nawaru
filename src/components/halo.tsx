import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@/theme';

const HEIGHT = 460;

/**
 * The "light source" of a screen: a soft violet and rose glow behind its top,
 * fading into the background.
 *
 * Inside a scroll view it sits at the top of the content: `offset` lifts it
 * under the transparent header, and a mirrored copy above it keeps the glow
 * continuous when the list is pulled down.
 */
type HaloProps = {
  offset?: number;
  mirrored?: boolean;
  /** Horizontal padding of the parent to reach across, back to the screen edges. */
  bleed?: number;
};

export function Halo({ offset = 0, mirrored = false, bleed = 0 }: HaloProps) {
  const { gradients, halo } = useTheme();
  // Gradient ids are global on web.
  const id = useId();
  if (!halo) return null;
  const { haloViolet: violet, haloRose: rose, haloOpacity: strength } = gradients;
  const glow = (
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
  return (
    <>
      {mirrored ? (
        <View
          pointerEvents="none"
          style={[styles.root, styles.mirror, { top: -offset - HEIGHT, left: -bleed, right: -bleed }]}>
          {glow}
        </View>
      ) : null}
      <View pointerEvents="none" style={[styles.root, { top: -offset, left: -bleed, right: -bleed }]}>
        {glow}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', left: 0, right: 0, height: HEIGHT },
  mirror: { transform: [{ scaleY: -1 }] },
});
