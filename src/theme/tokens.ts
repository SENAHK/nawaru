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
  haloViolet: '#B5A3EE',
  haloRose: p.rose[300],
  haloOpacity: 0.45,
};

export const darkGradients: GradientTokens = {
  accent: ['#BDB0F2', '#8876D6'],
  accentFill: ['#BDB0F2', p.violet[400]],
  glow: ['#352B5C', '#4A2A40'],
  glowText: p.night.text,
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

const darkTone = (main: string, soft: string, text: string, onFill: string = p.ink[900]): Tone => ({
  main,
  soft,
  text,
  fill: [text, main],
  onFill,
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

export type TimerPhaseColors = { bg: string; gradient: readonly [string, string]; fg: string; track: string };
export type TimerPhaseKey = 'prep' | 'on' | 'off' | 'rest' | 'switch' | 'done';

// Full-screen timer backgrounds. The same in light and dark: read from across
// the room, so they stay deep and saturated whatever the mode.
export const timerPhases: Record<TimerPhaseKey, TimerPhaseColors> = {
  prep: { bg: '#2A2440', gradient: ['#3B2F6B', '#16121F'], fg: '#DDD4FB', track: 'rgba(221, 212, 251, 0.18)' },
  on: { bg: '#5440A6', gradient: ['#6350B4', '#4B3994'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
  off: { bg: '#1C7373', gradient: ['#1C7C7C', '#14595F'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
  rest: { bg: '#2B539E', gradient: ['#2E5AA8', '#1F3F80'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
  switch: { bg: '#A83C72', gradient: ['#B8457E', '#8F2F60'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
  done: { bg: '#1B7552', gradient: ['#1E8058', '#14614A'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
};

export const timerPausedOverlay = 'rgba(18, 15, 26, 0.5)';

/** Opacity of the phase colour tinting the glass timer panel: the log shows through. */
export const timerGlassTint = 0.6;

// ---------------------------------------------------------------------------
// Sage theme: charcoal, cream and a greyed sage green, from a dark editorial
// reference. Same shapes as the lavender theme, no halo.

export const sage = {
  charcoal: { 900: '#1A1A19', 850: '#1F1F1E', 800: '#262625', 700: '#33332F', 600: '#45443F' },
  cream: { 50: '#F7F3EC', 100: '#F3EEE6', 200: '#EAE4D9', 300: '#E2DBCE', 400: '#DFD7C9', 500: '#CFC6B6' },
  green: { 300: '#B3C4B7', 400: '#A7BAAB', 500: '#8FA394', 600: '#5F7A68', 700: '#4C6555', 800: '#3F5847' },
  stone: { light: '#5E5950', mid: '#7D786F', soft: '#ABA59B', text: '#EEE7DC', ink: '#1C1C1B' },
} as const;

const g = sage;

export const sageLightColors: ColorTokens = {
  bg: g.cream[100],
  surface: g.cream[50],
  card: g.cream[200],
  cardTranslucent: 'rgba(255, 255, 255, 0.6)',
  border: g.cream[400],
  track: g.cream[300],
  trackStrong: g.cream[500],
  textPrimary: g.stone.ink,
  textSecondary: g.stone.light,
  textTertiary: '#857F75',
  textInverse: g.cream[50],
  accent: g.green[600],
  accentText: g.green[700],
  onAccent: '#FFFFFF',
  accentSubtle: 'rgba(95, 122, 104, 0.14)',
  success: '#2A6E46',
  successSubtle: 'rgba(42, 110, 70, 0.12)',
  danger: '#AE3D2D',
  dangerSubtle: 'rgba(174, 61, 45, 0.10)',
  info: '#2F6696',
  infoSubtle: 'rgba(47, 102, 150, 0.12)',
  missed: '#857F75',
  missedSubtle: g.cream[300],
  scrim: 'rgba(28, 28, 27, 0.35)',
  shadow: 'rgba(28, 28, 27, 0.12)',
};

export const sageDarkColors: ColorTokens = {
  bg: g.charcoal[900],
  surface: g.charcoal[850],
  card: g.charcoal[800],
  cardTranslucent: 'rgba(38, 38, 37, 0.8)',
  border: g.charcoal[700],
  track: g.charcoal[700],
  trackStrong: g.charcoal[600],
  textPrimary: g.stone.text,
  textSecondary: g.stone.soft,
  textTertiary: g.stone.mid,
  textInverse: g.charcoal[900],
  accent: g.green[500],
  accentText: g.green[400],
  onAccent: g.charcoal[900],
  accentSubtle: 'rgba(143, 163, 148, 0.18)',
  success: '#7CC49A',
  successSubtle: 'rgba(124, 196, 154, 0.14)',
  danger: '#E8907F',
  dangerSubtle: 'rgba(232, 144, 127, 0.14)',
  info: '#8FB3D4',
  infoSubtle: 'rgba(143, 179, 212, 0.14)',
  missed: g.stone.mid,
  missedSubtle: g.charcoal[700],
  scrim: 'rgba(0, 0, 0, 0.55)',
  shadow: 'rgba(0, 0, 0, 0.4)',
};

// No halo in this theme: the halo values are never painted.
export const sageLightGradients: GradientTokens = {
  accent: [g.green[300], g.green[600]],
  accentFill: [g.green[600], g.green[800]],
  glow: ['#E3E8E2', g.cream[200]],
  glowText: g.stone.ink,
  haloViolet: g.green[300],
  haloRose: g.cream[300],
  haloOpacity: 0,
};

export const sageDarkGradients: GradientTokens = {
  accent: [g.green[400], '#7E9484'],
  accentFill: [g.green[300], g.green[500]],
  glow: ['#2C312D', g.charcoal[800]],
  glowText: g.stone.text,
  haloViolet: g.green[600],
  haloRose: g.charcoal[700],
  haloOpacity: 0,
};

// Earthy, muted tones around the sage: still one hue per category.
export const sageLightCategories: Record<CategoryKey, Tone> = {
  fingers: lightTone('#5F7A68', '#DFE7E0', '#4C6555', '#B4C7B8'),
  strength: lightTone('#A85E4A', '#F2DED6', '#8A4634', '#E3B4A5'),
  climbing: lightTone('#5B7590', '#DDE5ED', '#455E78', '#B3C3D4'),
  mobility: lightTone('#3D7B76', '#D7EAE7', '#2E6560', '#A6D0CB'),
  conditioning: lightTone('#8E6178', '#EEDFE6', '#744A60', '#D6B5C6'),
  warmup: lightTone('#7A7469', '#E6E1D8', '#5E5950', '#CBC4B7'),
};

export const sageDarkCategories: Record<CategoryKey, Tone> = {
  fingers: darkTone('#9DB2A2', '#2D3830', '#B3C4B7', g.charcoal[900]),
  strength: darkTone('#E0A090', '#3F2C27', '#EBB3A5', g.charcoal[900]),
  climbing: darkTone('#9CB3CC', '#28323D', '#B3C5D8', g.charcoal[900]),
  mobility: darkTone('#8FC4BE', '#223A37', '#A6D3CE', g.charcoal[900]),
  conditioning: darkTone('#C9A0B6', '#3A2B33', '#D9B6C8', g.charcoal[900]),
  warmup: darkTone('#ABA59B', '#33322F', '#C0BAB0', g.charcoal[900]),
};

export const sageTimerPhases: Record<TimerPhaseKey, TimerPhaseColors> = {
  prep: { bg: '#262625', gradient: ['#33332F', '#151514'], fg: '#D5E0D7', track: 'rgba(213, 224, 215, 0.18)' },
  on: { bg: '#4C6555', gradient: ['#557060', '#3F5847'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
  off: { bg: '#2F6560', gradient: ['#336D68', '#26524E'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
  rest: { bg: '#3B5571', gradient: ['#405C7A', '#30465E'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
  switch: { bg: '#8A4634', gradient: ['#95503D', '#743A2B'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
  done: { bg: '#2E744B', gradient: ['#327D52', '#265F3E'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
};

// ---------------------------------------------------------------------------
// Midnight theme: pure black (dark) or pure white (light) and the periwinkle
// blue of a glowing night-sky tile. Numbers in dot-matrix figures, actions in
// glass, no halo.

export const midnight = {
  blue: {
    50: '#EEF0FF', 100: '#E1E4FF', 200: '#C5CAFF', 300: '#A6ACF7', 400: '#878DEF',
    500: '#6A6FE2', 600: '#5154C9', 700: '#3F40A8', 800: '#2B2A78', 900: '#16154A', 950: '#0B0A24',
  },
  black: { 0: '#000000', 50: '#0B0B0F', 100: '#141419', 200: '#1E1E25', 300: '#2C2C36' },
  white: { 0: '#FFFFFF', 50: '#F5F5F9', 100: '#EEEEF4', 200: '#E3E3EC', 300: '#CFD0DE' },
  grey: { light: '#565668', mid: '#7A7A8E', soft: '#A3A3B5', text: '#F4F4F8', ink: '#0A0A12' },
} as const;

const m = midnight;

export const midnightLightColors: ColorTokens = {
  bg: m.white[0],
  surface: m.white[0],
  card: m.white[50],
  cardTranslucent: 'rgba(255, 255, 255, 0.72)',
  border: m.white[200],
  track: m.white[100],
  trackStrong: m.white[300],
  textPrimary: m.grey.ink,
  textSecondary: m.grey.light,
  textTertiary: '#86869A',
  textInverse: m.white[0],
  accent: m.blue[600],
  accentText: m.blue[700],
  onAccent: '#FFFFFF',
  accentSubtle: 'rgba(81, 84, 201, 0.12)',
  success: '#1F7A52',
  successSubtle: 'rgba(31, 122, 82, 0.12)',
  danger: '#C23B31',
  dangerSubtle: 'rgba(194, 59, 49, 0.10)',
  info: '#2468B0',
  infoSubtle: 'rgba(36, 104, 176, 0.12)',
  missed: '#86869A',
  missedSubtle: m.white[200],
  scrim: 'rgba(10, 10, 18, 0.35)',
  shadow: 'rgba(22, 21, 74, 0.12)',
};

export const midnightDarkColors: ColorTokens = {
  bg: m.black[0],
  surface: m.black[50],
  card: m.black[100],
  cardTranslucent: 'rgba(20, 20, 25, 0.8)',
  border: m.black[200],
  track: m.black[200],
  trackStrong: m.black[300],
  textPrimary: m.grey.text,
  textSecondary: m.grey.soft,
  textTertiary: m.grey.mid,
  textInverse: m.black[0],
  accent: m.blue[400],
  accentText: m.blue[300],
  onAccent: m.black[0],
  accentSubtle: 'rgba(135, 141, 239, 0.18)',
  success: '#6FD3A0',
  successSubtle: 'rgba(111, 211, 160, 0.14)',
  danger: '#FF8F86',
  dangerSubtle: 'rgba(255, 143, 134, 0.14)',
  info: '#7CC0F5',
  infoSubtle: 'rgba(124, 192, 245, 0.14)',
  missed: m.grey.mid,
  missedSubtle: m.black[200],
  scrim: 'rgba(0, 0, 0, 0.6)',
  shadow: 'rgba(0, 0, 0, 0.5)',
};

// No halo in this theme: the halo values are never painted.
export const midnightLightGradients: GradientTokens = {
  accent: [m.blue[300], m.blue[600]],
  accentFill: [m.blue[600], m.blue[700]],
  glow: [m.blue[100], m.blue[50]],
  glowText: m.grey.ink,
  haloViolet: m.blue[200],
  haloRose: m.blue[100],
  haloOpacity: 0,
};

// The glowing tile: night blue at its heart, periwinkle at the rim.
export const midnightDarkGradients: GradientTokens = {
  accent: [m.blue[200], m.blue[400]],
  accentFill: [m.blue[300], m.blue[400]],
  glow: [m.blue[800], m.blue[950]],
  glowText: m.grey.text,
  haloViolet: m.blue[800],
  haloRose: m.blue[900],
  haloOpacity: 0,
};

// Cool, clear tones around the blue: still one hue per category.
export const midnightLightCategories: Record<CategoryKey, Tone> = {
  fingers: lightTone('#5154C9', '#E1E4FF', '#3F40A8', '#B5BAFA'),
  strength: lightTone('#B4508F', '#F8E0EF', '#923A72', '#EDB3D7'),
  climbing: lightTone('#2F7BC0', '#DDEBF8', '#22609A', '#A9CDEE'),
  mobility: lightTone('#2C8A8A', '#D8EFEF', '#1F6C6C', '#A2D6D6'),
  conditioning: lightTone('#B86A3C', '#F8E4D8', '#8F4E28', '#F0C2A4'),
  warmup: lightTone('#727287', '#E8E8EF', '#565668', '#C9C9D6'),
};

export const midnightDarkCategories: Record<CategoryKey, Tone> = {
  fingers: darkTone('#959AF2', '#1D1C4A', '#A6ACF7', m.black[0]),
  strength: darkTone('#E79AC9', '#3D1A31', '#F0B2D7', m.black[0]),
  climbing: darkTone('#8CC2F2', '#14283D', '#A8D2F6', m.black[0]),
  mobility: darkTone('#86D1D1', '#123333', '#A2DEDE', m.black[0]),
  conditioning: darkTone('#EDB08C', '#3A2416', '#F2C4A8', m.black[0]),
  warmup: darkTone('#A3A3B5', '#1E1E25', '#BCBCCB', m.black[0]),
};

export const midnightTimerPhases: Record<TimerPhaseKey, TimerPhaseColors> = {
  prep: { bg: '#0B0A24', gradient: ['#16154A', '#000000'], fg: '#C5CAFF', track: 'rgba(197, 202, 255, 0.18)' },
  on: { bg: '#3F40A8', gradient: ['#4A4CBC', '#2B2A78'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
  off: { bg: '#176B70', gradient: ['#1A767B', '#115257'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
  rest: { bg: '#1D4F8C', gradient: ['#215899', '#173E6E'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
  switch: { bg: '#8A2E72', gradient: ['#98367E', '#70245C'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
  done: { bg: '#1B7552', gradient: ['#1E8058', '#14614A'], fg: '#FFFFFF', track: 'rgba(255, 255, 255, 0.22)' },
};

// ---------------------------------------------------------------------------
// Film: grey paper and ink, one lemon highlight, analogue photography.

const f = { ink: '#161616', lemon: '#F3F17C', paper: '#EFEFEC', white: '#FFFFFF', bone: '#FAFAF7', dark: '#181818' } as const;

export const filmLightColors: ColorTokens = {
  bg: f.paper,
  surface: '#F6F6F3',
  card: f.white,
  cardTranslucent: 'rgba(255, 255, 255, 0.92)',
  border: '#DDDDD8',
  track: '#E4E4DF',
  trackStrong: '#CFCFCA',
  textPrimary: f.ink,
  textSecondary: '#5E5E5B',
  textTertiary: '#82827D',
  textInverse: f.white,
  accent: f.ink,
  accentText: f.ink,
  onAccent: f.lemon,
  accentSubtle: 'rgba(243, 241, 124, 0.7)',
  success: '#1F7349',
  successSubtle: 'rgba(31, 115, 73, 0.12)',
  danger: '#B3261E',
  dangerSubtle: 'rgba(179, 38, 30, 0.10)',
  info: '#2A618F',
  infoSubtle: 'rgba(42, 97, 143, 0.12)',
  missed: '#82827D',
  missedSubtle: '#E4E4DF',
  scrim: 'rgba(0, 0, 0, 0.28)',
  shadow: 'rgba(0, 0, 0, 0.16)',
};

export const filmDarkColors: ColorTokens = {
  bg: f.dark,
  surface: '#1F1F1E',
  card: '#282827',
  cardTranslucent: 'rgba(40, 40, 39, 0.92)',
  border: '#3A3A38',
  track: '#3A3A38',
  trackStrong: '#4A4A47',
  textPrimary: f.bone,
  textSecondary: '#B0B0AB',
  textTertiary: '#8A8A85',
  textInverse: f.dark,
  accent: f.lemon,
  accentText: f.lemon,
  onAccent: f.ink,
  accentSubtle: 'rgba(243, 241, 124, 0.18)',
  success: '#8FD6A8',
  successSubtle: 'rgba(143, 214, 168, 0.14)',
  danger: '#FF9A8C',
  dangerSubtle: 'rgba(255, 154, 140, 0.14)',
  info: '#9CC4EC',
  infoSubtle: 'rgba(156, 196, 236, 0.14)',
  missed: '#8A8A85',
  missedSubtle: '#3A3A38',
  scrim: 'rgba(0, 0, 0, 0.55)',
  shadow: 'rgba(0, 0, 0, 0.5)',
};

export const filmLightGradients: GradientTokens = {
  accent: [f.ink, f.ink],
  accentFill: [f.ink, f.ink],
  glow: [f.white, f.white],
  glowText: f.ink,
  haloViolet: f.lemon,
  haloRose: f.lemon,
  haloOpacity: 0,
};

export const filmDarkGradients: GradientTokens = {
  accent: [f.lemon, f.lemon],
  accentFill: [f.lemon, f.lemon],
  glow: ['#282827', '#282827'],
  glowText: f.bone,
  haloViolet: f.lemon,
  haloRose: f.lemon,
  haloOpacity: 0,
};

/** The tint of each category photo: rings, checks. Carries ink text. */
const filmPrints: Record<CategoryKey, string> = {
  fingers: '#DB9FB3',
  strength: '#B7A4D4',
  climbing: '#DDB282',
  mobility: '#8CC3BD',
  conditioning: '#C9C08A',
  warmup: '#E59B80',
};

export const filmLightCategories: Record<CategoryKey, Tone> = {
  fingers: lightTone('#A8506E', '#F6E5EB', '#8E3F5B', filmPrints.fingers),
  strength: lightTone('#7A60A6', '#ECE6F5', '#654D8E', filmPrints.strength),
  climbing: lightTone('#96682B', '#F6EADB', '#7B531F', filmPrints.climbing),
  mobility: lightTone('#2F7C75', '#DDEFED', '#26655F', filmPrints.mobility),
  conditioning: lightTone('#7D7433', '#F0EDDB', '#655D27', filmPrints.conditioning),
  warmup: lightTone('#B0502F', '#F9E6DF', '#933F23', filmPrints.warmup),
};

export const filmDarkCategories: Record<CategoryKey, Tone> = {
  fingers: darkTone(filmPrints.fingers, '#3F2B32', '#E6B7C6', f.ink),
  strength: darkTone(filmPrints.strength, '#332D3D', '#CBBCE2', f.ink),
  climbing: darkTone(filmPrints.climbing, '#3D3123', '#E8C8A3', f.ink),
  mobility: darkTone(filmPrints.mobility, '#213634', '#A9D4CF', f.ink),
  conditioning: darkTone(filmPrints.conditioning, '#38351F', '#D9D2A6', f.ink),
  warmup: darkTone(filmPrints.warmup, '#432A22', '#EEB49F', f.ink),
};

// Used by the session bar and the Live Activity; the timer screen is a photo.
export const filmTimerPhases: Record<TimerPhaseKey, TimerPhaseColors> = {
  prep: { bg: '#24201D', gradient: ['#2E2925', '#151210'], fg: f.lemon, track: 'rgba(243, 241, 124, 0.2)' },
  on: { bg: '#74283F', gradient: ['#74283F', '#4E1A2A'], fg: f.lemon, track: 'rgba(243, 241, 124, 0.24)' },
  off: { bg: '#3A3432', gradient: ['#3A3432', '#24201D'], fg: f.lemon, track: 'rgba(243, 241, 124, 0.2)' },
  rest: { bg: '#24201D', gradient: ['#2E2925', '#151210'], fg: f.lemon, track: 'rgba(243, 241, 124, 0.2)' },
  switch: { bg: '#24201D', gradient: ['#2E2925', '#151210'], fg: f.lemon, track: 'rgba(243, 241, 124, 0.2)' },
  done: { bg: '#161616', gradient: ['#24201D', '#161616'], fg: f.lemon, track: 'rgba(243, 241, 124, 0.2)' },
};

/** What only the Film theme has: its layouts read these; null in every other theme. */
export type FilmTokens = {
  /** Today, the selected value, a new record. Carries `ink` text. */
  lemon: string;
  ink: string;
  prints: Record<CategoryKey, string>;
  /** What is left to do in a ring or a bar. */
  off: string;
  /** The week in progress in a program bar. */
  now: string;
  /** Round button on the background. */
  button: string;
  /** Round − and + buttons on a card. */
  step: string;
};

const filmLight: FilmTokens = { lemon: f.lemon, ink: f.ink, prints: filmPrints, off: '#CFCFCA', now: '#D6CC2C', button: f.white, step: f.paper };
const filmDark: FilmTokens = { lemon: f.lemon, ink: f.ink, prints: filmPrints, off: '#4A4A47', now: f.lemon, button: '#3A3A38', step: '#3A3A38' };

// ---------------------------------------------------------------------------
// Themes: a name (stored in `user_profile.palette`) and a mode (light, dark).

export { themePalettes as themeNames } from '../db/enums';
export type ThemeName = (typeof import('../db/enums').themePalettes)[number];
/** Theme of a new profile, and of the screens shown before there is one. */
export const DEFAULT_THEME_NAME: ThemeName = 'film';
export type ThemePreference = 'dark' | 'light' | 'system';
export const DEFAULT_THEME: ThemePreference = 'light';
export type ThemeMode = 'light' | 'dark';

export type ThemeSet = {
  colors: ColorTokens;
  gradients: GradientTokens;
  categories: Record<CategoryKey, Tone>;
  timer: Record<TimerPhaseKey, TimerPhaseColors>;
  /** Soft glows behind screens and the timer. */
  halo: boolean;
  /** Key figures and the countdown in dot-matrix figures (`pixelFont`). */
  pixel: boolean;
  /** Liquid Glass behind the main actions (iOS 26+; plain fill elsewhere). */
  glass: boolean;
  /** Its own layouts, photos and hand-cut figures (`src/features/film`); null elsewhere. */
  film: FilmTokens | null;
};

export const themes: Record<ThemeName, Record<ThemeMode, ThemeSet>> = {
  sage: {
    light: { colors: sageLightColors, gradients: sageLightGradients, categories: sageLightCategories, timer: sageTimerPhases, halo: false, pixel: false, glass: false, film: null },
    dark: { colors: sageDarkColors, gradients: sageDarkGradients, categories: sageDarkCategories, timer: sageTimerPhases, halo: false, pixel: false, glass: false, film: null },
  },
  lavender: {
    light: { colors: lightColors, gradients: lightGradients, categories: lightCategories, timer: timerPhases, halo: true, pixel: false, glass: false, film: null },
    dark: { colors: darkColors, gradients: darkGradients, categories: darkCategories, timer: timerPhases, halo: true, pixel: false, glass: false, film: null },
  },
  midnight: {
    light: {
      colors: midnightLightColors,
      gradients: midnightLightGradients,
      categories: midnightLightCategories,
      timer: midnightTimerPhases,
      halo: false,
      pixel: true,
      glass: true,
      film: null,
    },
    dark: {
      colors: midnightDarkColors,
      gradients: midnightDarkGradients,
      categories: midnightDarkCategories,
      timer: midnightTimerPhases,
      halo: false,
      pixel: true,
      glass: true,
      film: null,
    },
  },
  film: {
    light: {
      colors: filmLightColors,
      gradients: filmLightGradients,
      categories: filmLightCategories,
      timer: filmTimerPhases,
      halo: false,
      pixel: false,
      glass: false,
      film: filmLight,
    },
    dark: {
      colors: filmDarkColors,
      gradients: filmDarkGradients,
      categories: filmDarkCategories,
      timer: filmTimerPhases,
      halo: false,
      pixel: false,
      glass: false,
      film: filmDark,
    },
  },
};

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
  /** Distance travelled by the timer content when it moves to another step. */
  stepOffset: 48,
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
  /** Day ring of the week strip on Home. */
  ring: 40,
  /** Arc of a done or partly done day. */
  ringStroke: 3.5,
  /** Track of a planned or missed day. */
  ringStrokeThin: 1.5,
  /** Small pill buttons (week strip `Today`), padded to `touch.min` by hit slop. */
  pill: 32,
  /** One week in the progress bar of a program. */
  segment: { height: 6, radius: 2 },
  handle: { width: 36, height: 4 },
} as const;

const family = {
  regular: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  semibold: 'Figtree_600SemiBold',
  bold: 'Figtree_700Bold',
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
 * Changing numbers (timer, counters) are laid out one character per
 * fixed-width cell (see `Digits`), so they never shift, whatever the font
 * features. Widths in em: the widest Figtree digit and colon, bold.
 */
export const digitCell = { digit: 0.65, narrow: 0.34, space: 0.3 } as const;

/** Dot-matrix font of the `pixel` themes, round dots. Monospaced: every glyph is 0.6 em. */
export const pixelFont = 'DotoRound';
export const pixelDigitCell = { digit: 0.6, narrow: 0.6, space: 0.6 } as const;
export type DigitCell = { digit: number; narrow: number; space: number };

/** Variants drawn in `pixelFont` when the theme has `pixel`: the key figures. */
export const pixelVariants: ReadonlySet<keyof typeof typography> = new Set(['timer', 'timerCompact', 'metric']);

const inter = {
  medium: 'InterTight_500Medium',
  semibold: 'InterTight_600SemiBold',
  bold: 'InterTight_700Bold',
  heavy: 'InterTight_800ExtraBold',
} as const;

/** Figures in a list of the Film theme. */
export const filmMono = { medium: 'IBMPlexMono_500Medium', semibold: 'IBMPlexMono_600SemiBold' } as const;

export type VariantStyle = { fontFamily: string; letterSpacing?: number; textTransform?: 'uppercase' };

/** Tight letters: tracking in em, turned into points at the variant's size. */
const tight = (variant: keyof typeof typography, fontFamily: string, em: number): VariantStyle => ({
  fontFamily,
  letterSpacing: typography[variant].fontSize * em,
});

/** Film sets the same scale in Inter Tight, and its small labels in typewriter capitals. */
export const filmTypography: Record<keyof typeof typography, VariantStyle> = {
  timer: tight('timer', inter.heavy, -0.03),
  timerCompact: tight('timerCompact', inter.heavy, -0.03),
  displayL: tight('displayL', inter.heavy, -0.035),
  displayM: tight('displayM', inter.heavy, -0.035),
  metric: tight('metric', inter.heavy, -0.03),
  metricUnit: tight('metricUnit', inter.bold, -0.01),
  hero: tight('hero', inter.heavy, -0.035),
  title1: tight('title1', inter.heavy, -0.035),
  title2: tight('title2', inter.heavy, -0.03),
  title3: tight('title3', inter.heavy, -0.02),
  body: tight('body', inter.medium, -0.01),
  bodyStrong: tight('bodyStrong', inter.bold, -0.01),
  bodySm: tight('bodySm', inter.medium, 0),
  label: { fontFamily: filmMono.medium, letterSpacing: 0.2, textTransform: 'uppercase' },
  caption: tight('caption', inter.semibold, 0),
};
/** The widest Inter Tight digit, heavy. */
export const filmDigitCell = { digit: 0.66, narrow: 0.34, space: 0.3 } as const;

/** CSS gradient for the `experimental_backgroundImage` style. */
export function linearGradient(stops: readonly string[], angle = 135): string {
  return `linear-gradient(${angle}deg, ${stops.join(', ')})`;
}
