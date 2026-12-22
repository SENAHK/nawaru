import { router } from 'expo-router';
import { Alert } from 'react-native';

import { ensureWorkout, findExerciseLog, type SessionItem, type SessionSummary } from '@/db/queries/schedule';
import type { SessionStatus } from '@/features/schedule/schedule';
import { getSession, useSession } from '@/features/timer/store';
import { today } from '@/lib/dates';

/** Before logging a session planned later: asks first, unless it is already begun. */
export function confirmEarly(session: SessionSummary, action: string, run: () => void) {
  if (session.scheduledDate <= today() || session.workoutId) return run();
  Alert.alert('Log this session early?', undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: action, onPress: run },
  ]);
}

/** Opening another exercise drops an unsaved timer: asks first. */
function confirmTimer(item: SessionItem, run: () => void) {
  const timed = getSession();
  if (!timed?.timer || timed.exerciseLogId === item.exerciseLogId) return run();
  Alert.alert(`${timed.exerciseName} is not saved`, 'Its timer and sets will be lost if you start another exercise.', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: `Open ${timed.exerciseName}`,
      onPress: () =>
        router.push({ pathname: '/log/[exerciseLogId]', params: { exerciseLogId: timed.exerciseLogId } }),
    },
    { text: 'Discard it', style: 'destructive', onPress: run },
  ]);
}

/** Opens an exercise of a session, with its timer started or not. */
export function openExercise(session: SessionSummary, item: SessionItem, withTimer: boolean) {
  const open = () => {
    // The workout is created on first use, with one log per prescription.
    const workoutId = session.scheduledSessionId ? ensureWorkout(session.scheduledSessionId) : session.workoutId;
    if (!workoutId) return;
    // Before the workout exists, items are prescriptions: find the log just created for this one.
    const exerciseLogId = item.exerciseLogId ?? findExerciseLog(workoutId, item.key);
    if (!exerciseLogId) return;
    router.push({
      pathname: '/log/[exerciseLogId]',
      params: { exerciseLogId, ...(withTimer ? { autostart: '1' } : {}) },
    });
  };
  confirmEarly(session, withTimer ? 'Start' : 'Log', () => confirmTimer(item, open));
}

export type SessionAction = {
  /** Status to show: a timer running on an exercise already begins the session. */
  status: SessionStatus;
  /** Null once every exercise is logged. */
  next: { title: 'Start session' | 'Continue session'; run: () => void } | null;
};

/**
 * What the main button of a session does (docs/screens.md S3): it starts the
 * first exercise not logged yet, or goes back to the one being timed.
 */
export function useSessionAction(session: SessionSummary | null): SessionAction {
  const timed = useSession();
  if (!session) return { status: 'planned', next: null };
  const current = timed?.timer
    ? session.items.find((item) => item.exerciseLogId === timed.exerciseLogId)
    : undefined;
  const item = current ?? session.items.find(({ state }) => state === 'todo');
  const underWay = current != null || session.status === 'in_progress';
  return {
    status: underWay ? 'in_progress' : session.status,
    next: item
      ? {
          title: underWay ? 'Continue session' : 'Start session',
          run: () => openExercise(session, item, current == null),
        }
      : null,
  };
}
