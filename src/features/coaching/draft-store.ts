// The program a coach, or an athlete for themselves, is editing, shared by the program and session screens.

import { useSyncExternalStore } from 'react';

import type { CoachRow } from './api';
import type { ClientLink, ProgramDraft } from './program-draft';

/** A program already sent to a client. */
export type ProgramEditing = {
  kind: 'program';
  athleteId: string;
  clientName: string;
  link: ClientLink;
  /** coach_pull rows when editing started: what saving compares against. */
  existing: CoachRow[];
  /** The client has not logged it yet. */
  canMoveStart: boolean;
  draft: ProgramDraft;
};

/** A program the athlete wrote for themselves, already started. */
export type OwnProgramEditing = {
  kind: 'own';
  /** Nothing logged yet. */
  canMoveStart: boolean;
  /** Start saved so far: stays among the choices. */
  savedStart: string;
  draft: ProgramDraft;
};

/** A program not sent yet, with or without a client in mind. */
export type DraftEditing = {
  kind: 'draft';
  athleteId: string | null;
  /** The athlete writes it for themselves. */
  own?: boolean;
  draft: ProgramDraft;
};

export type Editing = ProgramEditing | OwnProgramEditing | DraftEditing;

/** The athlete edits a program for themselves, not a coach for a client. */
export const isOwnEditing = (editing: Editing | null) => editing?.kind === 'own' || (editing?.kind === 'draft' && editing.own === true);

let current: Editing | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeEditing(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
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

/** The client a draft is for; a program already sent keeps its own. */
export function setDraftClient(athleteId: string | null) {
  if (current?.kind !== 'draft') return;
  current = { ...current, athleteId };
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
  return useSyncExternalStore(subscribeEditing, getEditing, getEditing);
}
