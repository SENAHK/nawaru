import { router, useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { Alert } from 'react-native';

import { showToast } from '@/components/toast';
import { removeExercise, skipExercise } from '@/db/queries/log';
import { deleteWorkout, ensureWorkout, findExerciseLog, finishWorkout, isSessionComplete, reopenWorkout, type SessionItem, type SessionSummary } from '@/db/queries/schedule';
import { isLogged, type SessionStatus } from '@/features/schedule/schedule';
import { closeSession, getSession, useSession } from '@/features/timer/store';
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

/** Opens the screen of a session. */
export function openSession(session: SessionSummary) {
  // An exercise left waiting by a session closed too early must not open in this one.
  queued = null;
  if (session.scheduledSessionId) {
    router.push({
      pathname: '/session/[scheduledSessionId]',
      params: { scheduledSessionId: session.scheduledSessionId },
    });
  } else if (session.workoutId) {
    router.push({ pathname: '/workout/[workoutId]', params: { workoutId: session.workoutId } });
  }
}

type ExerciseTarget = { exerciseLogId: string; withTimer: boolean };

const showExercise = ({ exerciseLogId, withTimer }: ExerciseTarget) =>
  router.push({
    pathname: '/log/[exerciseLogId]',
    params: { exerciseLogId, ...(withTimer ? { autostart: '1' } : {}) },
  });

/** The exercise that the session being opened from Home has to show. */
let queued: ExerciseTarget | null = null;

// Outside the hook: the React Compiler reorders reads of a module variable there.
function showQueued() {
  const target = queued;
  queued = null;
  if (target) showExercise(target);
}

// Longer than the push of a screen, for platforms that do not say when it ends.
const OPENED_MS = 700;

/**
 * Shows the exercise started from Home once the session has finished opening.
 * Both at once would leave the session without its header: iOS only sets the
 * one of a visible screen, and the exercise already covers it.
 */
export function useQueuedExercise() {
  const navigation = useNavigation();
  useEffect(() => {
    if (!queued) return;
    // Sent by the native stack; the generic navigation type does not know it.
    const unsubscribe = navigation.addListener('transitionEnd' as never, showQueued);
    const timer = setTimeout(showQueued, OPENED_MS);
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, [navigation]);
}

/** The log of an exercise; the workout is created on first use, with one log per prescription. */
function ensureLog(session: SessionSummary, item: SessionItem) {
  const workoutId = session.scheduledSessionId ? ensureWorkout(session.scheduledSessionId) : session.workoutId;
  if (!workoutId) return null;
  // Before the workout exists, items are prescriptions: find the log just created for this one.
  const exerciseLogId = item.exerciseLogId ?? findExerciseLog(workoutId, item.key);
  return exerciseLogId ? { workoutId, exerciseLogId } : null;
}

/**
 * Opens an exercise of a session, with its timer started or not. From Home,
 * the session opens under it: closing the exercise leads there.
 */
export function openExercise(session: SessionSummary, item: SessionItem, withTimer: boolean, fromHome = false) {
  const open = () => {
    const exerciseLogId = ensureLog(session, item)?.exerciseLogId;
    if (!exerciseLogId) return;
    const target = { exerciseLogId, withTimer };
    if (!fromHome) return showExercise(target);
    openSession(session);
    queued = target;
  };
  confirmEarly(session, withTimer ? 'Start' : 'Log', () => confirmTimer(item, open));
}

/** "Delete log": asks, then removes what was logged in the session. */
export function confirmDelete(session: SessionSummary) {
  const { workoutId: id } = session;
  if (!id) return;
  Alert.alert(
    'Delete log?',
    'The exercises and sets logged in this session will be deleted. This cannot be undone.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete log',
        style: 'destructive',
        onPress: () => {
          // A timer left running on one of these exercises goes too.
          const running = getSession();
          if (running && session.items.some((item) => item.exerciseLogId === running.exerciseLogId)) {
            closeSession();
          }
          deleteWorkout(id);
          // A free session no longer exists; a planned one goes back to planned or missed.
          if (!session.scheduledSessionId) router.back();
        },
      },
    ],
  );
}

/** Takes an exercise added by the athlete out of the session, logged or not: asks first. */
export function confirmRemove(item: SessionItem) {
  const { exerciseLogId } = item;
  if (!item.added || !exerciseLogId) return;
  Alert.alert(
    `Remove ${item.name}?`,
    item.state === 'todo' ? 'It leaves the session.' : 'Its sets, effort and notes are deleted too.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          if (getSession()?.exerciseLogId === exerciseLogId) closeSession();
          // Without exercises left, the free session is gone.
          if (removeExercise(exerciseLogId)) router.back();
          showToast('Exercise removed');
        },
      },
    ],
  );
}

/**
 * Whether an exercise can be skipped: not the only one left of a session with
 * nothing logged, which would leave nothing to do in it.
 */
export const canSkip = ({ items }: SessionSummary, item: SessionItem) =>
  item.state === 'todo' && items.some((other) => other !== item && (other.state === 'todo' || isLogged(other)));

/** Skips an exercise. `onComplete` runs when it was the last one to do. Asks first if its timer would be lost. */
export function confirmSkip(session: SessionSummary, item: SessionItem, onComplete: (workoutId: string) => void) {
  const skip = () => {
    const log = ensureLog(session, item);
    if (!log) return;
    if (getSession()?.exerciseLogId === log.exerciseLogId) closeSession();
    skipExercise(log.exerciseLogId);
    if (isSessionComplete(log.exerciseLogId)) return onComplete(log.workoutId);
    showToast(`${item.name} skipped`);
  };
  const running = getSession();
  if (!running?.timer || running.exerciseLogId !== item.exerciseLogId) return confirmEarly(session, 'Skip', skip);
  Alert.alert(`Skip ${item.name}?`, 'Its timer and sets will be lost.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Skip', style: 'destructive', onPress: skip },
  ]);
}

/** Finishes a session with exercises left. An exercise still being timed would be lost: asks first. */
export function finishSession(session: SessionSummary, then: (workoutId: string) => void) {
  const { workoutId: id } = session;
  if (!id) return;
  const finish = () => {
    finishWorkout(id);
    then(id);
  };
  const running = getSession();
  const own = running?.timer && session.items.some((item) => item.exerciseLogId === running.exerciseLogId);
  if (!running || !own) return finish();
  Alert.alert(`${running.exerciseName} is not saved`, 'Its timer and sets will be lost if you finish now.', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Finish anyway',
      style: 'destructive',
      onPress: () => {
        closeSession();
        finish();
      },
    },
  ]);
}

export type SessionAction = {
  /** Status to show: a timer running on an exercise already begins the session. */
  status: SessionStatus;
  /** Null once every exercise is logged. A session finished early can be resumed. */
  next: { title: 'Start session' | 'Continue session' | 'Resume session'; run: () => void } | null;
};

/**
 * What the main button of a session does (docs/screens.md S3): it starts the
 * first exercise not logged yet, or goes back to the one being timed.
 */
export function useSessionAction(session: SessionSummary | null, { fromHome = false } = {}): SessionAction {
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
          title: underWay ? 'Continue session' : session.status === 'done' ? 'Resume session' : 'Start session',
          run: () => {
            if (session.ended && session.workoutId) reopenWorkout(session.workoutId);
            openExercise(session, item, current == null, fromHome);
          },
        }
      : null,
  };
}
