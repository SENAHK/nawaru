import { useSyncExternalStore } from 'react';

import { finishWorkout, getSessionOfWorkout, type SessionItem } from '@/db/queries/schedule';

// Exercises the athlete skipped (exercise log ids). In memory only: they stay
// "not done" in the database, the session just stops proposing them first.
let skipped: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

function set(next: ReadonlySet<string>) {
  skipped = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useSkips = () => useSyncExternalStore(subscribe, () => skipped, () => skipped);

export const skipExercise = (exerciseLogId: string) => set(new Set([...skipped, exerciseLogId]));

type Item = Pick<SessionItem, 'state' | 'exerciseLogId'>;

const isWaiting = (item: Item, skips: ReadonlySet<string>) =>
  item.state === 'todo' && !(item.exerciseLogId && skips.has(item.exerciseLogId));

/** The exercise to do now: the first one left, the skipped ones last. */
export const nextItem = <T extends Item>(items: T[], skips: ReadonlySet<string>): T | undefined =>
  items.find((item) => isWaiting(item, skips)) ?? items.find((item) => item.state === 'todo');

/** Not the only exercise left of a session with nothing logged: nothing would remain of it. */
export const canSkip = <T extends Item>(items: T[], item: T, skips: ReadonlySet<string>): boolean =>
  isWaiting(item, skips) && items.some((other) => other !== item && (other.state !== 'todo' || isWaiting(other, skips)));

/**
 * Finishes a session with only skipped exercises left, as "Finish session"
 * does. Returns whether it did. Resuming it proposes them again.
 */
export function finishIfOnlySkipped(workoutId: string): boolean {
  const items = getSessionOfWorkout(workoutId)?.items ?? [];
  const left = items.filter((item) => item.state === 'todo');
  if (left.length === 0 || left.length === items.length || left.some((item) => isWaiting(item, skipped))) return false;
  finishWorkout(workoutId);
  const ids = new Set(left.map((item) => item.exerciseLogId));
  set(new Set([...skipped].filter((id) => !ids.has(id))));
  return true;
}
