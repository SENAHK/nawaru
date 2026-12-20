// Athlete or coach space (docs/screens.md §1.1). Each space has its own tab
// bar; the choice is kept on this phone, not synced.

import 'expo-sqlite/localStorage/install';

import { useSyncExternalStore } from 'react';

export type AppSpace = 'athlete' | 'coach';

export type SpaceState = {
  space: AppSpace;
  /** The account coaches someone, or opened the coach space once: the switch shows. */
  coachEnabled: boolean;
};

const KEY = 'nawaru.space';
const DEFAULT: SpaceState = { space: 'athlete', coachEnabled: false };

// Absent when Expo evaluates the routes in Node at build time.
const storage = (globalThis as { localStorage?: Storage }).localStorage;

function read(): SpaceState {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(KEY) ?? 'null');
    if (parsed && typeof parsed === 'object') {
      const value = parsed as Partial<SpaceState>;
      return {
        space: value.space === 'coach' ? 'coach' : 'athlete',
        coachEnabled: value.coachEnabled === true,
      };
    }
  } catch {
    // A broken value falls back to the athlete space.
  }
  return DEFAULT;
}

let state = read();
const listeners = new Set<() => void>();

function write(next: SpaceState) {
  if (next.space === state.space && next.coachEnabled === state.coachEnabled) return;
  state = next;
  storage?.setItem(KEY, JSON.stringify(next));
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSpace(): SpaceState {
  return state;
}

export function useSpace(): SpaceState {
  return useSyncExternalStore(subscribe, getSpace, getSpace);
}

/** Opens a space. Opening the coach space keeps the switch from then on. */
export function setSpace(space: AppSpace) {
  write({ space, coachEnabled: state.coachEnabled || space === 'coach' });
}

/** Called with the server's answer: an account with clients gets the switch. */
export function setHasClients(hasClients: boolean) {
  if (hasClients) write({ ...state, coachEnabled: true });
}

/** Back to the athlete space without the switch (sign out, another account). */
export function resetSpace() {
  write(DEFAULT);
}
