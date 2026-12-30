// Calendar and load rules (docs/data-model.md §6, docs/screens.md §3.1–3.2). Pure.

import type { LoadMode } from '@/db/enums';
import { addDays, diffDays, isoWeekday, mondayOf } from '@/lib/dates';
import { formatLoad } from '@/lib/format';

export type SessionStatus = 'planned' | 'in_progress' | 'done' | 'missed';

/** Real date of a planned session for an enrollment starting on `startDate` (a Monday). */
export function scheduledDate(startDate: string, weekIndex: number, dayOfWeek: number): string {
  return addDays(startDate, (weekIndex - 1) * 7 + (dayOfWeek - 1));
}

export function assertMonday(date: string): void {
  if (isoWeekday(date) !== 1) throw new Error(`${date} is not a Monday`);
}

/** 1-based program week containing `date`; can be < 1 before the start. */
export function programWeekOf(startDate: string, date: string): number {
  return Math.floor(diffDays(startDate, date) / 7) + 1;
}

/**
 * Program week the athlete is in, from sessions sorted by date (dates alone no
 * longer tell it after a shift). A week starts on its Monday, whatever the day
 * of its first session; 1 before the start.
 */
export function currentProgramWeek(sessions: { date: string; week: number }[], today: string): number {
  return sessions.filter((session) => mondayOf(session.date) <= today).at(-1)?.week ?? 1;
}

/** `partial`: logged, with failed sets. */
export type ExerciseState = 'todo' | 'done' | 'partial' | 'skipped';

export const isLogged = ({ state }: { state: ExerciseState }): boolean => state === 'done' || state === 'partial';

export type WorkoutProgress = {
  loggedExercises: number;
  /** Exercises to log: the skipped ones do not count. */
  exercises: number;
  /** Finished by hand before every exercise was logged. */
  ended?: boolean;
};

/** Progress from each exercise of a workout: its number of saved sets, and whether it was skipped. */
export function progressOfLogs(logs: { sets: number; skipped: boolean }[], ended: boolean): WorkoutProgress {
  return {
    loggedExercises: logs.filter((log) => log.sets > 0).length,
    exercises: logs.filter((log) => log.sets > 0 || !log.skipped).length,
    ended,
  };
}

/** Deduced from the exercises, unless the session was finished early by hand (docs/screens.md §3.2). */
export function sessionStatus(date: string, today: string, workout: WorkoutProgress | null): SessionStatus {
  if (workout && workout.loggedExercises > 0) {
    return workout.loggedExercises < workout.exercises && !workout.ended ? 'in_progress' : 'done';
  }
  return date < today ? 'missed' : 'planned';
}

/** For weekly counts: a session left incomplete was still a session, once its day is over. */
export const countsAsDone = (session: { status: SessionStatus; scheduledDate: string }, today: string): boolean =>
  session.status === 'done' || (session.status === 'in_progress' && session.scheduledDate < today);

const roundToHalf = (kg: number) => Math.round(kg * 2) / 2;

export type ResolvedLoad = {
  /** Load to pre-fill in the log, in kg; null when unknown. */
  kg: number | null;
  /** Text shown next to the exercise; empty when there is nothing to show. */
  label: string;
};

/**
 * Load shown for a prescription. `referenceKg` is the latest matching test
 * result, `lastKg` the load of the last log with the same parameters.
 */
export function resolveLoad(
  loadMode: LoadMode,
  loadValue: number | null,
  referenceKg: number | null,
  lastKg: number | null,
  /** Exercise flag: signed labels ("+5 kg") on bodyweight, plain ("70 kg") otherwise. */
  onBodyweight = true,
): ResolvedLoad {
  const label = (kg: number) => formatLoad(kg, onBodyweight);
  const none = (): ResolvedLoad =>
    lastKg == null ? { kg: null, label: '' } : { kg: lastKg, label: `${label(lastKg)} · last` };
  switch (loadMode) {
    case 'absolute':
    case 'added':
      return loadValue == null ? none() : { kg: loadValue, label: label(loadValue) };
    case 'assisted':
      return loadValue == null ? none() : { kg: -Math.abs(loadValue), label: label(-Math.abs(loadValue)) };
    case 'percent_reference': {
      if (loadValue == null) return none();
      if (referenceKg == null) return { kg: null, label: `${loadValue}% ref · no test yet` };
      const kg = roundToHalf((referenceKg * loadValue) / 100);
      return { kg, label: `${label(kg)} (${loadValue}% ref)` };
    }
    default:
      return none();
  }
}

/** Weeks to shift by when resuming: whole weeks elapsed since the pause. */
export function weeksPaused(pausedAt: string, today: string): number {
  return Math.max(0, Math.floor(diffDays(pausedAt, today) / 7));
}

/**
 * Start dates offered when enrolling: this week's Monday, then the next ones.
 * The default is the coming Monday (docs/screens.md, EnrollSheet).
 */
export function enrollMondays(today: string, count = 9): { mondays: string[]; defaultMonday: string } {
  const monday = addDays(today, 1 - isoWeekday(today));
  const mondays = Array.from({ length: count }, (_, week) => addDays(monday, week * 7));
  return { mondays, defaultMonday: today === monday ? monday : mondays[1] };
}
