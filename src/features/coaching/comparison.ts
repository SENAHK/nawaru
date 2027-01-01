// What the draft being edited is compared with, shared by the draft and
// session screens.

import { useMemo, useSyncExternalStore } from 'react';

import { getCatalogExercises } from '@/db/queries/coaching';
import { today } from '@/lib/dates';

import { loadTraining } from './client-data';
import { basisFor, plannedWeeks, references, weeklyAverage, weeksFor, type Basis, type Reference, type WeeklyAverage } from './compare';
import { useEditing } from './draft-store';
import { draftBox } from './drafts';
import { readOwnTraining } from './own-training';

type Loaded = {
  athleteId: string;
  /** Null for the athlete's own draft. */
  clientName: string | null;
  status: 'loading' | 'ready' | 'error';
  /** Why the whole comparison, or only what the client did, is missing. */
  error: string | null;
  references: Reference[];
  chosen: string | null;
  basis: Basis;
};

let current: Loaded | null = null;
const listeners = new Set<() => void>();

function set(next: Loaded | null) {
  current = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const read = () => current;

const loadOwn = async () => {
  // Offline the first time, the other drafts are missing: the programs are enough.
  const drafts = await draftBox.list().catch(() => []);
  return [{ ...readOwnTraining(), error: null }, drafts] as const;
};

/** Loads what a draft can be compared with; an older answer that comes late is dropped. No name: the athlete's own training. */
export async function startComparison(athleteId: string, clientName: string | null, draftId: string) {
  const started: Loaded = { athleteId, clientName, status: 'loading', error: null, references: [], chosen: null, basis: 'done' };
  set(started);
  try {
    const [{ rows, history, error }, drafts] = await (clientName == null ? loadOwn() : Promise.all([loadTraining(athleteId), draftBox.list()]));
    if (current !== started) return;
    const others = drafts
      .filter((record) => record.athlete_account_id === athleteId && record.id !== draftId && record.content.sessions.length > 0)
      .map((record) => record.content);
    const found = references(rows, history, others, getCatalogExercises(), today());
    set({ ...started, status: 'ready', error, references: found, chosen: found[0]?.id ?? null });
  } catch (failure) {
    if (current === started) set({ ...started, status: 'error', error: failure instanceof Error ? failure.message : String(failure) });
  }
}

export const stopComparison = () => set(null);

export function chooseReference(chosen: string) {
  if (current) set({ ...current, chosen });
}

export function chooseBasis(basis: Basis) {
  if (current) set({ ...current, basis });
}

export type Comparison = {
  reference: Reference;
  basis: Basis;
  was: WeeklyAverage;
  now: WeeklyAverage;
};

/** The comparison under way, and its figures once there is something to compare. */
export function useComparison(): { source: Loaded | null; comparison: Comparison | null } {
  const source = useSyncExternalStore(subscribe, read, read);
  const editing = useEditing();
  const draft = editing?.kind === 'draft' ? editing.draft : null;
  const reference = source?.references.find(({ id }) => id === source.chosen) ?? null;
  const basis = reference && source ? basisFor(reference, source.basis) : 'planned';

  const was = useMemo(() => (reference ? weeklyAverage(weeksFor(reference, basis)) : null), [reference, basis]);
  const now = useMemo(() => (draft ? weeklyAverage(plannedWeeks(draft, getCatalogExercises())) : null), [draft]);
  return { source, comparison: reference && was && now ? { reference, basis, was, now } : null };
}
