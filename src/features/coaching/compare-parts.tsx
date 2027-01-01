import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import { CutBar, type CutPiece } from '@/features/film/cut-bar';
import { Chevron, Mono } from '@/features/film/parts';
import { radius, space, touch, useTheme } from '@/theme';

import { figureChange, formatAmount, formatDelta, type Change, type ProgramPhase, type Unit } from './compare';
import type { Comparison } from './comparison';

/** Colours of a comparison: what was there, what the draft adds. */
export function useCompareColors() {
  const { colors, film, categories } = useTheme();
  return {
    added: film?.lemon ?? colors.accent,
    onAdded: film?.ink ?? colors.onAccent,
    // Lemon alone is too light on white.
    addedEdge: colors.accent,
    off: film?.off ?? colors.track,
    muscles: film?.prints.strength ?? categories.strength.main,
    grips: film?.prints.fingers ?? categories.fingers.main,
  };
}

/** "+6.3" filled, "−3" outlined, "Same" plain: the sign and the shape say it, not only the colour. */
export function Delta({ delta, unit }: { delta: number; unit: Unit }) {
  const { colors } = useTheme();
  const { added, onAdded } = useCompareColors();
  return (
    <View
      style={[
        styles.delta,
        delta > 0 && { backgroundColor: added, borderColor: added },
        delta < 0 && { borderColor: colors.textSecondary },
      ]}>
      <AppText variant="bodyStrong" color={delta === 0 ? 'textSecondary' : 'textPrimary'} style={[styles.deltaText, delta > 0 && { color: onAdded }]}>
        {formatDelta(delta, unit)}
      </AppText>
    </View>
  );
}

/** "17.9 → 24.1" and the change. */
export function FromTo({ change, unit, suffix }: { change: Pick<Change, 'was' | 'now' | 'delta'>; unit: Unit; suffix?: string }) {
  return (
    <View style={styles.fromTo}>
      <Mono color="textSecondary" size={14}>
        {formatAmount(change.was, unit)} →{' '}
        <Mono strong size={14}>
          {formatAmount(change.now, unit)}
        </Mono>
        {suffix ? ` ${suffix}` : ''}
      </Mono>
      <Delta delta={change.delta} unit={unit} />
    </View>
  );
}

const MIN_BAR = 16;

/** What is kept, then what is added (filled) or removed (dashed). `max` fills the width. */
export function ChangeBar({ change, max, width, tint }: { change: Change; max: number; width: number; tint: string }) {
  const { colors } = useTheme();
  const { added, addedEdge } = useCompareColors();
  const { was, now, delta } = change;
  const top = Math.max(was, now);
  const pieces: CutPiece[] =
    delta === 0
      ? [{ amount: top, color: tint, look: 'done' }]
      : [
          { amount: Math.min(was, now), color: tint, look: 'done' as const },
          delta > 0
            ? { amount: delta, color: added, edge: addedEdge, look: 'done' as const }
            : { amount: -delta, color: colors.textSecondary, look: 'missed' as const },
        ].filter(({ amount }) => amount > 0);
  return <CutBar pieces={pieces} width={Math.max(MIN_BAR, (width * top) / max)} height={18} seed={change.key} />;
}

/** The change of each weekly figure, in one line. Opens the comparison. */
export function Impact({ comparison, onPress }: { comparison: Comparison; onPress: () => void }) {
  const { was, now, reference } = comparison;
  const figures: { label: string; delta: number | null; unit: Unit }[] = [
    { label: 'sets', delta: figureChange(was.sets, now.sets, 'sets'), unit: 'sets' },
    { label: 'min on fingers', delta: figureChange(was.hangSeconds, now.hangSeconds, 'seconds'), unit: 'seconds' },
    { label: 'effort (RPE)', delta: figureChange(was.rpe, now.rpe, 'rpe'), unit: 'rpe' },
  ];
  const text = ({ delta, unit }: (typeof figures)[number]) => (delta == null ? '–' : formatDelta(delta, unit));
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Each week, next to ${reference.name}: ${figures.map((figure) => `${figure.label} ${text(figure)}`).join(', ')}. Compare`}
      onPress={onPress}
      style={styles.impact}>
      <View style={styles.impactHead}>
        <AppText variant="bodySm" color="textSecondary" numberOfLines={1} style={styles.flex}>
          Each week, next to {reference.name}
        </AppText>
        <Chevron />
      </View>
      <View style={styles.impactFigures}>
        {figures.map((figure) => (
          <View key={figure.label} style={styles.flex}>
            <AppText variant="title3" style={styles.tabular}>
              {text(figure)}
            </AppText>
            <AppText variant="caption" color="textSecondary" numberOfLines={1}>
              {figure.label}
            </AppText>
          </View>
        ))}
      </View>
    </PressableScale>
  );
}

const phaseLabels: Record<ProgramPhase | 'draft', string> = {
  draft: 'Draft',
  now: 'Now',
  next: 'Next',
  paused: 'Paused',
  ended: 'Ended',
};
export const phaseLabel = (phase: ProgramPhase | 'draft') => phaseLabels[phase];

function PhaseTag({ phase }: { phase: ProgramPhase | 'draft' }) {
  const { colors } = useTheme();
  const { added, onAdded } = useCompareColors();
  const look =
    phase === 'draft'
      ? { fill: added, ink: onAdded }
      : phase === 'now'
        ? { fill: colors.textPrimary, ink: colors.textInverse }
        : { fill: colors.track, ink: colors.textPrimary };
  return (
    <View style={[styles.tag, { backgroundColor: look.fill }]}>
      <AppText variant="caption" style={{ color: look.ink }}>
        {phaseLabels[phase]}
      </AppText>
    </View>
  );
}

type ProgramRowProps = { name: string; phase: ProgramPhase | 'draft'; info: string; onPress: () => void };

/** A program or a draft in a card: name, where it stands, a line of facts. */
export function ProgramRow({ name, phase, info, onPress }: ProgramRowProps) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${phaseLabels[phase]}, ${info}`}
      onPress={onPress}
      style={styles.program}>
      <View style={styles.flex}>
        <View style={styles.programName}>
          <AppText variant="title3" numberOfLines={2} style={styles.shrink}>
            {name}
          </AppText>
          <PhaseTag phase={phase} />
        </View>
        <AppText variant="bodySm" color="textSecondary">
          {info}
        </AppText>
      </View>
      <Chevron />
    </PressableScale>
  );
}

/** Rows of a card, parted by a line. */
export function Rows({ children }: { children: ReactNode[] }) {
  const { colors } = useTheme();
  return children.map((child, index) => (
    <View key={index}>
      {index > 0 ? <View style={[styles.rule, { backgroundColor: colors.track }]} /> : null}
      {child}
    </View>
  ));
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  delta: {
    minWidth: 52,
    paddingHorizontal: space[2],
    paddingVertical: 1,
    alignItems: 'center',
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  deltaText: { fontSize: 14, lineHeight: 20, fontVariant: ['tabular-nums'] },
  fromTo: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  impact: { gap: space[1], minHeight: touch.min, paddingHorizontal: space[1] },
  impactHead: { flexDirection: 'row', alignItems: 'center' },
  impactFigures: { flexDirection: 'row', gap: space[2] },
  tag: { paddingHorizontal: space[2], paddingVertical: 1, borderRadius: radius.full },
  program: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: touch.workout, paddingVertical: space[3] },
  programName: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  rule: { height: StyleSheet.hairlineWidth * 2 },
});
