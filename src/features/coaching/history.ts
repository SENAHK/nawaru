// What a client did, as the coach reads it: server rows (coach_logs) turned
// into the same structures as the athlete's own stats, so both see the same
// figures. Pure.

import type {
  Category,
  DosageScheme,
  EffortScale,
  EnrollmentStatus,
  FingerCount,
  GripType,
  LoadMode,
  SetResult,
  Side,
} from '@/db/enums';
import {
  bestPerDay,
  comboKey,
  hangCombos,
  loggedExercises,
  type HangCombo,
  type HangOverview,
  type HangSeries,
  type HangSet,
  type LoggedExercise,
} from '@/features/progress/stats';
import { sessionStatus, type SessionStatus } from '@/features/schedule/schedule';
import {
  effectiveSets,
  loadRatio,
  plannedLog,
  planVsDone,
  workoutLoad,
  workoutMinutes,
  type LoadRatio,
  type PlanVsDone,
  type StatDosage,
  type StatLog,
  type StatSet,
  type StatWorkout,
} from '@/features/stats/metrics';
import { buildPyramid, climbsOfLog, type Pyramid } from '@/features/stats/pyramid';
import { addDays, mondayOf } from '@/lib/dates';
import type { BoulderGradeSystem } from '@/lib/grades';

import type { CoachRow } from './api';

// ---------------------------------------------------------------------------
// Server format (null columns of logs and sets are left out)

type SetSide = 'left' | 'right';

type DosageRow = {
  sets?: number | null;
  reps?: number | null;
  duration_s?: number | null;
  on_s?: number | null;
  off_s?: number | null;
  rest_between_sets_s?: number | null;
  rounds?: number | null;
  items_per_round?: number | null;
  slot_duration_s?: number | null;
  total_duration_s?: number | null;
};

type SessionRow = {
  id: string;
  scheduled_date: string;
  enrollment_id: string;
  planned_session_id: string;
  title: string | null;
  is_test: boolean;
  week_index: number;
  day_of_week: number;
  enrollment_status: EnrollmentStatus;
  paused_at: string | null;
  color: string | null;
  program_id: string;
  program_name: string;
  duration_days: number;
  own: boolean;
};

type WorkoutRow = {
  id: string;
  scheduled_session_id: string | null;
  performed_on: string;
  started_at: number | null;
  ended_at: number | null;
  notes: string;
};

type LogRow = DosageRow & {
  id: string;
  workout_id: string;
  exercise_id: string;
  target_load_kg?: number;
  grip_type?: GripType;
  finger_count?: FingerCount;
  side?: Side;
  edge_mm?: number;
  effort_scale?: EffortScale;
  effort_value?: number;
  notes: string;
};

type SetRow = {
  exercise_log_id: string;
  set_index: number;
  round_index?: number;
  item_index?: number;
  side?: SetSide;
  reps_done?: number;
  duration_s?: number;
  load_kg?: number;
  grade?: string;
  grade_system?: string;
  result: SetResult;
  effort_value?: number;
};

type ExerciseRow = {
  id: string;
  name: string;
  category: Category;
  dosage_scheme: DosageScheme;
  load_on_bodyweight: boolean;
  hangboard: boolean;
};

type ReferenceRow = {
  grip_type: GripType | null;
  finger_count: FingerCount | null;
  edge_mm: number | null;
  duration_s: number | null;
  value_kg: number;
  measured_on: string;
};

export type ClientLogsPayload = {
  athlete: { bodyweight_kg: number | null; boulder_grade_system: BoulderGradeSystem };
  first_logged_on: string | null;
  sessions: SessionRow[];
  workouts: WorkoutRow[];
  logs: LogRow[];
  sets: SetRow[];
  exercises: ExerciseRow[];
  references: ReferenceRow[];
};

// ---------------------------------------------------------------------------
// History

export type ClientSet = StatSet & { side: SetSide | null; itemIndex: number | null };

export type ClientLog = Omit<StatLog, 'sets'> & {
  sets: ClientSet[];
  edgeMm: number | null;
  hangboard: boolean;
  notes: string;
};

export type ClientProgram = {
  id: string;
  name: string;
  color: string | null;
  week: number;
  day: number;
  totalWeeks: number;
  /** Written by this coach. */
  own: boolean;
};

export type ClientSession = {
  key: string;
  scheduledSessionId: string | null;
  plannedSessionId: string | null;
  enrollmentId: string | null;
  workoutId: string | null;
  title: string;
  isTest: boolean;
  scheduledDate: string;
  /** Day it was done, or else the day it is planned. */
  date: string;
  status: SessionStatus;
  program: ClientProgram | null;
  note: string;
  logs: ClientLog[];
  /** Null until something is logged. */
  result: { minutes: number; rpe: number | null; load: number; sets: number; category: Category } | null;
};

export type ClientHistory = {
  /** First day covered. */
  since: string;
  bodyweightKg: number | null;
  gradeSystem: BoulderGradeSystem;
  firstLoggedOn: string | null;
  /** Oldest first, planned ones included. */
  sessions: ClientSession[];
  /** Oldest first. */
  workouts: (Omit<StatWorkout, 'logs'> & { logs: ClientLog[] })[];
  exercises: Map<string, ExerciseRow>;
  references: (HangCombo & { date: string; kg: number })[];
};

const dosageOf = (row: DosageRow): StatDosage => ({
  sets: row.sets ?? null,
  reps: row.reps ?? null,
  durationS: row.duration_s ?? null,
  onS: row.on_s ?? null,
  offS: row.off_s ?? null,
  restBetweenSetsS: row.rest_between_sets_s ?? null,
  rounds: row.rounds ?? null,
  itemsPerRound: row.items_per_round ?? null,
  slotDurationS: row.slot_duration_s ?? null,
  totalDurationS: row.total_duration_s ?? null,
});

function groupBy<T>(rows: T[], keyOf: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(keyOf(row));
    if (group) group.push(row);
    else groups.set(keyOf(row), [row]);
  }
  return groups;
}

const isLogged = (workout: { logs: { sets: unknown[] }[] }) => workout.logs.some((log) => log.sets.length > 0);

/** The category with the most sets: it gives the session its icon. */
function mainCategory(logs: ClientLog[]): Category {
  const totals = new Map<Category, number>();
  for (const log of logs) totals.set(log.category, (totals.get(log.category) ?? 0) + effectiveSets(log));
  return [...totals.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'climbing';
}

export function buildHistory(payload: ClientLogsPayload, since: string, today: string): ClientHistory {
  const exercises = new Map(payload.exercises.map((row) => [row.id, row]));
  const setsByLog = groupBy(payload.sets, (row) => row.exercise_log_id);
  const logsByWorkout = groupBy(payload.logs, (row) => row.workout_id);
  const planned = new Map(payload.sessions.map((row) => [row.id, row]));

  const logOf = (row: LogRow): ClientLog | null => {
    const exercise = exercises.get(row.exercise_id);
    if (!exercise) return null;
    return {
      id: row.id,
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      category: exercise.category,
      scheme: exercise.dosage_scheme,
      loadOnBodyweight: exercise.load_on_bodyweight,
      hangboard: exercise.hangboard,
      muscles: [],
      gripType: row.grip_type ?? null,
      fingerCount: row.finger_count ?? null,
      side: row.side ?? null,
      edgeMm: row.edge_mm ?? null,
      dosage: dosageOf(row),
      targetLoadKg: row.target_load_kg ?? null,
      effortScale: row.effort_scale ?? null,
      effortValue: row.effort_value ?? null,
      notes: row.notes,
      sets: (setsByLog.get(row.id) ?? []).map((set) => ({
        setIndex: set.set_index,
        roundIndex: set.round_index ?? null,
        itemIndex: set.item_index ?? null,
        side: set.side ?? null,
        repsDone: set.reps_done ?? null,
        durationS: set.duration_s ?? null,
        loadKg: set.load_kg ?? null,
        grade: set.grade ?? null,
        gradeSystem: set.grade_system ?? null,
        result: set.result,
        effortValue: set.effort_value ?? null,
      })),
    };
  };

  const workouts = payload.workouts.map((row) => ({
    id: row.id,
    date: row.performed_on,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    week: row.scheduled_session_id ? (planned.get(row.scheduled_session_id)?.week_index ?? null) : null,
    logs: (logsByWorkout.get(row.id) ?? []).map(logOf).filter((log): log is ClientLog => log != null),
  }));
  const workoutById = new Map(workouts.map((workout) => [workout.id, workout]));

  const done = (row: WorkoutRow | null) => {
    const workout = row ? workoutById.get(row.id) : undefined;
    return {
      status: (date: string) =>
        sessionStatus(
          date,
          today,
          workout
            ? { startedAt: workout.startedAt, endedAt: workout.endedAt, loggedExercises: isLogged(workout) ? 1 : 0 }
            : null,
        ),
      note: row?.notes.trim() ?? '',
      logs: workout?.logs ?? [],
      result:
        workout && isLogged(workout)
          ? {
              minutes: Math.round(workoutMinutes(workout).minutes),
              rpe: workoutLoad(workout).rpe,
              load: workoutLoad(workout).load,
              sets: Math.round(workout.logs.reduce((sum, log) => sum + effectiveSets(log), 0) * 10) / 10,
              category: mainCategory(workout.logs),
            }
          : null,
    };
  };

  const workoutOfSession = new Map(
    payload.workouts.flatMap((row) => (row.scheduled_session_id ? [[row.scheduled_session_id, row] as const] : [])),
  );
  const sessions: ClientSession[] = [];
  for (const row of payload.sessions) {
    const workoutRow = workoutOfSession.get(row.id) ?? null;
    // Same rule as the athlete's calendar: a pause hides its unlogged sessions from its date on.
    const visible =
      row.enrollment_status === 'active' ||
      workoutRow != null ||
      (row.enrollment_status === 'paused' && row.paused_at != null && row.scheduled_date < row.paused_at);
    if (!visible) continue;
    const { status: statusOn, ...logged } = done(workoutRow);
    const status = statusOn(row.scheduled_date);
    const happened = status === 'done' || status === 'in_progress';
    sessions.push({
      key: row.id,
      scheduledSessionId: row.id,
      plannedSessionId: row.planned_session_id,
      enrollmentId: row.enrollment_id,
      workoutId: happened ? (workoutRow?.id ?? null) : null,
      title: row.title ?? 'Session',
      isTest: row.is_test,
      scheduledDate: row.scheduled_date,
      date: happened && workoutRow ? workoutRow.performed_on : row.scheduled_date,
      status,
      program: {
        id: row.program_id,
        name: row.program_name,
        color: row.color,
        week: row.week_index,
        day: row.day_of_week,
        totalWeeks: Math.max(1, Math.ceil(row.duration_days / 7)),
        own: row.own,
      },
      ...logged,
    });
  }
  for (const row of payload.workouts) {
    if (row.scheduled_session_id && planned.has(row.scheduled_session_id)) continue;
    const { status: statusOn, ...logged } = done(row);
    const status = statusOn(row.performed_on);
    // Only opened: nothing happened yet.
    if (status !== 'done' && status !== 'in_progress') continue;
    sessions.push({
      key: row.id,
      scheduledSessionId: null,
      plannedSessionId: null,
      enrollmentId: null,
      workoutId: row.id,
      title: 'Free session',
      isTest: false,
      scheduledDate: row.performed_on,
      date: row.performed_on,
      status,
      program: null,
      ...logged,
    });
  }
  sessions.sort((a, b) => a.date.localeCompare(b.date));

  return {
    since,
    bodyweightKg: payload.athlete.bodyweight_kg,
    gradeSystem: payload.athlete.boulder_grade_system,
    firstLoggedOn: payload.first_logged_on,
    sessions,
    workouts,
    exercises,
    references: payload.references.map((row) => ({
      gripType: row.grip_type,
      fingerCount: row.finger_count,
      edgeMm: row.edge_mm,
      durationS: row.duration_s,
      date: row.measured_on,
      kg: row.value_kg,
    })),
  };
}

export const happened = (session: ClientSession) => session.status === 'done' || session.status === 'in_progress';

/** Sessions done or under way, newest first. */
export const doneSessions = (history: ClientHistory): ClientSession[] => history.sessions.filter(happened).reverse();

// ---------------------------------------------------------------------------
// One week

export type DayState = 'done' | 'free' | 'planned' | 'missed' | 'rest';

export type ClientDay = {
  date: string;
  state: DayState;
  /** Load of the day, null when nothing is logged. */
  load: number | null;
  sessions: ClientSession[];
};

export type ClientWeek = {
  days: ClientDay[];
  /** Planned sessions of the week, and how many of them were done (whatever the day). */
  planned: number;
  done: number;
  free: number;
  load: number;
  /** At the end of the week, or today for the current one; null for a week to come. */
  ratio: LoadRatio | null;
};

function dayState(sessions: ClientSession[]): DayState {
  const done = sessions.filter(happened);
  if (done.some((session) => session.program)) return 'done';
  if (done.length > 0) return 'free';
  if (sessions.some((session) => session.status === 'missed')) return 'missed';
  return sessions.length > 0 ? 'planned' : 'rest';
}

export function ratioOn(history: ClientHistory, date: string): LoadRatio {
  return loadRatio(history.workouts, date, history.firstLoggedOn);
}

export function clientWeek(history: ClientHistory, monday: string, today: string): ClientWeek {
  const sunday = addDays(monday, 6);
  const days = Array.from({ length: 7 }, (_, index): ClientDay => {
    const date = addDays(monday, index);
    const sessions = history.sessions.filter((session) => session.date === date);
    const loads = sessions.flatMap((session) => (session.result ? [session.result.load] : []));
    return {
      date,
      sessions,
      state: dayState(sessions),
      load: loads.length > 0 ? loads.reduce((sum, load) => sum + load, 0) : null,
    };
  });
  const scheduled = history.sessions.filter(
    (session) => session.program && session.scheduledDate >= monday && session.scheduledDate <= sunday,
  );
  return {
    days,
    planned: scheduled.length,
    done: scheduled.filter(happened).length,
    free: days.flatMap((day) => day.sessions).filter((session) => !session.program).length,
    load: days.reduce((sum, day) => sum + (day.load ?? 0), 0),
    ratio: monday > today ? null : ratioOn(history, sunday < today ? sunday : today),
  };
}

export type WeekRatio = { monday: string; ratio: number | null };

/** Load ratio at the end of each of the last `count` weeks, oldest first; today for the current one. */
export function weeklyRatios(history: ClientHistory, today: string, count = 8): WeekRatio[] {
  return Array.from({ length: count }, (_, index) => {
    const monday = addDays(mondayOf(today), (index - count + 1) * 7);
    const sunday = addDays(monday, 6);
    return { monday, ratio: ratioOn(history, sunday < today ? sunday : today).ratio };
  });
}

/** Load of each of the last `count` weeks, oldest first. */
export function weeklyLoads(history: ClientHistory, today: string, count = 8): number[] {
  return Array.from({ length: count }, (_, index) => {
    const monday = addDays(mondayOf(today), (index - count + 1) * 7);
    const sunday = addDays(monday, 6);
    return history.sessions
      .filter((session) => session.date >= monday && session.date <= sunday)
      .reduce((sum, session) => sum + (session.result?.load ?? 0), 0);
  });
}

/**
 * The coach's program under way, at its planned week (right even after a
 * shift). Null before it starts and once its last session is behind.
 */
export function currentProgram(history: ClientHistory, today: string): ClientProgram | null {
  const monday = mondayOf(today);
  const own = history.sessions
    .filter((session) => session.program?.own)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  const started = own.filter((session) => session.scheduledDate <= addDays(monday, 6));
  const last = started.at(-1);
  if (!last?.program) return null;
  // Same program still to come, or a session this week: it is under way.
  const goesOn = own.some((session) => session.program?.id === last.program?.id && session.scheduledDate >= monday);
  return goesOn ? last.program : null;
}

// ---------------------------------------------------------------------------
// Planned vs done, for the coach's own programs

export type ProgramResult = PlanVsDone & { enrollmentId: string; name: string; week: number; totalWeeks: number };

/** One result per program of the coach under way, from the program rows (coach_pull). */
export function programResults(history: ClientHistory, rows: CoachRow[], today: string): ProgramResult[] {
  const planned = new Map<string, StatLog[]>();
  const prescriptions = rows
    .filter((row) => row.t === 'prescription' && row.r.deleted_at == null)
    .map((row) => row.r as unknown as PrescriptionRow)
    .sort((a, b) => a.sort - b.sort);
  for (const row of prescriptions) {
    const exercise = history.exercises.get(row.exercise_id);
    if (!exercise) continue;
    const value = row.load_value;
    const log = plannedLog({
      id: row.id,
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      category: exercise.category,
      scheme: exercise.dosage_scheme,
      loadOnBodyweight: exercise.load_on_bodyweight,
      muscles: [],
      gripType: row.grip_type,
      fingerCount: row.finger_count,
      side: row.side,
      dosage: dosageOf(row),
      effortScale: row.effort_scale,
      loadKg:
        value == null ? null : row.load_mode === 'assisted' ? -value : row.load_mode === 'absolute' || row.load_mode === 'added' ? value : null,
    });
    planned.set(row.planned_session_id, [...(planned.get(row.planned_session_id) ?? []), log]);
  }

  const byEnrollment = groupBy(
    history.sessions.filter((session) => session.program?.own),
    (session) => session.enrollmentId ?? '',
  );
  const workouts = new Map(history.workouts.map((workout) => [workout.id, workout]));
  const results: ProgramResult[] = [];
  for (const [enrollmentId, sessions] of byEnrollment) {
    const ordered = [...sessions].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    const last = ordered.at(-1)!;
    if (last.scheduledDate < mondayOf(today) || ordered[0].scheduledDate > addDays(mondayOf(today), 6)) continue;
    const reached = ordered.filter((session) => session.scheduledDate <= addDays(mondayOf(today), 6)).at(-1)!;
    results.push({
      enrollmentId,
      name: reached.program!.name,
      week: reached.program!.week,
      totalWeeks: reached.program!.totalWeeks,
      ...planVsDone(
        ordered.map((session) => ({
          status: session.status,
          date: session.scheduledDate,
          workoutId: session.workoutId,
          plannedSessionId: session.plannedSessionId ?? '',
        })),
        ordered.flatMap((session) => (session.workoutId ? [workouts.get(session.workoutId)!] : [])),
        planned,
        today,
      ),
    });
  }
  return results;
}

type PrescriptionRow = DosageRow & {
  id: string;
  planned_session_id: string;
  exercise_id: string;
  sort: number;
  load_mode: LoadMode;
  load_value: number | null;
  grip_type: GripType | null;
  finger_count: FingerCount | null;
  side: Side | null;
  effort_scale: EffortScale | null;
};

// ---------------------------------------------------------------------------
// Progress

/** Successful loaded sets of isometric hangboard exercises, as in the athlete's max hangs. */
function hangSets(history: ClientHistory): HangSet[] {
  return history.workouts.flatMap((workout) =>
    workout.logs
      .filter((log) => log.hangboard && log.scheme === 'isometric')
      .flatMap((log) =>
        log.sets.flatMap((set) =>
          set.result === 'success' && set.loadKg != null
            ? [
                {
                  date: workout.date,
                  kg: set.loadKg,
                  gripType: log.gripType,
                  fingerCount: log.fingerCount,
                  edgeMm: log.edgeMm,
                  durationS: log.dosage.durationS,
                },
              ]
            : [],
        ),
      ),
  );
}

export const clientHangs = (history: ClientHistory): HangOverview => ({
  combos: hangCombos(hangSets(history)),
  bodyweightKg: history.bodyweightKg,
});

export function clientHangSeries(history: ClientHistory, combo: HangCombo): HangSeries {
  const key = comboKey(combo);
  return {
    points: bestPerDay(hangSets(history).filter((set) => comboKey(set) === key)),
    references: history.references
      .filter((ref) => comboKey(ref) === key)
      .map(({ date, kg }) => ({ date, kg })),
  };
}

/** Boulders sent over the last 12 months. */
export function clientPyramid(history: ClientHistory): Pyramid | null {
  const climbs = history.workouts.flatMap((workout) =>
    workout.logs.flatMap((log) => climbsOfLog(log.scheme, log.dosage.offS, log.sets)),
  );
  return buildPyramid(climbs, history.gradeSystem);
}

export function clientExercises(history: ClientHistory): LoggedExercise[] {
  return loggedExercises(
    history.workouts.flatMap((workout) =>
      workout.logs
        .filter((log) => log.sets.length > 0)
        .map((log) => {
          const loads = log.sets.flatMap((set) => (set.result === 'success' && set.loadKg != null ? [set.loadKg] : []));
          return {
            exerciseId: log.exerciseId,
            name: log.exerciseName,
            category: log.category,
            loadOnBodyweight: log.loadOnBodyweight,
            gripType: log.gripType,
            fingerCount: log.fingerCount,
            edgeMm: log.edgeMm,
            date: workout.date,
            bestKg: loads.length > 0 ? Math.max(...loads) : null,
          };
        }),
    ),
  );
}

/** Effective sets the session was meant to have, from the targets copied into its logs. */
export function plannedSets(session: ClientSession): number {
  const sets = session.logs.reduce((sum, log) => sum + effectiveSets(plannedLog({ ...log, loadKg: null })), 0);
  return Math.round(sets * 10) / 10;
}

/** Sessions of the last 28 days without any effort: their load assumes one. */
export const assumedSessions = (history: ClientHistory, today: string): number =>
  history.sessions.filter(
    (session) => session.result && session.result.rpe == null && session.date > addDays(today, -28) && session.date <= today,
  ).length;

/** The previous time the same planned session (same program, same name) was done. */
export function previousSession(history: ClientHistory, session: ClientSession): ClientSession | null {
  if (!session.program) return null;
  return (
    doneSessions(history).find(
      (other) =>
        other.key !== session.key &&
        other.date < session.date &&
        other.result != null &&
        other.program?.id === session.program?.id &&
        other.title === session.title,
    ) ?? null
  );
}
