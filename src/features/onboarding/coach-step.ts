// Last step of the onboarding: enter a coach's code, or open the coach space.
// The athlete profile already exists by then, so the navigator needs to know
// the step is still open. In memory only: closing the app skips it, and
// Profile > My coach does the same later.

import { useSyncExternalStore } from 'react';

let open = false;
const listeners = new Set<() => void>();

function write(next: boolean) {
  if (next === open) return;
  open = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const isOpen = () => open;

export const useCoachStep = () => useSyncExternalStore(subscribe, isOpen, isOpen);

/** Call before creating the profile: the navigator goes straight to the step. */
export const openCoachStep = () => write(true);
export const closeCoachStep = () => write(false);
