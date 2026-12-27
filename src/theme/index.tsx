import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import {
  digitCell,
  filmDigitCell,
  filmTypography,
  pixelDigitCell,
  pixelFont,
  pixelVariants,
  programTone,
  typography,
  themes,
  type CategoryKey,
  type DigitCell,
  type FilmTokens,
  type VariantStyle,
  type ColorTokens,
  type GradientTokens,
  type ThemeName,
  type TimerPhaseColors,
  type TimerPhaseKey,
  type Tone,
} from './tokens';

export * from './tokens';

export type ThemePreference = 'dark' | 'light' | 'system';
export type ThemeScheme = 'dark' | 'light';

type ThemeContextValue = {
  colors: ColorTokens;
  gradients: GradientTokens;
  categories: Record<CategoryKey, Tone>;
  /** Full-screen timer colours of the current theme. */
  timer: Record<TimerPhaseKey, TimerPhaseColors>;
  /** Whether the current theme draws soft glows (screen halo, timer). */
  halo: boolean;
  /** Whether key figures use the dot-matrix `pixelFont`. */
  pixel: boolean;
  /** Whether the main actions sit on Liquid Glass (see `GlassFill`). */
  glass: boolean;
  /** Tokens of the Film theme, whose screens have their own layouts; null elsewhere. */
  film: FilmTokens | null;
  /** Cell widths of `Digits` in the current number font. */
  digitCell: DigitCell;
  /** Font, tracking and case of a text variant in the current theme. */
  variantStyle: (variant: keyof typeof typography) => VariantStyle;
  /** Font family of a text variant in the current theme. */
  fontFamily: (variant: keyof typeof typography) => string;
  /** Tone of a program from the value stored in `enrollment.color`. */
  programTone: (stored: string | null | undefined) => Tone;
  scheme: ThemeScheme;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
  name: ThemeName;
  setName: (name: ThemeName) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const DEFAULT_THEME: ThemePreference = 'light';
export const DEFAULT_THEME_NAME: ThemeName = 'sage';

// Two settings: the theme (sage, lavender, midnight or film, `user_profile.palette`) and the
// mode (light, dark or system, `user_profile.theme`). Both live in the
// profile; the root navigator syncs them here once the database is open.
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreference] = useState<ThemePreference>(DEFAULT_THEME);
  const [name, setName] = useState<ThemeName>(DEFAULT_THEME_NAME);

  // Native views (tab bar, alerts, pickers, sheets) follow the app's interface
  // style, not our tokens: override it so they match the chosen mode.
  useEffect(() => {
    // Absent on web.
    Appearance.setColorScheme?.(preference === 'system' ? 'auto' : preference);
  }, [preference]);

  const scheme: ThemeScheme =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;

  const value = useMemo(() => {
    const set = themes[name][scheme];
    const fontFamily = (variant: keyof typeof typography) => {
      if (set.film) return filmTypography[variant].fontFamily;
      return set.pixel && pixelVariants.has(variant) ? pixelFont : typography[variant].fontFamily;
    };
    return {
      ...set,
      programTone: (stored: string | null | undefined) => programTone(set.categories, stored),
      digitCell: set.film ? filmDigitCell : set.pixel ? pixelDigitCell : digitCell,
      fontFamily,
      variantStyle: (variant: keyof typeof typography): VariantStyle =>
        set.film ? filmTypography[variant] : { fontFamily: fontFamily(variant) },
      scheme,
      preference,
      setPreference,
      name,
      setName,
    };
  }, [name, scheme, preference]);

  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme() {
  const value = use(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside AppThemeProvider');
  return value;
}
