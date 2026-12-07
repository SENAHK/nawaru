import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useId, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { GlassFill, useGlass } from '@/components/glass-fill';
import { canDrawPixels, PixelDigits, pixelDigitsEm } from '@/components/pixel-digits';
import { formatCountdown } from '@/lib/format';
import {
  border,
  motion,
  opacity,
  radius,
  size,
  space,
  timerGlassTint,
  timerPausedOverlay,
  touch,
  typography,
  useTheme,
} from '@/theme';

import { climbRestS } from './build-steps';
import { phaseLabel, sideName, timerContext, upNext } from './labels';
import { currentStep, progress, remainingMs } from './machine';
import { dispatch, toggleSounds, type Session } from './store';
import type { TimerState } from './types';
import { useStepSlide } from './use-step-slide';

const REFRESH_MS = 100;
// Liquid Glass exists from iOS 26; earlier, the panel stays opaque.
const LIQUID_GLASS = isLiquidGlassAvailable();

/** `#RRGGBB` at the given opacity, as `#RRGGBBAA`. */
const withOpacity = (hex: string, value: number) =>
  `${hex}${Math.round(value * 255).toString(16).padStart(2, '0')}`;

/** Re-renders on a short interval while the timer is running. */
export function useNow(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), REFRESH_MS);
    return () => clearInterval(id);
  }, [running]);
  return now;
}

type TimerPanelProps = {
  session: Session;
  timer: TimerState;
  focus: boolean;
  onToggleFocus: () => void;
  onClose: () => void;
};

export function TimerPanel({ session, timer, focus, onToggleFocus, onClose }: TimerPanelProps) {
  const { timer: timerColors, halo } = useTheme();
  const insets = useSafeAreaInsets();
  const running = timer.status === 'running';
  const paused = timer.status === 'paused';
  // The refresh clock can lag one frame behind a transition.
  const now = Math.max(useNow(running), timer.stepStartedAt);

  const step = currentStep(timer);
  const phase = step?.phase ?? 'done';
  // The rest between sides looks like any rest.
  const palette = timerColors[phase === 'switch' ? 'rest' : phase];
  const remaining = remainingMs(timer, now);
  const manual = step != null && step.durationS == null;
  const active = running || paused;
  // A manual step has no clock: it shows what to do, and a check ends it.
  // A boulder climbed several times is checked climb by climb: "2 OF 3".
  const byClimb = climbRestS(session.dosage) != null && step?.repIndex != null;
  const manualTarget = byClimb
    ? { count: step?.repIndex ?? 0, unit: `OF ${session.dosage.itemsPerRound ?? 0}` }
    : session.dosage.scheme === 'circuit'
      ? { count: session.dosage.itemsPerRound ?? 0, unit: 'CLIMBS' }
      : { count: session.dosage.reps ?? 0, unit: 'REPS' };
  const ratio = progress(timer, now);
  const { soundsEnabled } = session.settings;
  const context = timerContext(session, step);

  const countdownStyle = focus ? typography.timer : typography.timerCompact;
  const SideArrow = step?.side === 'left' ? ArrowLeft : ArrowRight;
  const label = paused ? 'PAUSED' : phaseLabel(step, session.usesHangboard);
  // On one side at a time, the hand is the headline and the phase sits above
  // the countdown; during the rest between sides, no hand is shown.
  const sided = step?.side != null && phase !== 'switch';
  const glass = !focus && LIQUID_GLASS;
  // The phase, countdown and up next slide in the direction the timer moves.
  const slide = useStepSlide(timer);

  return (
    <Animated.View
      style={[
        styles.root,
        focus ? styles.focus : styles.floating,
        {
          paddingTop: insets.top,
          backgroundColor: glass ? 'transparent' : palette.bg,
          transitionProperty: 'backgroundColor',
          transitionDuration: motion.slow,
        },
      ]}>
      {/* Above the log, the panel is tinted glass: the sets scroll under it. */}
      {glass ? (
        <GlassView
          style={StyleSheet.absoluteFill}
          glassEffectStyle="regular"
          // A see-through tint: an opaque one hides what scrolls under the panel.
          tintColor={withOpacity(palette.bg, timerGlassTint)}
          colorScheme="dark"
        />
      ) : null}
      {halo ? <PhaseGlow color={palette.fg} /> : null}
      {paused ? <View pointerEvents="none" style={styles.pausedOverlay} /> : null}

      <View style={styles.topBar}>
        <PanelButton icon={ChevronDown} label="Close" color={palette.fg} onPress={onClose} />
        <Animated.View style={[styles.phase, slide]}>
          {sided ? (
            <View accessible accessibilityLabel={`${sideName(step?.side ?? null)} hand`} style={[styles.side, styles.phase]}>
              <SideArrow size={focus ? space[12] : space[6]} strokeWidth={SIDE_ARROW_STROKE} color={palette.fg} />
              <AppText
                variant={focus ? 'displayL' : 'title2'}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.5}
                style={{ color: palette.fg }}>
                {sideName(step?.side ?? null)}
              </AppText>
            </View>
          ) : (
            <AppText
              variant={focus ? 'displayL' : 'title2'}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
              style={[styles.phase, styles.phaseText, { color: palette.fg }]}>
              {label}
            </AppText>
          )}
        </Animated.View>
        <PanelButton
          icon={soundsEnabled ? Volume2 : VolumeX}
          label={soundsEnabled ? 'Mute sounds' : 'Unmute sounds'}
          color={palette.fg}
          onPress={toggleSounds}
        />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={focus ? 'Show the log' : 'Enlarge the timer'}
        onPress={onToggleFocus}
        style={[styles.countdown, focus && styles.countdownFocus]}>
        <Animated.View style={[styles.countdownContent, focus && styles.countdownContentFocus, slide]}>
          {sided ? (
            <AppText
              variant={focus ? 'displayL' : 'displayM'}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
              style={{ color: palette.fg }}>
              {label}
            </AppText>
          ) : null}
          <ProgressRing show={focus} ratio={ratio} color={palette.fg} track={palette.track}>
            <CountdownDigits
              value={phase === 'done' ? '✓' : manual ? String(manualTarget.count) : formatCountdown(remaining ?? 0)}
              textStyle={countdownStyle}
              color={palette.fg}
            />
            {manual ? (
              <AppText variant={focus ? 'displayM' : 'title2'} style={{ color: palette.fg }}>
                {manualTarget.unit}
              </AppText>
            ) : null}
          </ProgressRing>
          {focus && context ? (
            <AppText variant="title2" style={{ color: palette.fg }}>
              {context}
            </AppText>
          ) : null}
        </Animated.View>
      </Pressable>

      {active ? (
        <View style={styles.controls}>
          <PanelButton icon={SkipBack} label="Previous step" color={palette.fg} onPress={() => dispatch('back')} />
          {manual && !paused ? (
            <PanelButton
              icon={Check}
              label={byClimb ? 'Climb done' : session.dosage.scheme === 'circuit' ? 'Round done' : 'Set done'}
              color={palette.fg}
              large
              onGlass={glass}
              onPress={() => dispatch('completeManual')}
            />
          ) : (
            <PanelButton
              icon={paused ? Play : Pause}
              label={paused ? 'Resume' : 'Pause'}
              color={palette.fg}
              large
              onGlass={glass}
              onPress={() => dispatch(paused ? 'resume' : 'pause')}
            />
          )}
          <PanelButton icon={SkipForward} label="Next step" color={palette.fg} onPress={() => dispatch('skip')} />
          {phase === 'rest' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add 30 seconds of rest"
              onPress={() => dispatch('addRest')}
              style={({ pressed }) => [
                styles.textButton,
                styles.addRest,
                { backgroundColor: palette.track, opacity: pressed ? opacity.pressed : 1 },
              ]}>
              <AppText variant="bodyStrong" style={{ color: palette.fg }}>
                +30s
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* The ring shows the progress in focus mode; the compact panel keeps a bar. */}
      {focus ? null : (
        <View style={[styles.progressTrack, { backgroundColor: palette.track }]}>
          {ratio != null ? (
            <View style={[styles.progressFill, { width: `${ratio * 100}%`, backgroundColor: palette.fg }]} />
          ) : null}
        </View>
      )}

      <Animated.View style={[styles.upNext, focus && { paddingBottom: insets.bottom + space[3] }, slide]}>
        <AppText variant={focus ? 'title3' : 'bodySm'} style={{ color: palette.fg }}>
          {active ? upNext(timer, session.usesHangboard, session.dosage) : 'Check your sets, then save'}
        </AppText>
      </Animated.View>
    </Animated.View>
  );
}

const SIDE_ARROW_STROKE = 2.5;
const RING_STROKE = 10;
const RING_MAX = 420;

/** Soft light at the top of the panel, in the text colour of the phase. */
function PhaseGlow({ color }: { color: string }) {
  const id = useId();
  return (
    <View pointerEvents="none" style={styles.glow}>
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={id} cx="30" cy="0" r="90" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={color} stopOpacity={0.22} />
            <Stop offset="0.5" stopColor={color} stopOpacity={0.07} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100" height="100" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

type ProgressRingProps = {
  /** Focus mode only; otherwise the children are rendered as they are. */
  show: boolean;
  ratio: number | null;
  color: string;
  track: string;
  children: ReactNode;
};

/** Ring around the countdown that fills as the step goes by. */
function ProgressRing({ show, ratio, color, track, children }: ProgressRingProps) {
  const { width } = useWindowDimensions();
  if (!show) return <>{children}</>;
  const diameter = Math.min(width - space[4] * 2, RING_MAX);
  const r = (diameter - RING_STROKE) / 2;
  const circumference = 2 * Math.PI * r;
  return (
    <View style={[styles.ring, { width: diameter, height: diameter }]}>
      <Svg width={diameter} height={diameter} style={styles.ringSvg}>
        <Circle cx={diameter / 2} cy={diameter / 2} r={r} stroke={track} strokeWidth={RING_STROKE} fill="none" />
        {ratio != null ? (
          <Circle
            cx={diameter / 2}
            cy={diameter / 2}
            r={r}
            stroke={color}
            strokeWidth={RING_STROKE}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - ratio)}
            transform={`rotate(-90 ${diameter / 2} ${diameter / 2})`}
          />
        ) : null}
      </Svg>
      {children}
    </View>
  );
}

type CountdownTextStyle = typeof typography.timer | typeof typography.timerCompact;

/**
 * Countdown digits at the token size, scaled down to fit the panel width.
 * Each character sits in a fixed-width cell of the theme's number font, so the
 * countdown does not shift sideways as digits change. Pixel themes draw it in
 * round dots (`PixelDigits`), with a colon that matches the digits.
 */
function CountdownDigits({ value, textStyle, color }: { value: string; textStyle: CountdownTextStyle; color: string }) {
  const { digitCell, fontFamily, pixel } = useTheme();
  const [maxWidth, setMaxWidth] = useState<number | null>(null);
  const chars = [...value];
  const dots = pixel && canDrawPixels(value);
  const digitEm = digitCell.digit;
  const colonEm = digitCell.narrow;
  const family = fontFamily(textStyle === typography.timer ? 'timer' : 'timerCompact');
  const em = dots ? pixelDigitsEm(value) : chars.reduce((sum, char) => sum + (char === ':' ? colonEm : digitEm), 0);
  const fontSize = maxWidth == null ? textStyle.fontSize : Math.min(textStyle.fontSize, Math.floor(maxWidth / em));
  return (
    <View
      accessible
      accessibilityLabel={value}
      onLayout={(event) => setMaxWidth(event.nativeEvent.layout.width)}
      style={[styles.digitsFrame, { opacity: maxWidth == null ? 0 : 1 }]}>
      <View style={styles.digitsRow}>
        {dots ? <PixelDigits value={value} fontSize={fontSize} color={color} /> : null}
        {dots ? null : chars.map((char, index) => (
          <AppText
            key={index}
            maxFontSizeMultiplier={1}
            style={[
              textStyle,
              {
                fontFamily: family,
                fontSize,
                lineHeight: fontSize,
                width: fontSize * (char === ':' ? colonEm : digitEm),
                textAlign: 'center',
                color,
              },
            ]}>
            {char}
          </AppText>
        ))}
      </View>
    </View>
  );
}

function PanelButton({
  icon: Icon,
  label,
  color,
  large,
  onGlass,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  color: string;
  large?: boolean;
  /** The panel itself is glass: no glass button on top of it. */
  onGlass?: boolean;
  onPress: () => void;
}) {
  const { timer: timerColors } = useTheme();
  const glass = useGlass(!!large && !onGlass);
  const dimension = large ? touch.timer : touch.min;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.panelButton,
        { width: dimension, height: dimension, opacity: pressed ? opacity.pressed : 1 },
        large && (glass ? styles.panelButtonGlass : { backgroundColor: timerColors.on.track }),
      ]}>
      {glass ? <GlassFill colorScheme="dark" /> : null}
      <Icon size={large ? space[8] : size.icon.lg} strokeWidth={size.iconStroke} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
  focus: { flex: 1 },
  floating: { borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl, borderCurve: 'continuous' },
  pausedOverlay: { position: 'absolute', inset: 0, backgroundColor: timerPausedOverlay },
  glow: { position: 'absolute', inset: 0 },
  ring: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[5] },
  ringSvg: { position: 'absolute' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[2],
  },
  countdown: { alignItems: 'center', paddingVertical: space[2] },
  countdownFocus: { flex: 1, justifyContent: 'center' },
  countdownContent: { alignSelf: 'stretch', alignItems: 'center', gap: space[1] },
  countdownContentFocus: { gap: space[4] },
  side: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  phase: { flexShrink: 1, justifyContent: 'center' },
  phaseText: { textAlign: 'center' },
  digitsFrame: { alignSelf: 'stretch', paddingHorizontal: space[4] },
  digitsRow: { flexDirection: 'row', justifyContent: 'center' },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[8],
    paddingBottom: space[4],
  },
  panelButton: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  panelButtonGlass: { overflow: 'hidden' },
  textButton: {
    minHeight: touch.min,
    justifyContent: 'center',
    paddingHorizontal: space[4],
    borderRadius: radius.full,
  },
  addRest: { position: 'absolute', right: space[4], bottom: space[4] + space[2] },
  progressTrack: { height: border.selected * 2 },
  progressFill: { height: border.selected * 2 },
  upNext: { alignItems: 'center', paddingVertical: space[2] },
});
