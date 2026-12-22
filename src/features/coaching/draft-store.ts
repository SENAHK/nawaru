// The program a coach is editing, shared by the program and session screens.

import { useSyncExternalStore } from 'react';

import type { CoachRow } from './api';
import type { ClientLink, ProgramDraft } from './program-draft';

export type Editing = {
  athleteId: string;
  link: ClientLink;
  /** coach_pull rows when editing started: what saving compares against. */
  existing: CoachRow[];
  isNew: boolean;
  /** New program, or one the client has not logged yet. */
  canMoveStart: boolean;
  draft: ProgramDraft;
};

let current: Editing | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function startEditing(editing: Editing) {
  current = editing;
  emit();
}

export function updateDraft(change: (draft: ProgramDraft) => ProgramDraft) {
  if (!current) return;
  current = { ...current, draft: change(current.draft) };
  emit();
}

export function stopEditing() {
  current = null;
  emit();
}

export function getEditing(): Editing | null {
  return current;
}

export function useEditing(): Editing | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
