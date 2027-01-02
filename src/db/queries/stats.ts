// Training statistics, global and per program (docs/screens.md S12, S8b).
// Reads the logs; the calculations live in src/features/stats/metrics.ts.

import { and, asc, count, eq, gte, inArray, isNotNull, isNull, lte } from 'drizzle-orm';

import { comboKey, formatCombo } from '@/features/progress/stats';
import { programWeekOf, sessionStatus, type SessionStatus } from '@/features/schedule/schedule';
import {
  calendarWeeks,
  failures,
  familyTotals,
  gripVolume,
  loadRatio,
  muscleVolume,
  plannedLog,
  planVsDone,
  programWeeks,
  referenceChanges,
  type FailureRow,
  type FamilyTotals,
  type LoadRatio,
  type PlanVsDone,
  type ReferenceChange,
  type Share,
  type StatLog,
  type StatMuscle,
  type StatSet,
  type StatWorkout,
  type WeekStats,
} from '@/features/stats/metrics';
import { buildPyramid, climbsOfLog, type Pyramid } from '@/features/stats/pyramid';
import { addDays, mondayOf } from '@/lib/dates';
import type { BoulderGradeSystem } from '@/lib/grades';

import { db, schema } from '../client';
import type { BodyRegion, EnrollmentStatus } from '../enums';
import { requireAthlete } from './profile';

const {
  enrollment,
  exercise,
  exerciseLog,
  exerciseMuscle,
  muscle,
  plannedSession,
  prescription,
  program,
  programPhase,
  reference,
  scheduledSession,
  setLog,
  workout,
} = schema;

/** Muscles worked by each exercise of the library. */
export function musclesByExercise(): Map<string, StatMuscle[]> {
  const rows = db
    .select({
      exerciseId: exerciseMuscle.exerciseId,
      id: muscle.id,
      name: muscle.name,
      region: muscle.bodyRegion,
      role: exerciseMuscle.role,
    })
    .from(exerciseMuscle)
    .innerJoin(muscle, eq(muscle.id, exerciseMuscle.muscleId))
    .where(and(isNull(exerciseMuscle.deletedAt), isNull(muscle.deletedAt)))
    .all();
  const map = new Map<string, StatMuscle[]>();
  for (const { exerciseId, ...item } of rows) map.set(exerciseId, [...(map.get(exerciseId) ?? []), item]);
  return map;
}

type WorkoutFilter = { from: string; to: string } | { ids: string[] };

/** Workouts of the athlete with their logs and sets, oldest first. */
function loadWorkouts(athleteId: string, filter: WorkoutFilter): StatWorkout[] {
  if ('ids' in filter && filter.ids.length === 0) return [];
  const rows = db
    .select({ workout, week: plannedSession.weekIndex })
    .from(workout)
    .leftJoin(scheduledSession, eq(scheduledSession.id, workout.scheduledSessionId))
    .leftJoin(plannedSession, eq(plannedSession.id, scheduledSession.plannedSessionId))
    .where(
      and(
        eq(workout.athleteId, athleteId),
        isNull(workout.deletedAt),
        'ids' in filter
          ? inArray(workout.id, filter.ids)
          : and(gte(workout.performedOn, filter.from), lte(workout.performedOn, filter.to)),
      ),
    )
    .orderBy(asc(workout.performedOn))
    .all();
  if (rows.length === 0) return [];

  const logs = db
    .select({ log: exerciseLog, exercise })
    .from(exerciseLog)
    .innerJoin(exercise, eq(exercise.id, exerciseLog.exerciseId))
    .where(
      and(
        inArray(
          exerciseLog.workoutId,
          rows.map((row) => row.workout.id),
        ),
        isNull(exerciseLog.deletedAt),
      ),
    )
    .orderBy(asc(exerciseLog.sort))
    .all();
  const sets = logs.length
    ? db
        .select()
        .from(setLog)
        .where(
          and(
            inArray(
              setLog.exerciseLogId,
              logs.map((row) => row.log.id),
            ),
            isNull(setLog.deletedAt),
          ),
        )
        .orderBy(asc(setLog.setIndex))
        .all()
    : [];

  const setsByLog = new Map<string, StatSet[]>();
  for (const set of sets) setsByLog.set(set.exerciseLogId, [...(setsByLog.get(set.exerciseLogId) ?? []), set]);
  const muscles = musclesByExercise();
  const logsByWorkout = new Map<string, StatLog[]>();
  for (const { log, exercise: item } of logs) {
    const statLog: StatLog = {
      id: log.id,
      exerciseId: item.id,
      exerciseName: item.name,
      category: item.category,
      scheme: item.dosageScheme,
      loadOnBodyweight: item.loadOnBodyweight,
      muscles: muscles.get(item.id) ?? [],
      gripType: log.gripType,
      fingerCount: log.fingerCount,
      side: log.side,
      dosage: log,
      targetLoadKg: log.targetLoadKg,
      effortScale: log.effortScale,
      effortValue: log.effortValue,
      sets: setsByLog.get(log.id) ?? [],
    };
    logsByWorkout.set(log.workoutId, [...(logsByWorkout.get(log.workoutId) ?? []), statLog]);
  }

  return rows.map(({ workout: row, week }) => ({
    id: row.id,
    date: row.performedOn,
    week: week ?? null,
    logs: logsByWorkout.get(row.id) ?? [],
  }));
}

/** Day of the first workout with a set logged, for the load ratio. */
function firstWorkoutDate(athleteId: string): string | null {
  const [row] = db
    .select({ date: workout.performedOn })
    .from(setLog)
    .innerJoin(exerciseLog, eq(exerciseLog.id, setLog.exerciseLogId))
    .innerJoin(workout, eq(workout.id, exerciseLog.workoutId))
    .where(
      and(
        eq(workout.athleteId, athleteId),
        isNull(workout.deletedAt),
        isNull(exerciseLog.deletedAt),
        isNull(setLog.deletedAt),
      ),
    )
    .orderBy(asc(workout.performedOn))
    .limit(1)
    .all();
  return row?.date ?? null;
}

export type Distribution = {
  totals: FamilyTotals;
  muscles: (Share & { region: BodyRegion })[];
  grips: { grips: Share[]; fingers: Share[] };
  failures: { rate: number | null; fails: number; total: number; exercises: FailureRow[] };
};

function distribution(workouts: StatWorkout[], bodyweightKg: number | null): Distribution {
  return {
    totals: familyTotals(workouts, bodyweightKg),
    muscles: muscleVolume(workouts),
    grips: gripVolume(workouts),
    failures: failures(workouts),
  };
}

export type GlobalStats = Distribution & {
  weeks: WeekStats[];
  ratio: LoadRatio;
  bodyweightKg: number | null;
  gradeSystem: BoulderGradeSystem;
  hasData: boolean;
  /** Weeks the totals cover, to give weekly averages: 8, or fewer for a recent start. */
  elapsedWeeks: number;
};

export const GLOBAL_WEEKS = 8;

/** Every workout of the last 8 weeks (docs/screens.md S12, "Training"). */
export function getGlobalStats(today: string): GlobalStats {
  const athlete = requireAthlete();
  const from = addDays(mondayOf(today), -(GLOBAL_WEEKS - 1) * 7);
  const workouts = loadWorkouts(athlete.id, { from, to: today });
  const first = firstWorkoutDate(athlete.id);
  const sinceFirst = first ? programWeekOf(mondayOf(first), today) : GLOBAL_WEEKS;
  return {
    ...distribution(workouts, athlete.bodyweightKg),
    weeks: calendarWeeks(workouts, today, GLOBAL_WEEKS),
    ratio: loadRatio(workouts, today, first),
    elapsedWeeks: Math.max(1, Math.min(GLOBAL_WEEKS, sinceFirst)),
    bodyweightKg: athlete.bodyweightKg,
    gradeSystem: athlete.boulderGradeSystem,
    hasData: workouts.some((item) => item.logs.some((log) => log.sets.length > 0)),
  };
}

// ---------------------------------------------------------------------------
// One program

export type ProgramPhase = { name: string; startWeek: number; endWeek: number; isTest: boolean; isDeload: boolean };

/** Phases of a program, in order. */
export function getProgramPhases(programId: string): ProgramPhase[] {
  return db
    .select({
      name: programPhase.name,
      startWeek: programPhase.startWeek,
      endWeek: programPhase.endWeek,
      isTest: programPhase.isTest,
      isDeload: programPhase.isDeload,
    })
    .from(programPhase)
    .where(and(eq(programPhase.programId, programId), isNull(programPhase.deletedAt)))
    .orderBy(asc(programPhase.startWeek), asc(programPhase.sort))
    .all()
    .map((phase) => ({ ...phase, isDeload: phase.isDeload ?? false }));
}

export type ProgramEnrollment = { id: string; startDate: string; status: EnrollmentStatus; color: string | null };

export type ProgramStatsHeader = {
  name: string;
  totalWeeks: number;
  phases: ProgramPhase[];
  /** Newest first. */
  enrollments: ProgramEnrollment[];
};

export function getProgramStatsHeader(programId: string): ProgramStatsHeader | null {
  const athlete = requireAthlete();
  const [row] = db.select().from(program).where(eq(program.id, programId)).limit(1).all();
  if (!row) return null;
  const phases = getProgramPhases(programId);
  const enrollments = db
    .select({ id: enrollment.id, startDate: enrollment.startDate, status: enrollment.status, color: enrollment.color })
    .from(enrollment)
    .where(
      and(eq(enrollment.programId, programId), eq(enrollment.athleteId, athlete.id), isNull(enrollment.deletedAt)),
    )
    .all()
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  return { name: row.name, totalWeeks: Math.max(1, Math.ceil(row.durationDays / 7)), phases, enrollments };
}

/** Prescriptions of a program as planned logs, by planned session. */
function plannedLogs(programId: string) {
  const muscles = musclesByExercise();
  const rows = db
    .select({ prescription, exercise, week: plannedSession.weekIndex })
    .from(prescription)
    .innerJoin(plannedSession, eq(plannedSession.id, prescription.plannedSessionId))
    .innerJoin(exercise, eq(exercise.id, prescription.exerciseId))
    .where(
      and(eq(plannedSession.programId, programId), isNull(plannedSession.deletedAt), isNull(prescription.deletedAt)),
    )
    .orderBy(asc(prescription.sort))
    .all();
  const bySession = new Map<string, StatLog[]>();
  const weekOf = new Map<string, number>();
  for (const { prescription: item, exercise: ex, week } of rows) {
    const log = plannedLog({
      id: item.id,
      exerciseId: ex.id,
      exerciseName: ex.name,
      category: ex.category,
      scheme: ex.dosageScheme,
      loadOnBodyweight: ex.loadOnBodyweight,
      muscles: muscles.get(ex.id) ?? [],
      gripType: item.gripType,
      fingerCount: item.fingerCount,
      side: item.side,
      dosage: item,
      effortScale: item.effortScale,
      loadKg:
        item.loadMode === 'absolute' || item.loadMode === 'added'
          ? item.loadValue
          : item.loadMode === 'assisted' && item.loadValue != null
            ? -item.loadValue
            : null,
    });
    bySession.set(item.plannedSessionId, [...(bySession.get(item.plannedSessionId) ?? []), log]);
    weekOf.set(item.plannedSessionId, week);
  }
  const sessions: StatWorkout[] = [...bySession.entries()].map(([id, logs]) => ({
    id,
    date: '',
    week: weekOf.get(id) ?? null,
    logs,
  }));
  return { bySession, sessions };
}

type EnrollmentSession = {
  status: SessionStatus;
  date: string;
  workoutId: string | null;
  plannedSessionId: string;
};

/** Sessions of an enrollment, with the same visibility rules as the calendar for a pause. */
function enrollmentSessions(enrollmentId: string, today: string): EnrollmentSession[] {
  const [row] = db.select().from(enrollment).where(eq(enrollment.id, enrollmentId)).limit(1).all();
  if (!row) return [];
  const sessions = db
    .select({ scheduled: scheduledSession, workout })
    .from(scheduledSession)
    .leftJoin(workout, and(eq(workout.scheduledSessionId, scheduledSession.id), isNull(workout.deletedAt)))
    .where(and(eq(scheduledSession.enrollmentId, enrollmentId), isNull(scheduledSession.deletedAt)))
    .orderBy(asc(scheduledSession.scheduledDate))
    .all()
    .filter(
      (item) =>
        item.workout != null ||
        row.status !== 'paused' ||
        (row.pausedAt != null && item.scheduled.scheduledDate < row.pausedAt),
    );
  const workoutIds = sessions.flatMap((item) => (item.workout ? [item.workout.id] : []));
  const exercises = workoutIds.length
    ? db
        .select({ workoutId: exerciseLog.workoutId, sets: count(setLog.id) })
        .from(exerciseLog)
        .leftJoin(setLog, and(eq(setLog.exerciseLogId, exerciseLog.id), isNull(setLog.deletedAt)))
        .where(and(inArray(exerciseLog.workoutId, workoutIds), isNull(exerciseLog.deletedAt)))
        .groupBy(exerciseLog.id)
        .all()
    : [];
  return sessions.map((item) => ({
    date: item.scheduled.scheduledDate,
    plannedSessionId: item.scheduled.plannedSessionId,
    workoutId: item.workout?.id ?? null,
    status: sessionStatus(
      item.scheduled.scheduledDate,
      today,
      item.workout && {
        exercises: exercises.filter((log) => log.workoutId === item.workout?.id).length,
        loggedExercises: exercises.filter((log) => log.workoutId === item.workout?.id && log.sets > 0).length,
        ended: item.workout.endedAt != null,
      },
    ),
  }));
}

/** Test results of the athlete, with a label of their combination. */
function referencePoints(athleteId: string) {
  return db
    .select({ ref: reference, name: exercise.name })
    .from(reference)
    .innerJoin(exercise, eq(exercise.id, reference.exerciseId))
    .where(and(eq(reference.athleteId, athleteId), isNull(reference.deletedAt)))
    .all()
    .map(({ ref, name }) => ({
      exerciseId: ref.exerciseId,
      exerciseName: name,
      key: `${ref.exerciseId}|${ref.side ?? '-'}|${comboKey(ref)}`,
      label: formatCombo(ref),
      measuredOn: ref.measuredOn,
      valueKg: ref.valueKg,
    }));
}

export type ProgramStats = Distribution & {
  /** Null for a program never followed: the figures are the planned ones. */
  enrollment: (ProgramEnrollment & { endDate: string }) | null;
  planVsDone: PlanVsDone | null;
  weeks: WeekStats[];
  /** Weeks of the program behind (all of them for a plan), to give weekly averages. */
  elapsedWeeks: number;
  references: ReferenceChange[];
  bodyweightKg: number | null;
  gradeSystem: BoulderGradeSystem;
};

/**
 * Stats of one following of a program (docs/screens.md S8b): what was done
 * against what was planned. Without an enrollment, what the program plans.
 */
export function getProgramStats(programId: string, enrollmentId: string | null, today: string): ProgramStats | null {
  const athlete = requireAthlete();
  const header = getProgramStatsHeader(programId);
  if (!header) return null;
  const planned = plannedLogs(programId);
  const followed = header.enrollments.find((item) => item.id === enrollmentId) ?? null;

  if (!followed) {
    return {
      ...distribution(planned.sessions, athlete.bodyweightKg),
      enrollment: null,
      planVsDone: null,
      weeks: programWeeks([], planned.sessions, header.totalWeeks, 'planned'),
      elapsedWeeks: header.totalWeeks,
      references: [],
      bodyweightKg: athlete.bodyweightKg,
      gradeSystem: athlete.boulderGradeSystem,
    };
  }

  const sessions = enrollmentSessions(followed.id, today);
  const workouts = loadWorkouts(athlete.id, {
    ids: sessions.flatMap((item) => (item.workoutId ? [item.workoutId] : [])),
  });
  const lastDate = sessions.at(-1)?.date ?? followed.startDate;
  const endDate = lastDate < today ? lastDate : today;
  return {
    ...distribution(workouts, athlete.bodyweightKg),
    enrollment: { ...followed, endDate: lastDate },
    planVsDone: planVsDone(sessions, workouts, planned.bySession, today),
    weeks: programWeeks(workouts, planned.sessions, header.totalWeeks, 'done'),
    elapsedWeeks: Math.max(1, Math.min(header.totalWeeks, programWeekOf(followed.startDate, endDate))),
    // Up to two weeks after the end, for a retest just after the program.
    references: referenceChanges(referencePoints(athlete.id), followed.startDate, addDays(endDate, 14)),
    bodyweightKg: athlete.bodyweightKg,
    gradeSystem: athlete.boulderGradeSystem,
  };
}

// ---------------------------------------------------------------------------
// Boulder pyramid

export type PyramidPeriod = '3m' | '12m';

const periodDays: Record<PyramidPeriod, number> = { '3m': 91, '12m': 365 };

export type PyramidData = { pyramid: Pyramid | null; gradeSystem: BoulderGradeSystem };

/** Pyramid of the boulders logged with a grade over the period (docs/screens.md S12, "Pyramid"). */
export function getPyramid(today: string, period: PyramidPeriod): PyramidData {
  const athlete = requireAthlete();
  const rows = db
    .select({
      logId: exerciseLog.id,
      scheme: exercise.dosageScheme,
      offS: exerciseLog.offS,
      setIndex: setLog.setIndex,
      roundIndex: setLog.roundIndex,
      itemIndex: setLog.itemIndex,
      grade: setLog.grade,
      result: setLog.result,
    })
    .from(setLog)
    .innerJoin(exerciseLog, eq(exerciseLog.id, setLog.exerciseLogId))
    .innerJoin(exercise, eq(exercise.id, exerciseLog.exerciseId))
    .innerJoin(workout, eq(workout.id, exerciseLog.workoutId))
    .where(
      and(
        eq(workout.athleteId, athlete.id),
        isNull(workout.deletedAt),
        isNull(exerciseLog.deletedAt),
        isNull(setLog.deletedAt),
        isNotNull(setLog.grade),
        gte(workout.performedOn, addDays(today, -periodDays[period])),
        lte(workout.performedOn, today),
      ),
    )
    .all();

  const byLog = new Map<string, typeof rows>();
  for (const row of rows) byLog.set(row.logId, [...(byLog.get(row.logId) ?? []), row]);
  const climbs = [...byLog.values()].flatMap((sets) => climbsOfLog(sets[0].scheme, sets[0].offS, sets));
  return { pyramid: buildPyramid(climbs, athlete.boulderGradeSystem), gradeSystem: athlete.boulderGradeSystem };
}

/** One workout with its logs and sets, for the end of a session. */
export function getStatWorkout(workoutId: string): StatWorkout | null {
  return loadWorkouts(requireAthlete().id, { ids: [workoutId] })[0] ?? null;
}
