// Starts, updates and ends the timer's Live Activity (docs/timer.md §8).
// iOS only, and only in a build that ships `expo-widgets`: elsewhere every
// call does nothing.

import { Platform } from 'react-native';
import type { LiveActivity, LiveActivityFactory } from 'expo-widgets';

import { sageTimerPhases, type TimerPhaseColors, type TimerPhaseKey } from '@/theme/tokens';

import { phaseLabel, sideName, timerContext, upNext } from './labels';
import { currentStep } from './machine';
import type { Session } from './store';
import type { TimerActivityProps } from './timer-activity';

function loadFactory(): LiveActivityFactory<TimerActivityProps> | null {
  if (Platform.OS !== 'ios') return null;
  try {
    // A binary built before the module was added has no native side.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('./timer-activity') as { default: LiveActivityFactory<TimerActivityProps> })
      .default;
  } catch {
    return null;
  }
}

const factory = loadFactory();
let instance: LiveActivity<TimerActivityProps> | null = null;
let phaseColors: Record<TimerPhaseKey, TimerPhaseColors> = sageTimerPhases;

/** Timer colours of the current theme, set by the root layout. */
export function setActivityColors(colors: Record<TimerPhaseKey, TimerPhaseColors>): void {
  phaseColors = colors;
}

function propsOf(session: Session): TimerActivityProps | null {
  const timer = session.timer;
  if (!timer) return null;
  const step = currentStep(timer);
  const phase: TimerPhaseKey = step?.phase ?? 'done';
  const palette = phaseColors[phase === 'switch' ? 'rest' : phase];
  const paused = timer.status === 'paused';
  return {
    label: paused ? 'PAUSED' : phaseLabel(step, session.usesHangboard),
    side: step?.side != null && phase !== 'switch' ? sideName(step.side) : '',
    phase,
    exercise: session.exerciseName,
    context: timerContext(session, step),
    upNext: upNext(timer, session.usesHangboard),
    background: palette.bg,
    foreground: palette.fg,
    startedAt: timer.stepStartedAt,
    endsAt: timer.stepEndsAt,
    pausedAt: timer.pausedAt,
  };
}

/**
 * Mirrors the timer after a transition: started with the timer, updated on
 * each step, pause and resume, ended when it stops. The countdown runs on its
 * own in between, so there is no update per second.
 */
export function syncTimerActivity(session: Session | null): void {
  if (!factory) return;
  const status = session?.timer?.status;
  if (!session || (status !== 'running' && status !== 'paused')) return endTimerActivity();
  const props = propsOf(session);
  if (!props) return;
  try {
    // After a relaunch, pick up the activity the previous process left.
    instance ??= factory.getInstances()[0] ?? null;
    if (instance) instance.update(props).catch(() => {});
    else instance = factory.start(props, `nawaru://log/${session.exerciseLogId}`);
  } catch {
    // Live Activities turned off in Settings, or not supported: the timer works without.
  }
}

export function endTimerActivity(): void {
  if (!factory) return;
  try {
    for (const activity of factory.getInstances()) activity.end('immediate').catch(() => {});
  } catch {
    // Nothing to end.
  }
  instance = null;
}
