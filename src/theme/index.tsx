import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import {
  darkCategories,
  darkColors,
  darkGradients,
  lightCategories,
  lightColors,
  lightGradients,
  programTone,
  type CategoryKey,
  type ColorTokens,
  type GradientTokens,
  type Tone,
} from './tokens';

export * from './tokens';

export type ThemePreference = 'dark' | 'light' | 'system';
export type ThemeScheme = 'dark' | 'light';

type ThemeContextValue = {
  colors: ColorTokens;
  gradients: GradientTokens;
  categories: Record<CategoryKey, Tone>;
  /** Tone of a program from the value stored in `enrollment.color`. */
  programTone: (stored: string | null | undefined) => Tone;
  scheme: ThemeScheme;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const DEFAULT_THEME: ThemePreference = 'light';

// Light by default (design-system.md). The preference is stored in
// `user_profile.theme`; the root navigator syncs it here once the database is open.
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreference] = useState<ThemePreference>(DEFAULT_THEME);

  // Native views (tab bar, alerts, pickers, sheets) follow the app's interface
  // style, not our tokens: override it so they match the chosen theme.
  useEffect(() => {
    // Absent on web.
    Appearance.setColorScheme?.(preference === 'system' ? 'auto' : preference);
  }, [preference]);

  const scheme: ThemeScheme =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;

  const value = useMemo(() => {
    const dark = scheme === 'dark';
    const categories = dark ? darkCategories : lightCategories;
    return {
      colors: dark ? darkColors : lightColors,
      gradients: dark ? darkGradients : lightGradients,
      categories,
      programTone: (stored: string | null | undefined) => programTone(categories, stored),
      scheme,
      preference,
      setPreference,
    };
  }, [scheme, preference]);

  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme() {
  const value = use(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside AppThemeProvider');
  return value;
}
