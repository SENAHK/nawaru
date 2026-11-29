import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { motion, useTheme, type ThemeScheme } from '@/theme';

/** Starts opaque, so the new theme never shows before the fade begins. */
function Cover({ color }: { color: string }) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withTiming(0, { duration: motion.slow });
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color }, style]} />;
}

/**
 * Softens a theme change: the background of the previous theme covers the
 * app and fades away. Mounted once, above the navigator.
 */
export function ThemeFade() {
  const { scheme, colors } = useTheme();
  const [shown, setShown] = useState<{ scheme: ThemeScheme; cover: string | null; bg: string }>({
    scheme,
    cover: null,
    bg: colors.bg,
  });
  if (shown.scheme !== scheme) setShown({ scheme, cover: shown.bg, bg: colors.bg });
  return shown.cover == null ? null : <Cover key={shown.scheme} color={shown.cover} />;
}
