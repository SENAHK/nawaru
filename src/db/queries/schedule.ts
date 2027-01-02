import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, sql } from 'drizzle-orm';

import {
  countsAsDone,
  resolveLoad,
  sessionStatus,
  type SessionStatus,
} from '@/features/schedule/schedule';
import { setCount } from '@/features/timer/build-steps';
import type { TimerDosage } from '@/features/timer/types';
import { canFail } from '@/lib/can-fail';
import { addDays, mondayOf, today } from '@/lib/dates';
import { fullDosageSummary } from '@/lib/dosage-summary';

import { db, schema } from '../client';
import type { Category, EffortScale, FingerCount, GripType, Side } from '../enums';
import { requireAthlete } from './profile';

const { enrollment, exercise, exerciseLog, plannedSession, prescription, program, programPhase } = schema;
const { reference, scheduledSession, setLog, userProfile, workout } = schema;

type Reader = Pick<typeof db, 'select'>;

export type SessionItem = {
  key: string;
  /** Set once the workout exists. */
  exerciseLogId: string | null;
  /** Added by the athlete, not prescribed by a program: it can be removed. */
  added: boolean;
  exerciseId: string;
  name: string;
  category: Category;
  summary: string;
  loadLabel: string;
  note: string;
  isTest: boolean;
  /** `partial`: with failed sets, or fewer sets than planned. */
  state: 'todo' | 'done' | 'partial';
  /** Sets, rounds or slots done; null before the log, and for a free duration. */
  setsDone: number | null;
  dosage: TimerDosage;
  /** Load of the exercise in kg, null when there is none or it is unknown. */
  loadKg: number | null;
  loadOnBodyweight: boolean;
  edgeMm: number | null;
  effort: { scale: EffortScale; value: number } | null;
};

export type SessionSummary = {
  scheduledSessionId: string | null;
  workoutId: string | null;
  title: string;
  isTest: boolean;
  scheduledDate: string;
  performedOn: string | null;
  status: SessionStatus;
  /** Finished by hand (`workout.ended_at`), maybe with exercises left. */
  ended: boolean;
  program: { id: string; name: string; color: string | null; author: string; week: number; day: number; deload: boolean } | null;
  items: SessionItem[];
};

type GripKey = {
  gripType: GripType | null;
  fingerCount: FingerCount | null;
  side: Side | null;
  edgeMm: number | null;
  durationS: number | null;
};

/** Latest test result matching a grip / edge / duration combination, whatever the program. */
export function latestReferenceKg(reader: Reader, athleteId: string, key: GripKey): number | null {
  const same = <T>(column: Parameters<typeof eq>[0], value: T | null) =>
    value == null ? isNull(column) : eq(column, value);
  const [row] = reader
    .select({ valueKg: reference.valueKg })
    .from(reference)
    .where(
      and(
        eq(reference.athleteId, athleteId),
        isNull(reference.deletedAt),
        same(reference.gripType, key.gripType),
        same(reference.fingerCount, key.fingerCount),
        same(reference.edgeMm, key.edgeMm),
        same(reference.durationS, key.durationS),
      ),
    )
    .orderBy(desc(reference.measuredOn), desc(reference.createdAt))
    .limit(1)
    .all();
  return row?.valueKg ?? null;
}

/**
 * Best successful load of the last log of an exercise done with the same grip
 * and fingers (docs/data-model.md §9, pre-filling the log): loads of a pinch
 * and a half crimp have nothing in common. The edge only narrows the search
 * when the prescription names one; otherwise the edge picked last time counts.
 */
export function lastLoadKg(
  reader: Reader,
  athleteId: string,
  key: { exerciseId: string; gripType: GripType | null; fingerCount: FingerCount | null; edgeMm: number | null },
  excludeLogId?: string,
): number | null {
  const same = <T>(column: Parameters<typeof eq>[0], value: T | null) =>
    value == null ? isNull(column) : eq(column, value);
  const logs = reader
    .select({ id: exerciseLog.id })
    .from(exerciseLog)
    .innerJoin(workout, eq(workout.id, exerciseLog.workoutId))
    .where(
      and(
        eq(workout.athleteId, athleteId),
        isNull(workout.deletedAt),
        isNull(exerciseLog.deletedAt),
        eq(exerciseLog.exerciseId, key.exerciseId),
        same(exerciseLog.gripType, key.gripType),
        same(exerciseLog.fingerCount, key.fingerCount),
        key.edgeMm == null ? undefined : eq(exerciseLog.edgeMm, key.edgeMm),
      ),
    )
    .orderBy(desc(workout.performedOn), desc(exerciseLog.updatedAt))
    .limit(5)
    .all();

  for (const log of logs) {
    if (log.id === excludeLogId) continue;
    const [best] = reader
      .select({ loadKg: sql<number | null>`max(${setLog.loadKg})` })
      .from(setLog)
      .where(and(eq(setLog.exerciseLogId, log.id), isNull(setLog.deletedAt), eq(setLog.result, 'success')))
      .all();
    if (best?.loadKg != null) return best.loadKg;
  }
  return null;
}

/**
 * Edge of the last log of an exercise, to pre-fill a log whose prescription
 * names none: the same grip and fingers first, else any grip.
 */
export function lastEdgeMm(
  reader: Reader,
  athleteId: string,
  key: { exerciseId: string; gripType: GripType | null; fingerCount: FingerCount | null },
): number | null {
  const same = <T>(column: Parameters<typeof eq>[0], value: T | null) =>
    value == null ? isNull(column) : eq(column, value);
  const latest = (sameGrip: boolean) =>
    reader
      .select({ edgeMm: exerciseLog.edgeMm })
      .from(exerciseLog)
      .innerJoin(workout, eq(workout.id, exerciseLog.workoutId))
      .where(
        and(
          eq(workout.athleteId, athleteId),
          isNull(workout.deletedAt),
          isNull(exerciseLog.deletedAt),
          eq(exerciseLog.exerciseId, key.exerciseId),
          isNotNull(exerciseLog.edgeMm),
          sameGrip ? same(exerciseLog.gripType, key.gripType) : undefined,
          sameGrip ? same(exerciseLog.fingerCount, key.fingerCount) : undefined,
        ),
      )
      .orderBy(desc(workout.performedOn), desc(exerciseLog.updatedAt))
      .limit(1)
      .all()[0]?.edgeMm ?? null;
  return latest(true) ?? latest(false);
}

const dosageOf = (
  scheme: TimerDosage['scheme'],
  row: Omit<TimerDosage, 'scheme' | 'side'> & { side: Side | null },
): TimerDosage => ({
  scheme,
  side: row.side,
  sets: row.sets,
  reps: row.reps,
  durationS: row.durationS,
  onS: row.onS,
  offS: row.offS,
  restBetweenSetsS: row.restBetweenSetsS,
  rounds: row.rounds,
  itemsPerRound: row.itemsPerRound,
  slotDurationS: row.slotDurationS,
  totalDurationS: row.totalDurationS,
});

/** Items of a session that has no workout yet: straight from the prescriptions. */
function plannedItems(athleteId: string, plannedSessionIds: string[]): Map<string, SessionItem[]> {
  const items = new Map<string, SessionItem[]>();
  if (plannedSessionIds.length === 0) return items;
  const rows = db
    .select({ rx: prescription, exercise })
    .from(prescription)
    .innerJoin(exercise, eq(exercise.id, prescription.exerciseId))
    .where(and(inArray(prescription.plannedSessionId, plannedSessionIds), isNull(prescription.deletedAt)))
    .orderBy(asc(prescription.sort))
    .all();

  for (const { rx, exercise: target } of rows) {
    const referenceKg =
      rx.loadMode === 'percent_reference' ? latestReferenceKg(db, athleteId, rx) : null;
    const lastKg = rx.loadMode === 'none' ? lastLoadKg(db, athleteId, rx) : null;
    const load = resolveLoad(rx.loadMode, rx.loadValue, referenceKg, lastKg, target.loadOnBodyweight);
    const item: SessionItem = {
      key: rx.id,
      exerciseLogId: null,
      added: false,
      exerciseId: target.id,
      name: target.name,
      category: target.category,
      summary: fullDosageSummary(dosageOf(target.dosageScheme, rx), rx),
      loadLabel: load.label,
      note: rx.notes,
      isTest: rx.isTest,
      state: 'todo',
      setsDone: null,
      dosage: dosageOf(target.dosageScheme, rx),
      loadKg: load.kg,
      loadOnBodyweight: target.loadOnBodyweight,
      edgeMm: rx.edgeMm,
      effort: rx.targetEffort == null ? null : { scale: rx.effortScale, value: rx.targetEffort },
    };
    items.set(rx.plannedSessionId, [...(items.get(rx.plannedSessionId) ?? []), item]);
  }
  return items;
}

/** Items of an existing workout: its exercise logs, with what was done. */
function workoutItems(workoutIds: string[]): Map<string, SessionItem[]> {
  const items = new Map<string, SessionItem[]>();
  if (workoutIds.length === 0) return items;
  const rows = db
    .select({
      log: exerciseLog,
      exercise,
      note: prescription.notes,
      isTest: prescription.isTest,
      loadMode: prescription.loadMode,
      loadValue: prescription.loadValue,
      targetEffort: prescription.targetEffort,
      targetScale: prescription.effortScale,
      sets: sql<number>`count(${setLog.id})`,
      setsDone: sql<number>`count(distinct ${setLog.setIndex})`,
      fails: sql<number>`coalesce(sum(${setLog.result} = 'fail'), 0)`,
    })
    .from(exerciseLog)
    .innerJoin(exercise, eq(exercise.id, exerciseLog.exerciseId))
    .leftJoin(prescription, eq(prescription.id, exerciseLog.prescriptionId))
    .leftJoin(setLog, and(eq(setLog.exerciseLogId, exerciseLog.id), isNull(setLog.deletedAt)))
    .where(and(inArray(exerciseLog.workoutId, workoutIds), isNull(exerciseLog.deletedAt)))
    .groupBy(exerciseLog.id)
    .orderBy(asc(exerciseLog.sort))
    .all();

  for (const row of rows) {
    const { log } = row;
    const { dosageScheme: scheme, category } = row.exercise;
    const short = scheme !== 'free_duration' && row.setsDone < setCount(dosageOf(scheme, log));
    const failed = row.fails > 0 && canFail(scheme, category);
    const percent = row.loadMode === 'percent_reference' && row.loadValue != null;
    const load = resolveLoad(
      log.targetLoadKg == null ? 'none' : 'added',
      log.targetLoadKg,
      null,
      null,
      row.exercise.loadOnBodyweight,
    );
    const item: SessionItem = {
      key: log.id,
      exerciseLogId: log.id,
      added: log.prescriptionId == null,
      exerciseId: row.exercise.id,
      name: row.exercise.name,
      category: row.exercise.category,
      summary: fullDosageSummary(dosageOf(row.exercise.dosageScheme, log), log),
      loadLabel:
        percent && log.targetLoadKg != null
          ? `${load.label} (${row.loadValue}% ref)`
          : percent
            ? `${row.loadValue}% ref · no test yet`
            : load.label,
      note: row.note ?? '',
      isTest: row.isTest ?? false,
      state: row.sets === 0 ? 'todo' : failed || short ? 'partial' : 'done',
      setsDone: row.sets === 0 || scheme === 'free_duration' ? null : row.setsDone,
      dosage: dosageOf(row.exercise.dosageScheme, log),
      loadKg: log.targetLoadKg,
      loadOnBodyweight: row.exercise.loadOnBodyweight,
      edgeMm: log.edgeMm,
      effort: row.targetEffort == null || row.targetScale == null ? null : { scale: row.targetScale, value: row.targetEffort },
    };
    items.set(log.workoutId, [...(items.get(log.workoutId) ?? []), item]);
  }
  return items;
}

const progressOf = (items: SessionItem[], ended: boolean) => ({
  ended,
  loggedExercises: items.filter((item) => item.state !== 'todo').length,
  exercises: items.length,
});

/** Tells whether a week of a program is flagged as a deload. */
function deloadWeeks(programIds: string[]): (programId: string, week: number) => boolean {
  if (programIds.length === 0) return () => false;
  const phases = db
    .select()
    .from(programPhase)
    .where(and(inArray(programPhase.programId, programIds), eq(programPhase.isDeload, true), isNull(programPhase.deletedAt)))
    .all();
  return (programId, week) =>
    phases.some((phase) => phase.programId === programId && phase.startWeek <= week && week <= phase.endWeek);
}

type Filter = { from: string; to: string } | { scheduledSessionId: string };

/** Scheduled sessions of the athlete's enrollments, with their status and exercises. */
export function getScheduledSessions(filter: Filter): SessionSummary[] {
  const athlete = requireAthlete();
  const now = today();
  const range =
    'from' in filter
      ? and(gte(scheduledSession.scheduledDate, filter.from), lte(scheduledSession.scheduledDate, filter.to))
      : eq(scheduledSession.id, filter.scheduledSessionId);

  const rows = db
    .select({
      scheduled: scheduledSession,
      planned: plannedSession,
      enrollment,
      program: { id: program.id, name: program.name, ownerId: program.ownerId },
      author: userProfile.displayName,
      workout,
    })
    .from(scheduledSession)
    .innerJoin(enrollment, eq(enrollment.id, scheduledSession.enrollmentId))
    .innerJoin(plannedSession, eq(plannedSession.id, scheduledSession.plannedSessionId))
    .innerJoin(program, eq(program.id, enrollment.programId))
    .innerJoin(userProfile, eq(userProfile.id, program.ownerId))
    .leftJoin(workout, and(eq(workout.scheduledSessionId, scheduledSession.id), isNull(workout.deletedAt)))
    .where(and(eq(enrollment.athleteId, athlete.id), isNull(scheduledSession.deletedAt), range))
    .orderBy(asc(scheduledSession.scheduledDate), asc(program.name), asc(plannedSession.sort))
    .all()
    // A paused enrollment hides its unlogged sessions from the pause date on.
    .filter(
      (row) =>
        row.enrollment.status === 'active' ||
        row.workout != null ||
        (row.enrollment.status === 'paused' &&
          row.enrollment.pausedAt != null &&
          row.scheduled.scheduledDate < row.enrollment.pausedAt),
    );

  const planned = plannedItems(
    athlete.id,
    rows.filter((row) => !row.workout).map((row) => row.planned.id),
  );
  const logged = workoutItems(rows.flatMap((row) => (row.workout ? [row.workout.id] : [])));
  const isDeload = deloadWeeks([...new Set(rows.map((row) => row.program.id))]);

  return rows.map((row) => {
    const items = row.workout
      ? (logged.get(row.workout.id) ?? [])
      : (planned.get(row.planned.id) ?? []);
    return {
      scheduledSessionId: row.scheduled.id,
      workoutId: row.workout?.id ?? null,
      title: row.planned.name ?? 'Session',
      isTest: row.planned.isTest,
      scheduledDate: row.scheduled.scheduledDate,
      performedOn: row.workout?.performedOn ?? null,
      status: sessionStatus(
        row.scheduled.scheduledDate,
        now,
        row.workout && progressOf(items, row.workout.endedAt != null),
      ),
      ended: row.workout?.endedAt != null,
      program: {
        id: row.program.id,
        name: row.program.name,
        color: row.enrollment.color,
        author: row.program.ownerId === athlete.id ? 'you' : row.author,
        // The planned week, which stays right after a shift (dates no longer tell it).
        week: row.planned.weekIndex,
        day: row.planned.dayOfWeek,
        deload: isDeload(row.program.id, row.planned.weekIndex),
      },
      items,
    };
  });
}

/** Free sessions (no scheduled session) in a date range, or one by id. */
export function getFreeWorkouts(filter: { from: string; to: string } | { workoutId: string }): SessionSummary[] {
  const athlete = requireAthlete();
  const now = today();
  const rows = db
    .select()
    .from(workout)
    .where(
      and(
        eq(workout.athleteId, athlete.id),
        isNull(workout.scheduledSessionId),
        isNull(workout.deletedAt),
        'from' in filter
          ? and(gte(workout.performedOn, filter.from), lte(workout.performedOn, filter.to))
          : eq(workout.id, filter.workoutId),
      ),
    )
    .all();
  const logged = workoutItems(rows.map((row) => row.id));

  return rows.map((row) => {
    const items = logged.get(row.id) ?? [];
    return {
      scheduledSessionId: null,
      workoutId: row.id,
      title: 'Free session',
      isTest: false,
      scheduledDate: row.performedOn,
      performedOn: row.performedOn,
      status: sessionStatus(row.performedOn, now, progressOf(items, row.endedAt != null)),
      ended: row.endedAt != null,
      program: null,
      items,
    };
  });
}

export type TodayData = {
  sessions: SessionSummary[];
  freeSessions: SessionSummary[];
  missed: SessionSummary[];
  next: SessionSummary | null;
  hasActiveProgram: boolean;
  week: { done: number; planned: number };
  lastReference: (typeof reference.$inferSelect) | null;
};

const MISSED_WINDOW_DAYS = 7;
const NEXT_WINDOW_DAYS = 60;

export function getTodayData(date: string): TodayData {
  const athlete = requireAthlete();
  const monday = mondayOf(date);
  const weekSessions = getScheduledSessions({ from: monday, to: addDays(monday, 6) });
  const recent = getScheduledSessions({ from: addDays(date, -MISSED_WINDOW_DAYS), to: addDays(date, -1) });
  const upcoming = getScheduledSessions({ from: addDays(date, 1), to: addDays(date, NEXT_WINDOW_DAYS) });

  const [active] = db
    .select({ id: enrollment.id })
    .from(enrollment)
    .where(and(eq(enrollment.athleteId, athlete.id), inArray(enrollment.status, ['active', 'paused'])))
    .limit(1)
    .all();
  const [lastReference] = db
    .select()
    .from(reference)
    .where(and(eq(reference.athleteId, athlete.id), isNull(reference.deletedAt)))
    .orderBy(desc(reference.measuredOn), desc(reference.createdAt))
    .limit(1)
    .all();

  return {
    sessions: weekSessions.filter((session) => session.scheduledDate === date),
    freeSessions: getFreeWorkouts({ from: date, to: date }),
    missed: recent.filter((session) => session.status === 'missed').reverse(),
    next: upcoming.find((session) => session.status === 'planned') ?? null,
    hasActiveProgram: active != null,
    week: {
      done: weekSessions.filter((session) => countsAsDone(session, date)).length,
      planned: weekSessions.length,
    },
    lastReference: lastReference ?? null,
  };
}

/** Makes sure a workout (with one exercise log per prescription) exists for a scheduled session. */
export function ensureWorkout(scheduledSessionId: string): string {
  const athlete = requireAthlete();
  return db.transaction((tx) => {
    const [existing] = tx
      .select()
      .from(workout)
      .where(and(eq(workout.scheduledSessionId, scheduledSessionId), isNull(workout.deletedAt)))
      .limit(1)
      .all();
    if (existing) return existing.id;

    const [scheduled] = tx
      .select()
      .from(scheduledSession)
      .where(eq(scheduledSession.id, scheduledSessionId))
      .limit(1)
      .all();
    if (!scheduled) throw new Error(`Unknown scheduled session ${scheduledSessionId}`);

    const [created] = tx
      .insert(workout)
      .values({
        athleteId: athlete.id,
        scheduledSessionId,
        performedOn: today(),
      })
      .returning({ id: workout.id })
      .all();

    const prescriptions = tx
      .select()
      .from(prescription)
      .where(and(eq(prescription.plannedSessionId, scheduled.plannedSessionId), isNull(prescription.deletedAt)))
      .orderBy(asc(prescription.sort))
      .all();

    if (prescriptions.length > 0) {
      tx.insert(exerciseLog)
        .values(
          prescriptions.map((rx, sort) => {
            const referenceKg =
              rx.loadMode === 'percent_reference' ? latestReferenceKg(tx, athlete.id, rx) : null;
            const lastKg = rx.loadMode === 'none' ? lastLoadKg(tx, athlete.id, rx) : null;
            return {
              workoutId: created.id,
              exerciseId: rx.exerciseId,
              prescriptionId: rx.id,
              sort,
              sets: rx.sets,
              reps: rx.reps,
              durationS: rx.durationS,
              onS: rx.onS,
              offS: rx.offS,
              restBetweenSetsS: rx.restBetweenSetsS,
              rounds: rx.rounds,
              itemsPerRound: rx.itemsPerRound,
              slotDurationS: rx.slotDurationS,
              totalDurationS: rx.totalDurationS,
              targetLoadKg: resolveLoad(rx.loadMode, rx.loadValue, referenceKg, lastKg).kg,
              gripType: rx.gripType,
              fingerCount: rx.fingerCount,
              side: rx.side,
              edgeMm: rx.edgeMm ?? lastEdgeMm(tx, athlete.id, rx),
              supportLabel: rx.supportLabel,
              effortScale: rx.effortScale,
            };
          }),
        )
        .run();
    }
    return created.id;
  });
}

/** The exercise log created in a workout for a given prescription. */
export function findExerciseLog(workoutId: string, prescriptionId: string): string | null {
  const [row] = db
    .select({ id: exerciseLog.id })
    .from(exerciseLog)
    .where(
      and(
        eq(exerciseLog.workoutId, workoutId),
        eq(exerciseLog.prescriptionId, prescriptionId),
        isNull(exerciseLog.deletedAt),
      ),
    )
    .limit(1)
    .all();
  return row?.id ?? null;
}

/** Whether every exercise of the planned session of this log is logged; a free session has no end. */
export function isSessionComplete(exerciseLogId: string): boolean {
  const [log] = db
    .select({ workoutId: exerciseLog.workoutId })
    .from(exerciseLog)
    .innerJoin(workout, eq(workout.id, exerciseLog.workoutId))
    .where(and(eq(exerciseLog.id, exerciseLogId), isNotNull(workout.scheduledSessionId)))
    .limit(1)
    .all();
  const items = log ? (workoutItems([log.workoutId]).get(log.workoutId) ?? []) : [];
  return items.length > 0 && items.every((item) => item.state !== 'todo');
}

/**
 * Finishes a session with exercises left: it counts as done in the program,
 * and what was not done stays "To do". `reopenWorkout` undoes it.
 */
export function finishWorkout(workoutId: string): void {
  db.update(workout).set({ endedAt: Date.now() }).where(eq(workout.id, workoutId)).run();
}

export function reopenWorkout(workoutId: string): void {
  db.update(workout).set({ endedAt: null }).where(eq(workout.id, workoutId)).run();
}

/** The session a workout fulfils, or the free session it is. */
export function getSessionOfWorkout(workoutId: string): SessionSummary | null {
  const [row] = db
    .select({ scheduledSessionId: workout.scheduledSessionId })
    .from(workout)
    .where(eq(workout.id, workoutId))
    .limit(1)
    .all();
  if (!row) return null;
  const { scheduledSessionId } = row;
  return (scheduledSessionId ? getScheduledSessions({ scheduledSessionId }) : getFreeWorkouts({ workoutId }))[0] ?? null;
}

/** The next session planned in a program after a date. */
export function nextSessionDate(programId: string, date: string): string | null {
  const upcoming = getScheduledSessions({ from: addDays(date, 1), to: addDays(date, NEXT_WINDOW_DAYS) });
  return upcoming.find((session) => session.program?.id === programId && session.status === 'planned')?.scheduledDate ?? null;
}

/** Changes the date a workout was performed on (the session keeps its planned date). */
export function setPerformedOn(workoutId: string, date: string): void {
  db.update(workout).set({ performedOn: date }).where(eq(workout.id, workoutId)).run();
}

/**
 * "Delete log": soft-deletes the workout, its exercise logs and sets, and the
 * references they produced. The session goes back to planned or missed.
 */
export function deleteWorkout(workoutId: string): void {
  const now = Date.now();
  db.transaction((tx) => {
    const logIds = tx
      .select({ id: exerciseLog.id })
      .from(exerciseLog)
      .where(eq(exerciseLog.workoutId, workoutId))
      .all()
      .map((log) => log.id);
    if (logIds.length > 0) {
      const setIds = tx
        .select({ id: setLog.id })
        .from(setLog)
        .where(inArray(setLog.exerciseLogId, logIds))
        .all()
        .map((set) => set.id);
      if (setIds.length > 0) {
        tx.update(reference)
          .set({ deletedAt: now })
          .where(and(inArray(reference.sourceSetLogId, setIds), isNull(reference.deletedAt)))
          .run();
      }
      tx.update(setLog)
        .set({ deletedAt: now })
        .where(and(inArray(setLog.exerciseLogId, logIds), isNull(setLog.deletedAt)))
        .run();
      tx.update(exerciseLog)
        .set({ deletedAt: now })
        .where(and(eq(exerciseLog.workoutId, workoutId), isNull(exerciseLog.deletedAt)))
        .run();
    }
    // The unique link to the scheduled session is released so it can be logged again.
    tx.update(workout)
      .set({ deletedAt: now, scheduledSessionId: null })
      .where(eq(workout.id, workoutId))
      .run();
  });
}

/** Planned sessions and free workouts between two dates, for the calendar. */
export function getCalendarSessions(from: string, to: string): SessionSummary[] {
  return [...getScheduledSessions({ from, to }), ...getFreeWorkouts({ from, to })];
}
