import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { refreshDbQueries } from '@/db/use-db-version';

import { today } from './dates';

// The current calendar date as a store: an app left in the background
// overnight must show the new day when it comes back, without a restart.

let current = today();
const listeners = new Set<() => void>();
let midnight: ReturnType<typeof setTimeout> | null = null;

function check() {
  const next = today();
  if (next !== current) {
    current = next;
    // Queries that read today() without depending on it (missed sessions) re-run.
    refreshDbQueries();
    for (const listener of listeners) listener();
  }
  scheduleMidnight();
}

/** Re-checks just after the next local midnight while the app stays open. */
function scheduleMidnight() {
  if (midnight) clearTimeout(midnight);
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  midnight = setTimeout(check, next.getTime() - now.getTime());
}

AppState.addEventListener('change', (state) => {
  if (state === 'active') check();
});
scheduleMidnight();

function subscribe(listener: () => void) {
  listeners.add(listener);
  // A screen mounting late in the day may be the first to notice the change.
  check();
  return () => {
    listeners.delete(listener);
  };
}

/** Today's local date (YYYY-MM-DD), updated when the day changes. */
export function useToday(): string {
  return useSyncExternalStore(subscribe, () => current);
}
