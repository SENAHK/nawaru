import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, StyleSheet } from 'react-native';

import { radius, useTheme } from '@/theme';

// Liquid Glass exists from iOS 26, built with Xcode 26. Elsewhere (Android,
// older iOS, web) the actions keep their plain fill.
const AVAILABLE = Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

/**
 * Whether an action draws its glass: the theme asks for it (`glass`) and the
 * device can render it. Repeated elements (list rows, cards) pass `wanted`
 * false: glass is kept for the few main actions of a screen.
 */
export function useGlass(wanted = true): boolean {
  const { glass } = useTheme();
  return wanted && glass && AVAILABLE;
}

type GlassFillProps = {
  /** Colour of the glass: the accent for a main action, none for a neutral one. */
  tint?: string;
  /** Corner radius of the control it fills; pills by default. */
  cornerRadius?: number;
  /** Glass appearance; follows the app's mode by default. */
  colorScheme?: 'light' | 'dark';
};

/**
 * Native glass filling its parent, under the parent's content. Place it as the
 * first child of a control whose own background is transparent.
 */
export function GlassFill({ tint, cornerRadius = radius.full, colorScheme }: GlassFillProps) {
  const { scheme } = useTheme();
  return (
    <GlassView
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { borderRadius: cornerRadius }]}
      glassEffectStyle="regular"
      tintColor={tint}
      colorScheme={colorScheme ?? scheme}
    />
  );
}
