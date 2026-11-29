// Design tokens (docs/design-system.md). Components read the semantic tokens
// through `useTheme()`; raw palette values stay in this file.

export const palette = {
  violet: {
    50: '#F4F0FA', 100: '#E7E1FA', 200: '#C2B3F3', 300: '#A48FE8', 400: '#9D88E4',
    500: '#735DC4', 600: '#5440A6', 700: '#4B3994', 800: '#3B2F6B', 900: '#221D30',
  },
  rose: { 100: '#FBE3EC', 200: '#FADCE7', 300: '#F5B8D0' },
  ink: {
    0: '#FFFFFF', 50: '#FBF9FE', 100: '#F4F0FA', 150: '#ECE6F5', 200: '#E9E2F5',
    300: '#B3ADC2', 400: '#8A849B', 500: '#6B657C', 600: '#2E2840', 700: '#221D30',
    800: '#1A1625', 900: '#120F1A', 950: '#1E1A2B',
  },
  night: { text: '#F4F1FA', secondary: '#A9A1BD', tertiary: '#7A7290' },
} as const;

const p = palette;

export const lightColors = {
  bg: p.ink[50],
  surface: p.ink[50],
  card: p.ink[100],
  cardTranslucent: 'rgba(255, 255, 255, 0.7)',
  border: p.ink[150],
  track: p.ink[200],
  /** Empty rings drawn over the halo, where `track` would vanish. */
  trackStrong: '#D6CDEC',
  textPrimary: p.ink[950],
  textSecondary: p.ink[500],
  textTertiary: p.ink[400],
  textInverse: p.ink[50],
  accent: p.violet[500],
  accentText: p.violet[600],
  onAccent: p.ink[950],
  accentSubtle: 'rgba(115, 93, 196, 0.14)',
  success: '#1F7A52',
  successSubtle: 'rgba(42, 151, 99, 0.14)',
  danger: '#C23B31',
  dangerSubtle: 'rgba(194, 59, 49, 0.10)',
  info: '#2472B5',
  infoSubtle: 'rgba(47, 136, 208, 0.12)',
  missed: p.ink[400],
  missedSubtle: p.ink[200],
  scrim: 'rgba(30, 26, 43, 0.35)',
  shadow: 'rgba(60, 40, 120, 0.12)',
} as const;

export type ColorTokens = { [K in keyof typeof lightColors]: string };

export const darkColors: ColorTokens = {
  bg: p.ink[900],
  surface: p.ink[800],
  card: p.ink[700],
  cardTranslucent: 'rgba(34, 29, 48, 0.78)',
  border: p.ink[600],
  track: p.ink[600],
  trackStrong: '#3D355A',
  textPrimary: p.night.text,
  textSecondary: p.night.secondary,
  textTertiary: p.night.tertiary,
  textInverse: p.ink[900],
  accent: p.violet[400],
  accentText: '#B6A6EE',
  onAccent: p.ink[900],
  accentSubtle: 'rgba(157, 136, 228, 0.2)',
  success: '#6FD3A0',
  successSubtle: 'rgba(111, 211, 160, 0.14)',
  danger: '#FF8F86',
  dangerSubtle: 'rgba(255, 143, 134, 0.14)',
  info: '#7CC0F5',
  infoSubtle: 'rgba(124, 192, 245, 0.14)',
  missed: p.night.tertiary,
  missedSubtle: p.ink[600],
  scrim: 'rgba(0, 0, 0, 0.55)',
  shadow: 'rgba(0, 0, 0, 0.4)',
};

/** Two-stop gradients, start to end, and the halo behind the top of a screen. */
export type GradientTokens = {
  /** Decorative accent: rings, highlighted bar. No text on it. */
  accent: readonly [string, string];
  /** Soft accent that carries `onAccent` text: primary buttons, bar value. */
  accentFill: readonly [string, string];
  /** Glowing card, lavender to powder rose: banner, highlighted card. Carries `glowText`. */
  glow: readonly [string, string];
  glowText: string;
  /** Opacity of the glow behind the centred carousel item. */
  tintOpacity: number;
  /** Halo of a screen: violet and rose glows, with their opacity. */
  haloViolet: string;
  haloRose: string;
  haloOpacity: number;
};

export const lightGradients: GradientTokens = {
  accent: [p.violet[300], p.violet[500]],
  accentFill: [p.violet[200], p.violet[300]],
  glow: ['#ECE7FB', '#FCE6EE'],
  glowText: p.ink[950],
  tintOpacity: 0.7,
  haloViolet: '#B5A3EE',
  haloRose: p.rose[300],
  haloOpacity: 0.45,
};

export const darkGradients: GradientTokens = {
  accent: ['#BDB0F2', '#8876D6'],
  accentFill: ['#BDB0F2', p.violet[400]],
  glow: ['#352B5C', '#4A2A40'],
  glowText: p.night.text,
  tintOpacity: 0.3,
  haloViolet: '#6B58B8',
  haloRose: '#B04A80',
  haloOpacity: 0.42,
};

/**
 * A pastel colour family: `main` for icons, sparklines and dots, `soft` for
 * the round background behind an icon, `text` when it colours a sentence,
 * `fill` and `onFill` for the gradient circle of a highlighted element.
 */
export type Tone = { main: string; soft: string; text: string; fill: readonly [string, string]; onFill: string };

export const categoryKeys = ['fingers', 'strength', 'climbing', 'mobility', 'conditioning', 'warmup'] as const;
export type CategoryKey = (typeof categoryKeys)[number];

const lightTone = (main: string, soft: string, text: string, bright: string): Tone => ({
  main,
  soft,
  text,
  fill: [soft, bright],
  onFill: text,
});

// Muted tones in the neighbourhood of the lavender and rose of the app, so a
// category stands out by its hue without breaking the palette.
export const lightCategories: Record<CategoryKey, Tone> = {
  fingers: lightTone('#735DC4', '#E7E1FA', '#5440A6', '#B8A8F0'),
  strength: lightTone('#BF6189', '#F9E1EB', '#9C3F69', '#F2B8CF'),
  climbing: lightTone('#5C7FCF', '#E0E8FA', '#3F5FAE', '#B5C6F2'),
  mobility: lightTone('#3F8C99', '#DCEFF1', '#2B6F7B', '#A9D9DF'),
  conditioning: lightTone('#B8744F', '#F8E6DA', '#8F5232', '#F0C7AB'),
  warmup: lightTone('#827C98', '#E9E5F0', '#6B657C', '#CFC9DC'),
};

const darkTone = (main: string, soft: string, text: string): Tone => ({
  main,
  soft,
  text,
  fill: [text, main],
  onFill: p.ink[900],
});

export const darkCategories: Record<CategoryKey, Tone> = {
  fingers: darkTone('#A999E8', '#33285A', '#BDB0F2'),
  strength: darkTone('#EBA0BF', '#48283A', '#F2B5CD'),
  climbing: darkTone('#9DB4F0', '#26325A', '#B4C6F5'),
  mobility: darkTone('#8CCAD3', '#1F3B40', '#A5D6DD'),
  conditioning: darkTone('#EBB594', '#47301F', '#F1C6AB'),
  warmup: darkTone('#A9A1BD', '#2E2840', '#BDB6CE'),
};

/**
 * Values stored in `enrollment.color`. They identify a program colour and are
 * never painted as they are: `programTone` turns one into the tone of the
 * current theme. Kept unchanged so existing enrollments keep their colour slot.
 */
export const programColors = ['#9A7DD4', '#7FA3C4', '#8BAA67', '#E0745A', '#D9C49A', '#BDB3A6'] as const;

const programOrder: readonly CategoryKey[] = ['fingers', 'mobility', 'climbing', 'strength', 'conditioning', 'warmup'];

export function programTone(tones: Record<CategoryKey, Tone>, stored: string | null | undefined): Tone {
  const index = programColors.findIndex((color) => color.toLowerCase() === stored?.toLowerCase());
  return tones[programOrder[index < 0 ? 0 : index]];
}

// Full-screen timer backgrounds. Same in both themes: read from across the
// room, so they stay deep and saturated whatever the app theme.
export const timerPhases = {
  prep: { bg: '#2A2440', gradient: ['#3B2F6B', '#16121F'], fg: '#DDD4FB', track: 'rgba(221, 212, 251, 0.18)' },
  on: { bg: '#5440A6', gradient: ['#6350B4', '#4B3994'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
  off: { bg: '#1C7373', gradient: ['#1C7C7C', '#14595F'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
  rest: { bg: '#2B539E', gradient: ['#2E5AA8', '#1F3F80'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
  switch: { bg: '#A83C72', gradient: ['#B8457E', '#8F2F60'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
  done: { bg: '#1B7552', gradient: ['#1E8058', '#14614A'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
} as const;

export const timerPausedOverlay = 'rgba(18, 15, 26, 0.5)';

export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const;

/** `lg` for cards, `xl` for large containers and sheets, `full` for pills. */
export const radius = { sm: 10, md: 16, lg: 24, xl: 32, full: 999 } as const;

export const border = { hairline: 1, selected: 2 } as const;

export const opacity = { disabled: 0.4, pressed: 0.7, muted: 0.6 } as const;

export const motion = {
  fast: 120,
  base: 240,
  slow: 360,
  /** Delay between two items of a staggered entrance. */
  stagger: 60,
  /** Distance travelled by an entering card. */
  enterOffset: 12,
  pressScale: 0.97,
  spring: { damping: 18, stiffness: 180, mass: 1 },
} as const;

export const touch = { min: 48, workout: 56, timer: 64 } as const;

/** Sizes of recurring shapes. */
export const size = {
  icon: { sm: 16, md: 20, lg: 24 },
  iconStroke: 1.75,
  dot: 8,
  avatar: 36,
  /** Height of the native navigation bar, under the status bar. */
  navBar: 44,
  iconCircle: 44,
  ring: 36,
  ringStroke: 3,
  ringStrokeToday: 5,
  handle: { width: 36, height: 4 },
} as const;

const family = {
  regular: 'MavenPro_400Regular',
  medium: 'MavenPro_500Medium',
  semibold: 'MavenPro_600SemiBold',
  bold: 'MavenPro_700Bold',
} as const;

export const typography = {
  timer: { fontFamily: family.bold, fontSize: 160, lineHeight: 160 },
  timerCompact: { fontFamily: family.bold, fontSize: 96, lineHeight: 96 },
  displayL: { fontFamily: family.semibold, fontSize: 56, lineHeight: 60 },
  displayM: { fontFamily: family.semibold, fontSize: 40, lineHeight: 44 },
  /** Key figure; its unit follows in `metricUnit`. */
  metric: { fontFamily: family.semibold, fontSize: 32, lineHeight: 38 },
  metricUnit: { fontFamily: family.medium, fontSize: 16, lineHeight: 22 },
  /** Centred sentence at the top of a screen. */
  hero: { fontFamily: family.semibold, fontSize: 28, lineHeight: 34 },
  title1: { fontFamily: family.semibold, fontSize: 30, lineHeight: 36 },
  title2: { fontFamily: family.semibold, fontSize: 21, lineHeight: 28 },
  title3: { fontFamily: family.semibold, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: family.regular, fontSize: 16, lineHeight: 22 },
  bodyStrong: { fontFamily: family.semibold, fontSize: 16, lineHeight: 22 },
  bodySm: { fontFamily: family.regular, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: family.medium, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: family.medium, fontSize: 12, lineHeight: 16 },
} as const;

/**
 * Maven Pro has no tabular figures: changing numbers are laid out one
 * character per fixed-width cell (see `Digits`). Widths in em.
 */
export const digitCell = { digit: 0.67, narrow: 0.42, space: 0.3 } as const;

/** CSS gradient for the `experimental_backgroundImage` style. */
export function linearGradient(stops: readonly string[], angle = 135): string {
  return `linear-gradient(${angle}deg, ${stops.join(', ')})`;
}
