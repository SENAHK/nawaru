// Starts, updates and ends the timer's Live Activity (docs/timer.md §8).
// iOS only, and only in a build that ships `expo-widgets`: elsewhere every
// call does nothing.

import { Platform } from 'react-native';
import type { LiveActivity, LiveActivityFactory } from 'expo-widgets';

import { sageTimerPhases, type TimerPhaseColors, type TimerPhaseKey } from '@/theme/tokens';

import { manualTarget, phaseLabel, sideName, timerContext, upNext } from './labels';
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
    category: session.category,
    context: timerContext(session, step),
    upNext: upNext(timer, session.usesHangboard, session.dosage),
    background: palette.bg,
    foreground: palette.fg,
    startedAt: timer.stepStartedAt,
    endsAt: timer.stepEndsAt,
    target: manualTarget(step, session.dosage),
    pausedAt: timer.pausedAt,
  };
}

// iOS lets a few updates through while the app is in the background, then
// drops the next ones without an error: on the device, a Finger lifts left
// the activity on the right hand at 0:00 instead of the rest that followed.
// So an update is only sent when what the activity shows changes, and sent
// again a few times after each change while the app is in the background.
const RESEND_AFTER_MS = [4000, 12000, 30000, 60000];
let shown: { props: TimerActivityProps; url: string; json: string } | null = null;
let changedAt = 0;
let resent = 0;

// Calls to ActivityKit are queued: a quick run of transitions (skip, skip)
// must not start two activities.
let queue: Promise<void> = Promise.resolve();
// Activities left by a previous process are ended once, then a fresh one starts.
let cleaned = false;

async function show(props: TimerActivityProps, url: string): Promise<void> {
  if (!factory) return;
  if (!cleaned) {
    cleaned = true;
    for (const activity of factory.getInstances()) await activity.end('immediate').catch(() => {});
  }
  if (instance) {
    try {
      await instance.update(props);
      return;
    } catch {
      // Dismissed by the athlete, or ended by the system: start a new one.
      instance = null;
    }
  }
  instance = factory.start(props, url);
}

function send(props: TimerActivityProps, url: string): void {
  queue = queue
    .then(() => show(props, url))
    // Live Activities turned off in Settings, or not supported: the timer works without.
    .catch(() => {});
}

/**
 * Mirrors the timer after a transition: started with the timer, updated on
 * each step, pause and resume, ended when it stops. The countdown runs on its
 * own in between, so there is no update per second. Nothing is sent when the
 * activity would not change, unless `force` (back in the app).
 */
export function syncTimerActivity(session: Session | null, force = false): void {
  if (!factory) return;
  const status = session?.timer?.status;
  if (!session || (status !== 'running' && status !== 'paused')) return endTimerActivity();
  const props = propsOf(session);
  if (!props) return;
  const json = JSON.stringify(props);
  if (!force && json === shown?.json) return;
  if (json !== shown?.json) {
    changedAt = Date.now();
    resent = 0;
  }
  const url = `nawaru://log/${session.exerciseLogId}`;
  shown = { props, url, json };
  send(props, url);
}

/**
 * Called on each tick while the app is in the background: sends the last
 * update again a few times after it changed, in case iOS dropped it.
 */
export function resendTimerActivity(now: number): void {
  if (!factory || !shown || resent >= RESEND_AFTER_MS.length) return;
  if (now - changedAt < RESEND_AFTER_MS[resent]) return;
  resent += 1;
  send(shown.props, shown.url);
}

export function endTimerActivity(): void {
  if (!factory) return;
  const ending = instance;
  instance = null;
  shown = null;
  queue = queue
    .then(async () => {
      if (ending) await ending.end('immediate');
      for (const activity of factory.getInstances()) await activity.end('immediate').catch(() => {});
    })
    .catch(() => {});
}
