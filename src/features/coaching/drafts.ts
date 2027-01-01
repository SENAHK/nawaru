// Program drafts, of a coach or of an athlete for themselves, on this phone and on the server (draft-box.ts).

import 'expo-sqlite/localStorage/install';

import { useSyncExternalStore } from 'react';

import { getAccountId } from '@/sync/controller';
import { supabase } from '@/sync/supabase';

import { createDraftBox, type DraftRecord, type DraftStatus } from './draft-box';
import { getEditing, subscribeEditing } from './draft-store';

const KEY = 'nawaru.coach-drafts';
const CACHE_KEY = 'nawaru.coach-drafts.seen';
const TABLE = 'coach_program_draft';
const SAVE_DELAY_MS = 600;

// Absent when Expo evaluates the routes in Node at build time.
const storage = (globalThis as { localStorage?: Storage }).localStorage;

function client() {
  if (!supabase) throw new Error('Drafts need an account: this app runs without a server.');
  return supabase;
}

/** Who owns the drafts. Without a server, they only live on this phone. */
const draftOwner = () => getAccountId() ?? (supabase ? null : 'local');

/** Whether a draft is the athlete's own program: it is meant for their own account. */
export const isOwnDraft = (record: DraftRecord) => record.athlete_account_id === draftOwner();

/** Written as the client of a draft the athlete makes for themselves. */
export function ownDraftTarget(): string {
  const owner = draftOwner();
  if (!owner) throw new Error('Sign in to keep drafts.');
  return owner;
}

export const draftBox = createDraftBox({
  storage: {
    get: () => storage?.getItem(KEY) ?? null,
    set: (value) => storage?.setItem(KEY, value),
  },
  cache: {
    get: () => storage?.getItem(CACHE_KEY) ?? null,
    set: (value) => storage?.setItem(CACHE_KEY, value),
  },
  transport: {
    async list() {
      if (!supabase) return [];
      const { data, error } = await client()
        .from(TABLE)
        .select('id, athlete_account_id, content, updated_at, deleted_at')
        .is('deleted_at', null);
      if (error) throw new Error(error.message);
      return data as DraftRecord[];
    },
    async write(record) {
      const { error } = await client().from(TABLE).upsert(record);
      if (error) throw new Error(error.message);
    },
  },
  owner: draftOwner,
  now: Date.now,
});

export function useDraftStatus(id: string): DraftStatus {
  const read = () => draftBox.status(id);
  return useSyncExternalStore(draftBox.subscribe, read, read);
}

export function useDraftEdits(): number {
  return useSyncExternalStore(draftBox.subscribe, draftBox.edits, draftBox.edits);
}

/**
 * Saves the draft being edited shortly after each change, whichever screen
 * makes it. The returned function saves what is left and stops.
 */
export function startAutosave(): () => void {
  let saved = getEditing();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const save = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    const editing = getEditing();
    if (editing?.kind !== 'draft' || editing === saved) return;
    saved = editing;
    draftBox.save(editing.draft, editing.athleteId);
  };
  const unsubscribe = subscribeEditing(() => {
    timer ??= setTimeout(save, SAVE_DELAY_MS);
  });
  return () => {
    unsubscribe();
    save();
  };
}
