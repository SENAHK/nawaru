import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { size, typography, useTheme } from '@/theme';

// From iOS 26 the system fades the content under the bar by itself (scroll
// edge effect); earlier versions need a blur material for the same reading.
const HAS_SCROLL_EDGE_EFFECT = Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 26;

/**
 * Options of every native stack: a transparent header the content scrolls
 * under, as in system apps. Screens set their title and buttons through
 * `Screen`.
 */
export function useStackHeaderOptions() {
  const { colors, scheme } = useTheme();
  return {
    // Clock and battery follow the app theme, not the system one.
    statusBarStyle: scheme === 'dark' ? 'light' : 'dark',
    headerTransparent: true,
    headerShadowVisible: false,
    headerBackButtonDisplayMode: 'minimal',
    headerTintColor: colors.textPrimary,
    headerTitleStyle: { fontFamily: typography.title3.fontFamily, color: colors.textPrimary },
    headerBlurEffect: Platform.OS === 'ios' && !HAS_SCROLL_EDGE_EFFECT ? 'systemChromeMaterial' : undefined,
    // `automatic` turns into a hard bar with a divider in the tabs: ask for the fade.
    scrollEdgeEffects: { top: 'soft', bottom: 'soft' },
    contentStyle: { backgroundColor: colors.bg },
  } as const;
}

/** Height covered by the transparent header, status bar included. */
export function useHeaderInset(): number {
  return useSafeAreaInsets().top + size.navBar;
}
