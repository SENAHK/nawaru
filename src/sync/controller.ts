// Runs the sync in the app (docs/sync.md §3): tracks the Supabase session,
// syncs at launch, when the app comes back to the foreground and a few
// seconds after local changes, and exposes the status to the screens.

import type { Session } from '@supabase/supabase-js';
import { addDatabaseChangeListener } from 'expo-sqlite';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { db } from '@/db/client';
import { refreshDbQueries } from '@/db/use-db-version';

import { adoptAccount, readSyncState, syncOnce, wipeAccountData, type AdoptOutcome } from './engine';
import { supabase, supabaseTransport } from './supabase';

export type AuthStatus = 'local-only' | 'loading' | 'signed-out' | 'signed-in';

type Snapshot = {
  auth: AuthStatus;
  email: string | null;
  userId: string | null;
  /** Name given by Apple at the first sign-in, to prefill onboarding. */
  suggestedName: string | null;
  syncing: boolean;
  /** Fetching or sending this account's data right after sign-in. */
  adopting: boolean;
  adoptError: string | null;
};

const CHANGE_DELAY_MS = 3000;

let snapshot: Snapshot = {
  auth: supabase ? 'loading' : 'local-only',
  email: null,
  userId: null,
  suggestedName: null,
  syncing: false,
  adopting: false,
  adoptError: null,
};
const listeners = new Set<() => void>();

function update(values: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...values };
  for (const listener of listeners) listener();
}

export function useSyncStatus(): Snapshot {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => snapshot,
  );
}

/** The signed-in account, outside of React. */
export const getAccountId = () => snapshot.userId;

function applySession(session: Session | null) {
  const fullName: unknown = session?.user.user_metadata.full_name;
  update({
    auth: session ? 'signed-in' : 'signed-out',
    email: session?.user.email ?? null,
    userId: session?.user.id ?? null,
    suggestedName: typeof fullName === 'string' ? fullName : null,
  });
  if (session) ensureAccountData().then(() => requestSync());
}

let running: Promise<void> | null = null;

/**
 * Syncs once if signed in and this device holds the signed-in account's
 * data. Never throws: errors are kept in sync_state.last_error. Concurrent
 * calls share the run in progress.
 */
export function requestSync(): Promise<void> {
  if (!supabase || snapshot.auth !== 'signed-in' || !snapshot.userId) return Promise.resolve();
  if (readSyncState(db).userId !== snapshot.userId) return Promise.resolve();
  running ??= (async () => {
    update({ syncing: true });
    try {
      await syncOnce(db, supabaseTransport(supabase));
    } catch {
      // Offline or server error: kept in sync_state, retried on the next trigger.
    } finally {
      update({ syncing: false });
      running = null;
    }
  })();
  return running;
}

let adopting: Promise<AdoptOutcome | null> | null = null;

/**
 * Makes sure this device holds the signed-in account's data: keeps,
 * downloads or uploads it (engine.adoptAccount). Called on sign-in and by
 * the retry button; errors are shown on the sign-in screen.
 */
export function ensureAccountData(): Promise<AdoptOutcome | null> {
  const client = supabase;
  const userId = snapshot.userId;
  if (!client || !userId || readSyncState(db).userId === userId) return Promise.resolve(null);
  adopting ??= (async () => {
    update({ adopting: true, adoptError: null });
    try {
      const outcome = await adoptAccount(db, supabaseTransport(client), userId);
      refreshDbQueries();
      return outcome;
    } catch (error) {
      update({ adoptError: error instanceof Error ? error.message : String(error) });
      return null;
    } finally {
      update({ adopting: false });
      adopting = null;
    }
  })();
  return adopting;
}

/** Sends what is left, then removes this account's data from the device. */
export async function signOut(): Promise<void> {
  if (!supabase) return;
  await requestSync();
  if (readSyncState(db).pending > 0) {
    throw new Error('Some changes are not on the server yet. Connect to the internet and try again.');
  }
  await supabase.auth.signOut();
  wipeAccountData(db);
}

let started = false;

/** Starts session tracking and automatic syncs. Call once, after the database is ready. */
export function startSync(): void {
  if (started || !supabase) return;
  started = true;
  const client = supabase;

  client.auth.getSession().then(({ data }) => applySession(data.session));
  client.auth.onAuthStateChange((_event, session) => applySession(session));

  // Supabase only refreshes tokens while the app is in the foreground.
  if (AppState.currentState === 'active') client.auth.startAutoRefresh();
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      client.auth.startAutoRefresh();
      requestSync();
    } else {
      client.auth.stopAutoRefresh();
    }
  });

  // A few seconds after local changes, send them.
  let timer: ReturnType<typeof setTimeout> | null = null;
  addDatabaseChangeListener((event) => {
    if (event.tableName !== 'sync_outbox' || timer) return;
    timer = setTimeout(() => {
      timer = null;
      if (readSyncState(db).pending > 0) requestSync();
    }, CHANGE_DELAY_MS);
  });
}
