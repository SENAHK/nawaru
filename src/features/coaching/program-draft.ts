// A coach's program for a client, edited as a draft and written to the
// client's account as sync rows (docs/sync.md §6, docs/screens.md S17). Pure.

import type { EffortScale, GripType } from '@/db/enums';
import { addDays, diffDays } from '@/lib/dates';

import type { CoachRow } from './api';

export type DosageValues = {
  sets?: number | null;
  reps?: number | null;
  durationS?: number | null;
  onS?: number | null;
  offS?: number | null;
  restBetweenSetsS?: number | null;
  rounds?: number | null;
  itemsPerRound?: number | null;
  slotDurationS?: number | null;
  totalDurationS?: number | null;
};

const keptColumns = ['finger_count', 'edge_mm', 'support_label', 'tempo', 'target_grade', 'is_test'] as const;
type KeptColumns = Partial<Record<(typeof keptColumns)[number], unknown>>;

export type PrescriptionDraft = {
  id: string;
  exerciseId: string;
  dosage: DosageValues;
  /** Target load in kg; negative = assisted, on bodyweight exercises. */
  loadKg: number | null;
  /** Target load in % of a test, written by a script. The editor can only remove or replace it. */
  loadPercent?: number;
  effortScale: EffortScale;
  /** Target effort on `effortScale`; null = no target. */
  targetEffort: number | null;
  /** Grip of a finger exercise. Absent from drafts saved before it could be set. */
  gripType?: GripType | null;
  /** Columns the editor does not show, carried along when a sent program is copied. */
  kept?: KeptColumns;
  notes: string;
};

export type SessionDraft = {
  id: string;
  week: number;
  /** 1 = Monday ... 7 = Sunday. */
  day: number;
  name: string;
  notes: string;
  /** Test session. Not shown by the editor, kept by a copy. */
  isTest?: boolean;
  items: PrescriptionDraft[];
};

export type ProgramDraft = {
  id: string;
  enrollmentId: string;
  name: string;
  description: string;
  weeks: number;
  /** Monday the client starts on; fixed once they logged a session. */
  startDate: string;
  color: string;
  /** Weeks flagged as a deload. Only a flag: the sessions stay as written. */
  deloadWeeks?: number[];
  sessions: SessionDraft[];
};

/** The two profiles of a coach link, both in the client's account. */
export type ClientLink = { coachProfileId: string; athleteProfileId: string };

/** What the draft needs to know about an exercise of the catalog. */
export type ExerciseInfo = { loadOnBodyweight: boolean; unilateral: boolean };

export const MAX_WEEKS = 52;

export const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

type Row = Record<string, unknown>;

const dosageKeys = [
  ['sets', 'sets'],
  ['reps', 'reps'],
  ['durationS', 'duration_s'],
  ['onS', 'on_s'],
  ['offS', 'off_s'],
  ['restBetweenSetsS', 'rest_between_sets_s'],
  ['rounds', 'rounds'],
  ['itemsPerRound', 'items_per_round'],
  ['slotDurationS', 'slot_duration_s'],
  ['totalDurationS', 'total_duration_s'],
] as const;

export function newProgramDraft(ids: { id: string; enrollmentId: string }, startDate: string, color: string): ProgramDraft {
  return { ...ids, name: '', description: '', weeks: 4, startDate, color, sessions: [] };
}

/** An independent copy, with new ids: another version, or the same for another client. */
export function duplicateDraft(draft: ProgramDraft, newId: () => string): ProgramDraft {
  return {
    ...draft,
    id: newId(),
    enrollmentId: newId(),
    name: draft.name.trim() ? `${draft.name.trim()} (copy)` : '',
    sessions: draft.sessions.map((session) => ({
      ...session,
      id: newId(),
      items: session.items.map((item) => ({ ...item, id: newId(), dosage: { ...item.dosage } })),
    })),
  };
}

/** A new draft from a program already written: its sessions under new ids, from another date. */
export function copyProgram(program: ProgramDraft, startDate: string, newId: () => string): ProgramDraft {
  return { ...duplicateDraft(program, newId), startDate };
}

/** Sessions of a week, in day then list order. */
export function sessionsOfWeek(draft: ProgramDraft, week: number): SessionDraft[] {
  return draft.sessions.filter((session) => session.week === week).sort((a, b) => a.day - b.day);
}

/** Changes the length; sessions past the new end are dropped. */
export function setWeeks(draft: ProgramDraft, weeks: number): ProgramDraft {
  const clamped = Math.max(1, Math.min(MAX_WEEKS, Math.round(weeks)));
  return {
    ...draft,
    weeks: clamped,
    ...(draft.deloadWeeks ? { deloadWeeks: draft.deloadWeeks.filter((week) => week <= clamped) } : {}),
    sessions: draft.sessions.filter((session) => session.week <= clamped),
  };
}

export const isDeloadWeek = (draft: ProgramDraft, week: number) => draft.deloadWeeks?.includes(week) ?? false;

/** Flags a week as a deload, or not. */
export function setDeloadWeek(draft: ProgramDraft, week: number, deload: boolean): ProgramDraft {
  const others = (draft.deloadWeeks ?? []).filter((value) => value !== week);
  return { ...draft, deloadWeeks: deload ? [...others, week].sort((a, b) => a - b) : others };
}

/** Consecutive weeks grouped: 3, 4, 8 gives 3 to 4, then 8. */
function weekRuns(weeks: number[]): { start: number; end: number }[] {
  const runs: { start: number; end: number }[] = [];
  for (const week of [...new Set(weeks)].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && week === last.end + 1) last.end = week;
    else runs.push({ start: week, end: week });
  }
  return runs;
}

/** Replaces every later week with a copy of `week` (new ids). */
export function copyWeekForward(draft: ProgramDraft, week: number, newId: () => string): ProgramDraft {
  const source = sessionsOfWeek(draft, week);
  const copies: SessionDraft[] = [];
  for (let target = week + 1; target <= draft.weeks; target++) {
    for (const session of source) {
      copies.push({
        ...session,
        id: newId(),
        week: target,
        items: session.items.map((item) => ({ ...item, id: newId(), dosage: { ...item.dosage } })),
      });
    }
  }
  return { ...draft, sessions: [...draft.sessions.filter((session) => session.week <= week), ...copies] };
}

export function updateSession(draft: ProgramDraft, id: string, change: (session: SessionDraft) => SessionDraft): ProgramDraft {
  return { ...draft, sessions: draft.sessions.map((session) => (session.id === id ? change(session) : session)) };
}

export function removeSession(draft: ProgramDraft, id: string): ProgramDraft {
  return { ...draft, sessions: draft.sessions.filter((session) => session.id !== id) };
}

/** Moves an item of a session up (-1) or down (+1). */
export function moveItem(session: SessionDraft, itemId: string, step: -1 | 1): SessionDraft {
  const index = session.items.findIndex((item) => item.id === itemId);
  const target = index + step;
  if (index < 0 || target < 0 || target >= session.items.length) return session;
  const items = [...session.items];
  [items[index], items[target]] = [items[target], items[index]];
  return { ...session, items };
}

/** Load columns of a prescription from a target in kg. */
function loadColumns({ loadKg, loadPercent }: PrescriptionDraft, info: ExerciseInfo | undefined) {
  if (loadKg == null && loadPercent != null) return { load_mode: 'percent_reference', load_value: loadPercent };
  if (loadKg == null) return { load_mode: 'none', load_value: null };
  if (info?.loadOnBodyweight) {
    return loadKg < 0 ? { load_mode: 'assisted', load_value: -loadKg } : { load_mode: 'added', load_value: loadKg };
  }
  return { load_mode: 'absolute', load_value: loadKg };
}

function loadKgOf(row: Row): number | null {
  const value = row.load_value as number | null;
  switch (row.load_mode) {
    case 'absolute':
    case 'added':
      return value;
    case 'assisted':
      return value == null ? null : -Math.abs(value);
    default:
      return null;
  }
}

const alive = (row: Row) => row.deleted_at == null;
const rowsOf = (rows: CoachRow[], table: string) => rows.filter((row) => row.t === table).map((row) => row.r);
const deloadPhases = (rows: CoachRow[], programId: string) =>
  rowsOf(rows, 'program_phase')
    .filter((row) => row.program_id === programId && alive(row) && row.is_deload === true)
    .sort((a, b) => Number(a.start_week) - Number(b.start_week));

/** The draft of a saved program, from coach_pull rows. */
export function draftFromRows(programId: string, rows: CoachRow[]): ProgramDraft {
  const program = rowsOf(rows, 'program').find((row) => row.id === programId);
  if (!program) throw new Error('Program not found');
  const enrollment = rowsOf(rows, 'enrollment').find((row) => row.program_id === programId && alive(row));
  if (!enrollment) throw new Error('This program has no enrollment');
  const prescriptions = rowsOf(rows, 'prescription').filter(alive);
  const sessions = rowsOf(rows, 'planned_session')
    .filter((row) => row.program_id === programId && alive(row))
    .sort((a, b) => Number(a.week_index) - Number(b.week_index) || Number(a.day_of_week) - Number(b.day_of_week) || Number(a.sort) - Number(b.sort))
    .map<SessionDraft>((row) => ({
      id: String(row.id),
      week: Number(row.week_index),
      day: Number(row.day_of_week),
      name: (row.name as string | null) ?? '',
      notes: String(row.notes ?? ''),
      ...(row.is_test ? { isTest: true } : {}),
      items: prescriptions
        .filter((item) => item.planned_session_id === row.id)
        .sort((a, b) => Number(a.sort) - Number(b.sort))
        .map((item) => ({
          id: String(item.id),
          exerciseId: String(item.exercise_id),
          dosage: Object.fromEntries(dosageKeys.map(([key, column]) => [key, (item[column] as number | null) ?? null])),
          loadKg: loadKgOf(item),
          ...(item.load_mode === 'percent_reference' && item.load_value != null ? { loadPercent: Number(item.load_value) } : {}),
          effortScale: item.effort_scale as EffortScale,
          targetEffort: (item.target_effort as number | null) ?? null,
          gripType: (item.grip_type as GripType | null) ?? null,
          kept: Object.fromEntries(keptColumns.flatMap((column) => (item[column] == null || item[column] === false ? [] : [[column, item[column]]]))),
          notes: String(item.notes ?? ''),
        })),
    }));
  const weeks = Math.max(1, Math.ceil(Number(program.duration_days) / 7));
  const phases = deloadPhases(rows, programId);
  const deloadWeeks = Array.from({ length: weeks }, (_, index) => index + 1).filter((week) =>
    phases.some((row) => Number(row.start_week) <= week && week <= Number(row.end_week)),
  );
  return {
    id: programId,
    enrollmentId: String(enrollment.id),
    name: String(program.name),
    description: String(program.description ?? ''),
    weeks,
    startDate: String(enrollment.start_date),
    color: String(enrollment.color ?? ''),
    ...(deloadWeeks.length > 0 ? { deloadWeeks } : {}),
    sessions,
  };
}

/** The first colour the client's programs do not use yet. */
export function freeColor(rows: CoachRow[], colors: readonly string[]): string {
  const used = new Set(rowsOf(rows, 'enrollment').map((row) => row.color));
  return colors.find((color) => !used.has(color)) ?? colors[0];
}

/** Whether the start of a saved program can still move: followed, and nothing logged yet. */
export function canMoveStartDate(draft: ProgramDraft, rows: CoachRow[], loggedEnrollments: string[]): boolean {
  const enrollment = rowsOf(rows, 'enrollment').find((row) => row.id === draft.enrollmentId);
  return enrollment?.status === 'active' && !loggedEnrollments.includes(draft.enrollmentId);
}

/** Same content, ignoring the bookkeeping columns. */
function sameRow(a: Row, b: Row): boolean {
  const strip = ({ updated_at: _u, created_at: _c, server_xid: _x, ...rest }: Row) => rest;
  const left = strip(a);
  const right = strip(b);
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    const l = left[key] ?? null;
    const r = right[key] ?? null;
    // Booleans come back from the server as true/false, numbers as numbers.
    if (l !== r && String(l) !== String(r)) return false;
  }
  return true;
}

export type SaveOptions = {
  link: ClientLink;
  exercises: Map<string, ExerciseInfo>;
  /** coach_pull rows of the client; empty for a new program. */
  existing: CoachRow[];
  /** Time in ms written to updated_at (and created_at of new rows). */
  now: number;
  /** Calendar date: on an edited program, past days are left as they are. */
  today: string;
  newId: () => string;
  /** Scheduled sessions already started or logged: they never move nor go away. */
  logged?: ReadonlySet<string>;
  /** Puts an added session after the weeks the athlete shifted, not on its original date. */
  followShift?: boolean;
};

/**
 * The rows to push for a draft: new and changed rows only, removals as
 * deleted_at. On an edited program the enrollment is kept as is (the client
 * may have shifted or paused it), and only upcoming scheduled sessions move.
 * A new start date (nothing logged yet) puts every session back on its
 * planned day from that date, past ones included.
 */
export function programRows(draft: ProgramDraft, options: SaveOptions): CoachRow[] {
  const { link, exercises, existing, now, today, newId, logged } = options;
  const out: CoachRow[] = [];
  const index = (table: string) => new Map(rowsOf(existing, table).map((row) => [String(row.id), row]));
  const oldPrograms = index('program');
  const oldSessions = index('planned_session');
  const oldPrescriptions = index('prescription');
  const oldEnrollments = index('enrollment');
  const scheduled = rowsOf(existing, 'scheduled_session').filter(
    (row) => row.enrollment_id === draft.enrollmentId && alive(row),
  );
  const isNew = !oldPrograms.has(draft.id);
  const oldEnrollment = oldEnrollments.get(draft.enrollmentId);
  const startMoved = oldEnrollment != null && oldEnrollment.start_date !== draft.startDate;

  // A program stopped by the athlete has no calendar any more.
  const followed = !oldEnrollment || oldEnrollment.status === 'active' || oldEnrollment.status === 'paused';
  const upcoming = (row: Row) => String(row.scheduled_date) >= today && !logged?.has(String(row.id));
  const shifts = options.followShift && oldEnrollment && !startMoved ? weekShifts(scheduled, oldSessions, draft.startDate) : [];

  const emit = (t: string, row: Row, before?: Row) => {
    const full = { created_at: before?.created_at ?? now, ...row, updated_at: now };
    if (!before || !sameRow(before, full)) out.push({ t, r: full });
  };
  const remove = (t: string, before: Row) => {
    if (alive(before)) out.push({ t, r: { ...before, deleted_at: now, updated_at: now } });
  };

  emit(
    'program',
    {
      ...(oldPrograms.get(draft.id) ?? {}),
      id: draft.id,
      deleted_at: null,
      owner_id: link.coachProfileId,
      athlete_id: link.athleteProfileId,
      is_template: false,
      template_id: null,
      template_version: null,
      name: draft.name.trim() || 'Program',
      description: draft.description.trim(),
      duration_days: draft.weeks * 7,
    },
    oldPrograms.get(draft.id),
  );

  // Other phases, written by a script, are left alone.
  const oldPhases = deloadPhases(existing, draft.id);
  const runs = weekRuns(draft.deloadWeeks ?? []);
  runs.forEach(({ start, end }, position) => {
    const before = oldPhases.at(position);
    emit(
      'program_phase',
      {
        name: 'Deload',
        is_test: false,
        sort: 0,
        ...(before ?? {}),
        id: before?.id ?? newId(),
        deleted_at: null,
        program_id: draft.id,
        start_week: start,
        end_week: end,
        is_deload: true,
      },
      before,
    );
  });
  for (const extra of oldPhases.slice(runs.length)) remove('program_phase', extra);

  if (oldEnrollment) {
    if (startMoved) emit('enrollment', { ...oldEnrollment, start_date: draft.startDate }, oldEnrollment);
  } else {
    emit('enrollment', {
      id: draft.enrollmentId,
      deleted_at: null,
      athlete_id: link.athleteProfileId,
      program_id: draft.id,
      start_date: draft.startDate,
      status: 'active',
      paused_at: null,
      color: draft.color,
    });
  }

  const keptSessions = new Set<string>();
  const keptPrescriptions = new Set<string>();
  const sorted = [...draft.sessions].sort((a, b) => a.week - b.week || a.day - b.day);
  const sortInDay = new Map<string, number>();

  for (const session of sorted) {
    keptSessions.add(session.id);
    const dayKey = `${session.week}-${session.day}`;
    const sort = sortInDay.get(dayKey) ?? 0;
    sortInDay.set(dayKey, sort + 1);
    const before = oldSessions.get(session.id);
    emit(
      'planned_session',
      {
        ...(before ?? {}),
        id: session.id,
        deleted_at: null,
        program_id: draft.id,
        week_index: session.week,
        day_of_week: session.day,
        sort,
        name: session.name.trim() || null,
        is_test: (before?.is_test as boolean | undefined) ?? session.isTest ?? false,
        notes: session.notes.trim(),
      },
      before,
    );

    session.items.forEach((item, position) => {
      keptPrescriptions.add(item.id);
      const info = exercises.get(item.exerciseId);
      const old = oldPrescriptions.get(item.id);
      emit(
        'prescription',
        {
          // Fields the simple editor does not show (edge, tempo...) are kept.
          finger_count: null,
          edge_mm: null,
          support_label: null,
          tempo: null,
          target_grade: null,
          is_test: false,
          progression_rule_id: null,
          ...item.kept,
          ...(old ?? {}),
          grip_type: item.gripType === undefined ? (old?.grip_type ?? null) : item.gripType,
          id: item.id,
          deleted_at: null,
          planned_session_id: session.id,
          exercise_id: item.exerciseId,
          // The exercise alone sets the side: the coach does not choose it.
          side: info ? (info.unilateral ? 'alternate' : 'both') : ((old?.side as string | null | undefined) ?? null),
          ...Object.fromEntries(dosageKeys.map(([key, column]) => [column, item.dosage[key] ?? null])),
          ...loadColumns(item, info),
          effort_scale: item.effortScale,
          target_effort: item.targetEffort,
          notes: item.notes.trim(),
          sort: position,
        },
        old,
      );
    });

    // Calendar: one scheduled session per planned session.
    const dates = scheduled.filter((row) => row.planned_session_id === session.id);
    const target = addDays(draft.startDate, (session.week - 1 + shiftAt(shifts, session.week)) * 7 + (session.day - 1));
    if (dates.length === 0) {
      if (!followed) continue;
      if (isNew || startMoved || target >= today) {
        emit('scheduled_session', {
          id: newId(),
          deleted_at: null,
          enrollment_id: draft.enrollmentId,
          planned_session_id: session.id,
          scheduled_date: target,
        });
      }
    } else if (startMoved) {
      for (const row of dates) emit('scheduled_session', { ...row, scheduled_date: target }, row);
    } else if (before) {
      // Moved to another day: shift the upcoming dates by the same amount,
      // which keeps any shift the client made on their side.
      const delta =
        (session.week - Number(before.week_index)) * 7 + (session.day - Number(before.day_of_week));
      if (delta !== 0) {
        for (const row of dates) {
          if (upcoming(row)) {
            emit('scheduled_session', { ...row, scheduled_date: addDays(String(row.scheduled_date), delta) }, row);
          }
        }
      }
    }
  }

  for (const [id, before] of oldSessions) {
    if (before.program_id !== draft.id || keptSessions.has(id)) continue;
    remove('planned_session', before);
    for (const row of scheduled) {
      if (row.planned_session_id === id && (startMoved || upcoming(row))) remove('scheduled_session', row);
    }
  }
  for (const [id, before] of oldPrescriptions) {
    const session = oldSessions.get(String(before.planned_session_id));
    if (session?.program_id !== draft.id || keptPrescriptions.has(id)) continue;
    remove('prescription', before);
  }

  return out;
}

type WeekShift = { week: number; shift: number };

/** How many weeks later than written each planned week is on the calendar. */
function weekShifts(scheduled: Row[], sessions: Map<string, Row>, startDate: string): WeekShift[] {
  return scheduled
    .flatMap((row) => {
      const session = sessions.get(String(row.planned_session_id));
      if (!session) return [];
      const week = Number(session.week_index);
      const written = addDays(startDate, (week - 1) * 7 + Number(session.day_of_week) - 1);
      return [{ week, shift: Math.round(diffDays(written, String(row.scheduled_date)) / 7) }];
    })
    // The latest date of a week last: an earlier one was done before the shift.
    .sort((a, b) => a.week - b.week || a.shift - b.shift);
}

/** A week with nothing planned follows the one before it. */
const shiftAt = (shifts: WeekShift[], week: number) => shifts.findLast((entry) => entry.week <= week)?.shift ?? 0;

/** Problems that block saving, in the order the coach meets them. */
export function draftProblems(draft: ProgramDraft): string[] {
  const problems: string[] = [];
  if (!draft.name.trim()) problems.push('Give the program a name.');
  if (draft.sessions.length === 0) problems.push('Add at least one session.');
  if (draft.sessions.some((session) => session.items.length === 0)) problems.push('Every session needs at least one exercise.');
  return problems;
}
