// Live Activity of the timer: Lock Screen banner and Dynamic Island
// (docs/timer.md §8). The layout runs in the widget extension, not in the
// app: it only sees its props, and everything it uses is declared inside it.

import { HStack, Image, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  activityBackgroundTint,
  font,
  foregroundStyle,
  frame,
  labelsHidden,
  lineLimit,
  monospacedDigit,
  multilineTextAlignment,
  opacity,
  padding,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, type LiveActivityEnvironment } from 'expo-widgets';

import type { Category } from '@/db/enums';

export type TimerActivityProps = {
  /** HANG, REST, GET READY... or PAUSED. */
  label: string;
  /** LEFT or RIGHT on one side at a time, else empty. */
  side: string;
  /** Phase key, for the Dynamic Island symbol and tint. */
  phase: 'prep' | 'on' | 'off' | 'rest' | 'switch' | 'done';
  exercise: string;
  /** For the Dynamic Island symbol of an effort. */
  category: Category;
  /** "Set 2/4 · Rep 3/6". */
  context: string;
  upNext: string;
  /** Lock Screen colours of the phase, from the app's theme. */
  background: string;
  foreground: string;
  /** Epoch ms. */
  startedAt: number;
  /** Epoch ms; null on a manual step, which shows its `target` instead. */
  endsAt: number | null;
  /** "4 reps" on a manual step, null on a timed one. */
  target: { count: number; unit: string } | null;
  /** Epoch ms while paused: the clock stands still at that instant. */
  pausedAt: number | null;
};

const TimerActivity = (props: TimerActivityProps, environment: LiveActivityEnvironment) => {
  'widget';
  const target = props.target;
  const interval = {
    lower: new Date(props.startedAt),
    upper: new Date(props.endsAt ?? props.startedAt),
  };
  const paused = props.pausedAt != null;
  const total = interval.upper.getTime() - interval.lower.getTime();
  const pausedProgress =
    paused && total > 0 ? Math.min(1, ((props.pausedAt ?? 0) - props.startedAt) / total) : null;
  // A Live Activity ignores the `pauseTime` of a timer text and keeps counting:
  // while paused, the clock is a plain text of the time at the pause.
  const pausedS = Math.max(0, Math.ceil(((props.endsAt ?? 0) - (props.pausedAt ?? 0)) / 1000));
  const two = (n: number) => (n < 10 ? '0' + n : String(n));
  const pausedClock =
    pausedS >= 3600
      ? Math.floor(pausedS / 3600) + ':' + two(Math.floor((pausedS % 3600) / 60)) + ':' + two(pausedS % 60)
      : Math.floor(pausedS / 60) + ':' + two(pausedS % 60);

  // The island is black: soft tints read better there than the deep Lock Screen colours.
  const islandTints = {
    prep: '#E4E1DA',
    on: '#A7D9B4',
    off: '#94D6CE',
    rest: '#A9C4EC',
    switch: '#A9C4EC',
    done: '#A7D9B4',
  };
  const effortSymbols = {
    fingers: 'hand.raised.fill',
    climbing: 'mountain.2.fill',
    strength: 'dumbbell.fill',
    conditioning: 'dumbbell.fill',
    mobility: 'figure.flexibility',
    warmup: 'flame.fill',
  } as const;
  const symbols = {
    prep: 'timer' as const,
    // A timer started by an older version of the app has no category.
    on: effortSymbols[props.category] ?? ('timer' as const),
    off: 'hourglass' as const,
    rest: 'hourglass' as const,
    switch: 'arrow.left.arrow.right' as const,
    done: 'checkmark' as const,
  };
  const islandTint = paused ? '#C9C6C0' : islandTints[props.phase];
  const symbol = paused ? ('pause.fill' as const) : symbols[props.phase];
  const headline = props.side ? props.side + ' · ' + props.label : props.label;
  const dim = environment.isLuminanceReduced ? 0.6 : 0.8;

  // `short` for the small island views, where the unit does not fit: "×4", or "2/3" climbs.
  const clock = (size: number, color: string, short = false) => {
    const modifiers = [
      font({ size, weight: 'bold', design: 'rounded' }),
      monospacedDigit(),
      foregroundStyle(color),
      multilineTextAlignment('trailing'),
    ];
    // A manual step has no clock: it waits for its check, showing what to do.
    if (target) {
      const climb = target.unit.indexOf('of ') === 0;
      return short ? (
        <Text modifiers={modifiers}>
          {climb ? target.count + '/' + target.unit.slice(3) : '×' + target.count}
        </Text>
      ) : (
        <HStack spacing={6} alignment="lastTextBaseline">
          <Text modifiers={modifiers}>{String(target.count)}</Text>
          <Text modifiers={[font({ size: Math.round(size * 0.45), weight: 'bold' }), foregroundStyle(color), lineLimit(1)]}>
            {target.unit}
          </Text>
        </HStack>
      );
    }
    return paused ? (
      <Text modifiers={modifiers}>{pausedClock}</Text>
    ) : (
      <Text timerInterval={interval} countsDown modifiers={modifiers} />
    );
  };

  const bar = (color: string) =>
    target ? null : pausedProgress != null ? (
      <ProgressView value={pausedProgress} modifiers={[tint(color)]} />
    ) : (
      // Without a hidden label, iOS adds a small elapsed time under the bar.
      <ProgressView
        timerInterval={interval}
        countsDown={false}
        modifiers={[tint(color), labelsHidden()]}
      />
    );

  return {
    banner: (
      <VStack
        alignment="leading"
        spacing={8}
        modifiers={[padding({ all: 16 }), activityBackgroundTint(props.background)]}>
        <HStack spacing={8}>
          <Text modifiers={[font({ size: 17, weight: 'bold' }), foregroundStyle(props.foreground), lineLimit(1)]}>
            {headline}
          </Text>
          <Spacer />
          <Text modifiers={[font({ size: 14 }), foregroundStyle(props.foreground), opacity(dim), lineLimit(1)]}>
            {props.context}
          </Text>
        </HStack>
        <HStack>
          <Text modifiers={[font({ size: 15, weight: 'medium' }), foregroundStyle(props.foreground), lineLimit(1)]}>
            {props.exercise}
          </Text>
          <Spacer />
          {clock(44, props.foreground)}
        </HStack>
        {bar(props.foreground)}
        <Text modifiers={[font({ size: 13 }), foregroundStyle(props.foreground), opacity(dim), lineLimit(1)]}>
          {props.upNext}
        </Text>
      </VStack>
    ),
    compactLeading: <Image systemName={symbol} color={islandTint} />,
    // A timer text takes all the width it can: hold it to the digits.
    compactTrailing: <VStack modifiers={[frame({ maxWidth: 52 })]}>{clock(15, islandTint, true)}</VStack>,
    // Shown when another app shares the island (music...): the time left or the reps, not an icon.
    minimal: <VStack modifiers={[frame({ maxWidth: 40 })]}>{clock(12, islandTint, true)}</VStack>,
    expandedLeading: (
      <VStack alignment="leading" spacing={2} modifiers={[padding({ leading: 8, top: 4 })]}>
        <Text modifiers={[font({ size: 17, weight: 'bold' }), foregroundStyle(islandTint), lineLimit(1)]}>
          {headline}
        </Text>
        <Text modifiers={[font({ size: 13 }), opacity(0.8), lineLimit(1)]}>{props.context}</Text>
      </VStack>
    ),
    expandedTrailing: (
      <VStack modifiers={[padding({ trailing: 8, top: 4 }), frame({ maxWidth: 120 })]}>
        {clock(34, islandTint)}
      </VStack>
    ),
    expandedBottom: (
      <VStack alignment="leading" spacing={6} modifiers={[padding({ horizontal: 8, bottom: 4 })]}>
        {bar(islandTint)}
        <Text modifiers={[font({ size: 13 }), opacity(0.8), lineLimit(1)]}>{props.upNext}</Text>
      </VStack>
    ),
  };
};

export default createLiveActivity('TimerActivity', TimerActivity);
