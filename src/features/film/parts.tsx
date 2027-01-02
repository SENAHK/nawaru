import { Image } from 'expo-image';
import type { LucideIcon } from 'lucide-react-native';
import { Check, ChevronRight, Play, Plus } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type TextProps, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { Enter } from '@/components/enter';
import { PressableScale } from '@/components/pressable-scale';
import type { Category } from '@/db/enums';
import { filmDarkCategories, filmMono, size, space, touch, useTheme, type FilmTokens } from '@/theme';

import { climbingBoulder } from './boulders';
import { CutText } from './cut-text';
import { ringArcs, type Figure } from './figures';
import { canCut } from './glyphs';

/** Tokens of the Film theme. Only its own screens call this. */
export function useFilm(): FilmTokens {
  const { film } = useTheme();
  if (!film) throw new Error('A Film screen is shown in another theme');
  return film;
}

/** Corners of the Film cards. */
export const CARD_RADIUS = 26;
export const CONTROL_RADIUS = 18;

// ---------------------------------------------------------------------------
// Photos

const photos: Record<Category, number> = {
  strength: require('@/assets/images/film/conditioning.webp'),
  // Retired category, drawn as the one that took its name.
  conditioning: require('@/assets/images/film/conditioning.webp'),
  fingers: require('@/assets/images/film/fingers.webp'),
  climbing: climbingBoulder.color,
  mobility: require('@/assets/images/film/mobility.webp'),
  warmup: require('@/assets/images/film/warmup.webp'),
};

/** The object photographed for a category. Decorative: the name is always next to it. */
export function CategoryPhoto({ category, width, height, style }: { category: Category; width: number; height: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={style}>
      <Image source={photos[category]} contentFit="contain" style={{ width, height }} />
    </View>
  );
}

/** The tent of a rest day. Decorative: the title says it. */
export function RestPhoto({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.restPhoto, style]}>
      <Image source={require('@/assets/images/film/rest.webp')} contentFit="contain" style={styles.fill} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Text

type MonoProps = TextProps & { strong?: boolean; color?: 'textPrimary' | 'textSecondary'; size?: number };

/** Figures in a list: typewriter, not capitals. */
export function Mono({ strong, color = 'textPrimary', size: fontSize = 15, style, ...rest }: MonoProps) {
  return (
    <AppText
      variant="bodySm"
      color={color}
      style={[{ fontFamily: strong ? filmMono.semibold : filmMono.medium, fontSize, letterSpacing: -0.4 }, style]}
      {...rest}
    />
  );
}

/** Two or three big figures side by side. */
export function Figures({ figures, height = 42, style }: { figures: Figure[]; height?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.figures, figures.length < 3 && styles.pair, style]}>
      {figures.map(({ label, value, unit }) => (
        <View key={label} accessible accessibilityLabel={`${label} ${value}${unit ? ` ${unit}` : ''}`} style={styles.figure}>
          <AppText variant="label" color="textSecondary">
            {label}
          </AppText>
          <View style={styles.figureValue}>
            <CutText height={height} label="">
              {value}
            </CutText>
            {unit ? (
              <AppText variant="metricUnit" maxFontSizeMultiplier={1}>
                {unit}
              </AppText>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Blocks

type FilmCardProps = {
  children: ReactNode;
  onPress?: () => void;
  /** False when the card wraps its own buttons: screen readers then reach them one by one. */
  accessible?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function FilmCard({ children, onPress, accessible = true, accessibilityLabel, style }: FilmCardProps) {
  const { colors } = useTheme();
  const look = [styles.card, { backgroundColor: colors.card }, style];
  if (!onPress) return <View style={look}>{children}</View>;
  return (
    <PressableScale
      accessible={accessible}
      accessibilityRole={accessible ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={look}>
      {children}
    </PressableScale>
  );
}

/** `Enter` inside a plain view that holds its place, for blocks that can appear while their screen is covered. */
export function Rise({ index, style, children }: { index?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <View style={style}>
      <Enter index={index}>{children}</Enter>
    </View>
  );
}

export function SectionHead({ title, note }: { title: string; note?: string }) {
  return (
    <View style={styles.sectionHead}>
      <AppText variant="title2" accessibilityRole="header">
        {title}
      </AppText>
      {note ? (
        <AppText variant="label" color="textSecondary">
          {note}
        </AppText>
      ) : null}
    </View>
  );
}

/** Title of a card, with a short note at the end of the line. */
export function CardHead({ title, note }: { title: string; note?: string }) {
  return (
    <View style={styles.cardHead}>
      <AppText variant="title3" accessibilityRole="header" style={styles.cardTitle}>
        {title}
      </AppText>
      {note ? (
        <AppText variant="label" color="textSecondary">
          {note}
        </AppText>
      ) : null}
    </View>
  );
}

type FilmButtonProps = {
  title: string;
  onPress: () => void;
  /** `main` is filled, `card` sits on the background, `quiet` has no fill. */
  look?: 'main' | 'card' | 'quiet';
  icon?: LucideIcon;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function FilmButton({ title, onPress, look = 'main', icon: Icon, disabled, style }: FilmButtonProps) {
  const { colors } = useTheme();
  const ink = look === 'main' ? colors.onAccent : colors.textPrimary;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        look === 'quiet' ? styles.quiet : styles.button,
        look === 'main' && { backgroundColor: colors.accent },
        look === 'card' && { backgroundColor: colors.card },
        disabled && styles.disabled,
        style,
      ]}>
      {Icon ? (
        <Icon size={look === 'quiet' ? size.icon.md : size.icon.sm + 2} strokeWidth={2.2} color={ink} fill={Icon === Play ? ink : 'none'} />
      ) : null}
      <AppText variant={look === 'quiet' ? 'bodyStrong' : 'title3'} numberOfLines={1} style={{ color: ink }}>
        {title}
      </AppText>
    </PressableScale>
  );
}

export function AddExerciseButton({ onPress }: { onPress: () => void }) {
  return <FilmButton look="quiet" icon={Plus} title="Add exercise" onPress={onPress} />;
}

type RoundButtonProps = { icon: LucideIcon; label: string; onPress: () => void; onLongPress?: () => void; onPressOut?: () => void; dark?: boolean; onCard?: boolean };

/** 48 pt round button, on the background, on a card or on the timer photo. */
export function RoundButton({ icon: Icon, label, dark, onCard, ...press }: RoundButtonProps) {
  const { colors } = useTheme();
  const film = useFilm();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      {...press}
      style={[styles.round, { backgroundColor: dark ? '#24201D' : onCard ? film.step : film.button }]}>
      <Icon size={size.icon.md} strokeWidth={2.2} color={dark ? '#FAFAF7' : colors.textPrimary} />
    </PressableScale>
  );
}

export function Chevron() {
  const { colors } = useTheme();
  return <ChevronRight size={size.icon.md} strokeWidth={2} color={colors.textSecondary} />;
}

/** Weeks of a program: done in ink, the current one in lemon. */
export function WeekBar({ weeks }: { weeks: { done: number; isCurrent: boolean }[] }) {
  const { colors } = useTheme();
  const film = useFilm();
  return (
    <View style={styles.weeks} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {weeks.map((week, index) => (
        <View key={index} style={[styles.week, { backgroundColor: film.off }]}>
          <View
            style={[
              styles.weekFill,
              { width: `${week.done * 100}%`, backgroundColor: week.isCurrent && week.done < 1 ? film.now : colors.textPrimary },
            ]}
          />
        </View>
      ))}
    </View>
  );
}

/** Title of a session: cut out when it is short, plain text otherwise. */
export function SessionTitle({ title, height = 64, maxWidth }: { title: string; height?: number; maxWidth: number }) {
  if (title.length <= 8 && canCut(title)) {
    return (
      <CutText height={height} maxWidth={maxWidth} label={title}>
        {title}
      </CutText>
    );
  }
  return (
    <AppText variant="title1" style={styles.sessionTitle}>
      {title}
    </AppText>
  );
}

/** Marks a session done, on its card. */
export function DoneTag() {
  // Also shown by the calendar, which the deprecated themes share.
  const { film, colors } = useTheme();
  const ink = film?.ink ?? colors.textPrimary;
  return (
    <View style={[styles.done, { backgroundColor: film?.lemon ?? colors.accentSubtle }]}>
      <Check size={size.icon.sm} strokeWidth={3} color={ink} />
      <AppText variant="caption" style={{ color: ink }}>
        Done
      </AppText>
    </View>
  );
}

/** On the sessions of a week the coach flagged as a deload. */
export function DeloadTag() {
  const { colors } = useTheme();
  const film = useFilm();
  return (
    <View style={[styles.done, { backgroundColor: film.step }]}>
      <AppText variant="caption" style={{ color: colors.textPrimary }}>
        Deload
      </AppText>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Session ring

type SessionRingProps = {
  items: Parameters<typeof ringArcs>[0];
  diameter: number;
  /** Red light around the ring, for a session done in full. */
  glow?: boolean;
  accessibilityLabel: string;
  children?: ReactNode;
};

/** One arc per set, in the tint of its category once done. */
export function SessionRing({ items, diameter, glow, accessibilityLabel, children }: SessionRingProps) {
  const film = useFilm();
  // On a grid of 284, as drawn in the mockup.
  const centre = 142;
  const point = (degrees: number, r: number) => {
    const angle = (degrees * Math.PI) / 180;
    return `${(centre + r * Math.sin(angle)).toFixed(1)} ${(centre - r * Math.cos(angle)).toFixed(1)}`;
  };
  const arc = (from: number, to: number, r: number) =>
    `M${point(from, r)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${point(to, r)}`;
  const arcs = ringArcs(items);
  return (
    <View accessible accessibilityLabel={accessibilityLabel} style={{ width: diameter, height: diameter }}>
      <Svg width={diameter} height={diameter} viewBox="0 0 284 284" style={StyleSheet.absoluteFill}>
        {glow
          ? [46, 38, 30].map((width) => (
              <Path key={width} d={arcs.map(({ from, to }) => arc(from, to, 118)).join('')} stroke="#FF541E" strokeOpacity={0.12} strokeWidth={width} fill="none" />
            ))
          : null}
        {arcs.map(({ from, to, category, done }, index) => (
          <Path key={index} d={arc(from, to, 118)} stroke={done ? film.prints[category] : film.off} strokeWidth={22} fill="none" />
        ))}
        {arcs.map(({ from, to, category, done }, index) =>
          done ? null : <Path key={index} d={arc(from, to, 101)} stroke={film.prints[category]} strokeWidth={5} fill="none" />,
        )}
      </Svg>
      <View style={styles.ringCentre}>{children}</View>
    </View>
  );
}

/** Colours of a check in the tint of a category, the same in light and dark. */
export const printInk = (category: Category) => filmDarkCategories[category].onFill;

const styles = StyleSheet.create({
  restPhoto: { width: 176, aspectRatio: 176 / 134 },
  fill: { flex: 1 },
  figures: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: space[3] },
  pair: { justifyContent: 'flex-start', gap: space[12] },
  figure: { gap: 7 },
  figureValue: { flexDirection: 'row', alignItems: 'flex-end', gap: space[1] },
  card: { borderRadius: CARD_RADIUS, borderCurve: 'continuous', paddingHorizontal: space[5], paddingVertical: space[4] },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginHorizontal: space[1],
    marginBottom: space[2],
  },
  cardHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[2], marginBottom: space[2] },
  cardTitle: { fontSize: 19 },
  button: {
    minHeight: 60,
    paddingHorizontal: space[4],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    borderRadius: CONTROL_RADIUS,
    borderCurve: 'continuous',
  },
  quiet: { minHeight: touch.min, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2] },
  disabled: { opacity: 0.4 },
  round: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, alignItems: 'center', justifyContent: 'center' },
  sessionTitle: { flex: 1 },
  done: { flexDirection: 'row', alignItems: 'center', gap: space[1], paddingHorizontal: space[2], height: 26, borderRadius: 8 },
  weeks: { flexDirection: 'row', gap: space[1] },
  week: { flex: 1, height: 14, borderRadius: 5, overflow: 'hidden' },
  weekFill: { height: '100%' },
  ringCentre: { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' },
});
