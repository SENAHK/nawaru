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
import { formatCountdown, formatDuration, formatLoad } from '@/lib/format';
import {
  border,
  digitCell,
  motion,
  opacity,
  radius,
  size,
  space,
  timerPausedOverlay,
  touch,
  typography,
  useTheme,
} from '@/theme';

import { setCount } from './build-steps';
import { currentStep, nextStep, progress, remainingMs } from './machine';
import { dispatch, toggleSounds, type Session } from './store';
import type { Step, TimerState } from './types';

const REFRESH_MS = 100;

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

export function phaseLabel(step: Step | null, usesHangboard: boolean): string {
  switch (step?.phase) {
    case 'prep':
      return 'GET READY';
    case 'on':
      return usesHangboard ? 'HANG' : 'GO';
    case 'off':
      return 'OFF';
    case 'rest':
      return 'REST';
    case 'switch':
      // A short rest before the other side: shown as a rest, not as a change.
      return 'REST';
    default:
      return 'DONE';
  }
}

const sideName = (side: Step['side']) => (side === 'left' ? 'LEFT' : 'RIGHT');

function upNext(timer: TimerState, usesHangboard: boolean): string {
  const step = currentStep(timer);
  const next = nextStep(timer);
  if (!step) return '';
  if (!next) return 'Up next: Done';
  const duration = next.durationS == null ? '' : ` ${formatDuration(next.durationS)}`;
  switch (next.phase) {
    case 'on': {
      const set = next.setIndex !== step.setIndex ? `Set ${next.setIndex} · ` : '';
      // After the rest between sides, say which hand goes next.
      const side = step.phase === 'switch' && next.side ? `${sideName(next.side)} · ` : '';
      return `Up next: ${set}${side}${phaseLabel(next, usesHangboard)}${duration}`;
    }
    case 'switch':
      return `Up next: Rest${duration}, then ${sideName(next.side)}`;
    case 'rest':
      return `Up next: Rest${duration}`;
    default:
      return `Up next: ${phaseLabel(next, usesHangboard)}${duration}`;
  }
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
  const manualTarget =
    session.dosage.scheme === 'circuit'
      ? { count: session.dosage.itemsPerRound ?? 0, unit: 'CLIMBS' }
      : { count: session.dosage.reps ?? 0, unit: 'REPS' };
  const ratio = progress(timer, now);
  const total = setCount(session.dosage);
  const { soundsEnabled } = session.settings;

  const context = [
    step && step.setIndex > 0 ? `Set ${step.setIndex}/${total}` : null,
    step?.repIndex != null && session.dosage.reps ? `Rep ${step.repIndex}/${session.dosage.reps}` : null,
    session.targetLoadKg != null ? formatLoad(session.targetLoadKg, session.loadOnBodyweight) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const countdownStyle = focus ? typography.timer : typography.timerCompact;
  const SideArrow = step?.side === 'left' ? ArrowLeft : ArrowRight;
  const label = paused ? 'PAUSED' : phaseLabel(step, session.usesHangboard);
  // On one side at a time, the hand is the headline and the phase sits above
  // the countdown; during the rest between sides, no hand is shown.
  const sided = step?.side != null && phase !== 'switch';

  return (
    <Animated.View
      style={[
        styles.root,
        focus && styles.focus,
        {
          paddingTop: insets.top,
          backgroundColor: palette.bg,
          transitionProperty: 'backgroundColor',
          transitionDuration: motion.slow,
        },
      ]}>
      {halo ? <PhaseGlow color={palette.fg} /> : null}
      {paused ? <View pointerEvents="none" style={styles.pausedOverlay} /> : null}

      <View style={styles.topBar}>
        <PanelButton icon={ChevronDown} label="Close" color={palette.fg} onPress={onClose} />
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
      </Pressable>

      {active ? (
        <View style={styles.controls}>
          <PanelButton icon={SkipBack} label="Previous step" color={palette.fg} onPress={() => dispatch('back')} />
          {manual && !paused ? (
            <PanelButton
              icon={Check}
              label={session.dosage.scheme === 'circuit' ? 'Round done' : 'Set done'}
              color={palette.fg}
              large
              onPress={() => dispatch('completeManual')}
            />
          ) : (
            <PanelButton
              icon={paused ? Play : Pause}
              label={paused ? 'Resume' : 'Pause'}
              color={palette.fg}
              large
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

      <View style={[styles.upNext, focus && { paddingBottom: insets.bottom + space[3] }]}>
        <AppText variant={focus ? 'title3' : 'bodySm'} style={{ color: palette.fg }}>
          {active ? upNext(timer, session.usesHangboard) : 'Check your sets, then save'}
        </AppText>
      </View>
    </Animated.View>
  );
}

// Maven Pro has no tabular figures, so each character sits in a fixed-width
// cell (widest digit and colon advances, in em) and the countdown does not
// shift sideways as digits change.
const DIGIT_EM = digitCell.digit;
const COLON_EM = digitCell.narrow;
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

/** Countdown digits at the token size, scaled down to fit the panel width. */
function CountdownDigits({ value, textStyle, color }: { value: string; textStyle: CountdownTextStyle; color: string }) {
  const [maxWidth, setMaxWidth] = useState<number | null>(null);
  const chars = [...value];
  const em = chars.reduce((sum, char) => sum + (char === ':' ? COLON_EM : DIGIT_EM), 0);
  const fontSize = maxWidth == null ? textStyle.fontSize : Math.min(textStyle.fontSize, Math.floor(maxWidth / em));
  return (
    <View
      accessible
      accessibilityLabel={value}
      onLayout={(event) => setMaxWidth(event.nativeEvent.layout.width)}
      style={[styles.digitsFrame, { opacity: maxWidth == null ? 0 : 1 }]}>
      <View style={styles.digitsRow}>
        {chars.map((char, index) => (
          <AppText
            key={index}
            maxFontSizeMultiplier={1}
            style={[
              textStyle,
              {
                fontSize,
                lineHeight: fontSize,
                width: fontSize * (char === ':' ? COLON_EM : DIGIT_EM),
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
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  color: string;
  large?: boolean;
  onPress: () => void;
}) {
  const { timer: timerColors } = useTheme();
  const dimension = large ? touch.timer : touch.min;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.panelButton,
        { width: dimension, height: dimension, opacity: pressed ? opacity.pressed : 1 },
        large && { backgroundColor: timerColors.on.track },
      ]}>
      <Icon size={large ? space[8] : size.icon.lg} strokeWidth={size.iconStroke} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
  focus: { flex: 1 },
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
  countdown: { alignItems: 'center', paddingVertical: space[2], gap: space[1] },
  countdownFocus: { flex: 1, justifyContent: 'center', gap: space[4] },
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
