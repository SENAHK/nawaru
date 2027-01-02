// Progress screen queries (docs/screens.md S12).

import { and, asc, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';

import {
  bestPerDay,
  comboKey,
  formatGripSetup,
  gripSetupKey,
  hangCombos,
  loggedExercises,
  personalRecordId,
  type HangCombo,
  type HangOverview,
  type HangSeries,
  type LoggedExercise,
} from '@/features/progress/stats';
import { setsDoneLabel } from '@/features/timer/labels';
import type { TimerDosage } from '@/features/timer/types';
import { canFail } from '@/lib/can-fail';
import { addDays, mondayOf } from '@/lib/dates';
import { dosageSummary } from '@/lib/dosage-summary';

import { db, schema } from '../client';
import { requireAthlete } from './profile';
import { getScheduledSessions } from './schedule';

const { exercise, exerciseLog, reference, setLog, workout } = schema;

const same = <T>(column: Parameters<typeof eq>[0], value: T | null) =>
  value == null ? isNull(column) : eq(column, value);

/**
 * Successful loaded sets of isometric hangboard exercises: the raw material of
 * the max hang chart. Lifts off the floor (finger lifts) are not hangs.
 */
function hangSets(athleteId: string) {
  return db
    .select({
      date: workout.performedOn,
      kg: setLog.loadKg,
      gripType: exerciseLog.gripType,
      fingerCount: exerciseLog.fingerCount,
      edgeMm: exerciseLog.edgeMm,
      durationS: exerciseLog.durationS,
    })
    .from(setLog)
    .innerJoin(exerciseLog, eq(exerciseLog.id, setLog.exerciseLogId))
    .innerJoin(exercise, eq(exercise.id, exerciseLog.exerciseId))
    .innerJoin(workout, eq(workout.id, exerciseLog.workoutId))
    .where(
      and(
        eq(workout.athleteId, athleteId),
        isNull(workout.deletedAt),
        isNull(exerciseLog.deletedAt),
        isNull(setLog.deletedAt),
        eq(exercise.dosageScheme, 'isometric'),
        sql`exists (select 1 from exercise_equipment ee join equipment e on e.id = ee.equipment_id
          where ee.exercise_id = ${exercise.id} and e.slug = 'hangboard')`,
        eq(setLog.result, 'success'),
        isNotNull(setLog.loadKg),
      ),
    )
    .all();
}

export function getHangOverview(): HangOverview {
  const athlete = requireAthlete();
  return { combos: hangCombos(hangSets(athlete.id)), bodyweightKg: athlete.bodyweightKg };
}

/** Best set per day for one combination, and the test references of that combination. */
export function getHangSeries(combo: HangCombo): HangSeries {
  const athlete = requireAthlete();
  const key = comboKey(combo);
  const sets = hangSets(athlete.id)
    .filter((set) => comboKey(set) === key)
    .map((set) => ({ date: set.date, kg: set.kg ?? 0 }));

  const references = db
    .select({ date: reference.measuredOn, kg: reference.valueKg })
    .from(reference)
    .where(
      and(
        eq(reference.athleteId, athlete.id),
        isNull(reference.deletedAt),
        same(reference.gripType, combo.gripType),
        same(reference.fingerCount, combo.fingerCount),
        same(reference.edgeMm, combo.edgeMm),
        same(reference.durationS, combo.durationS),
      ),
    )
    .orderBy(asc(reference.measuredOn))
    .all();

  return { points: bestPerDay(sets), references };
}

export type HistoryEntry = {
  id: string;
  date: string;
  summary: string;
  sets: number;
  /** "4 sets", "3 of 4 sets". */
  setsLabel: string;
  fails: number;
  bestKg: number | null;
  loadOnBodyweight: boolean;
  /** Grip × finger count × edge: logs on different grips are not compared. */
  gripKey: string;
  /** "4F HC · 20 mm", null without a grip. */
  gripLabel: string | null;
  /** Heaviest load ever on this grip. */
  pr: boolean;
};

/** Every log of an exercise, newest first, with the record of each grip flagged. */
export function getExerciseHistory(exerciseId: string): HistoryEntry[] {
  const athlete = requireAthlete();
  const rows = db
    .select({
      log: exerciseLog,
      scheme: exercise.dosageScheme,
      category: exercise.category,
      loadOnBodyweight: exercise.loadOnBodyweight,
      date: workout.performedOn,
      // Left and right, or the climbs of a round, count once.
      sets: sql<number>`count(distinct ${setLog.setIndex})`,
      fails: sql<number>`coalesce(sum(${setLog.result} = 'fail'), 0)`,
      bestKg: sql<number | null>`max(case when ${setLog.result} = 'success' then ${setLog.loadKg} end)`,
    })
    .from(exerciseLog)
    .innerJoin(exercise, eq(exercise.id, exerciseLog.exerciseId))
    .innerJoin(workout, eq(workout.id, exerciseLog.workoutId))
    .leftJoin(setLog, and(eq(setLog.exerciseLogId, exerciseLog.id), isNull(setLog.deletedAt)))
    .where(
      and(
        eq(exerciseLog.exerciseId, exerciseId),
        eq(workout.athleteId, athlete.id),
        isNull(workout.deletedAt),
        isNull(exerciseLog.deletedAt),
      ),
    )
    .groupBy(exerciseLog.id)
    .orderBy(desc(workout.performedOn), desc(exerciseLog.createdAt))
    .all()
    // Only logs with something done in them.
    .filter((row) => row.sets > 0);

  const entries = rows.map((row) => {
    const dosage: TimerDosage = { ...row.log, scheme: row.scheme };
    return {
      id: row.log.id,
      date: row.date,
      summary: dosageSummary(dosage),
      sets: row.sets,
      setsLabel: setsDoneLabel(row.sets, dosage),
      fails: canFail(row.scheme, row.category) ? row.fails : 0,
      bestKg: row.bestKg,
      loadOnBodyweight: row.loadOnBodyweight,
      gripKey: gripSetupKey(row.log),
      gripLabel: formatGripSetup(row.log),
      pr: false,
    };
  });
  const records = new Set(
    [...new Set(entries.map((entry) => entry.gripKey))].map((key) =>
      personalRecordId(entries.filter((entry) => entry.gripKey === key)),
    ),
  );
  return entries.map((entry) => ({ ...entry, pr: records.has(entry.id) }));
}

/** The exercise logged most recently, to show a history by default. */
export function getLastLoggedExercise(): { id: string; name: string } | null {
  const athlete = requireAthlete();
  const [row] = db
    .select({ id: exercise.id, name: exercise.name })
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
      ),
    )
    .orderBy(desc(workout.performedOn), desc(setLog.createdAt))
    .limit(1)
    .all();
  return row ?? null;
}

export function getExerciseName(exerciseId: string): string | null {
  return db.select({ name: exercise.name }).from(exercise).where(eq(exercise.id, exerciseId)).all()[0]?.name ?? null;
}

/** Scheduled sessions of the last 8 weeks, for the consistency bars. */
export function getConsistencySessions(today: string) {
  const from = addDays(mondayOf(today), -7 * 7);
  return getScheduledSessions({ from, to: addDays(mondayOf(today), 6) }).map((session) => ({
    scheduledDate: session.scheduledDate,
    status: session.status,
  }));
}

/** Every exercise logged with at least one set, most recently logged first. */
export function getLoggedExercises(): LoggedExercise[] {
  const athlete = requireAthlete();
  const rows = db
    .select({
      exerciseId: exercise.id,
      name: exercise.name,
      category: exercise.category,
      loadOnBodyweight: exercise.loadOnBodyweight,
      gripType: exerciseLog.gripType,
      fingerCount: exerciseLog.fingerCount,
      edgeMm: exerciseLog.edgeMm,
      date: workout.performedOn,
      sets: sql<number>`count(${setLog.id})`,
      bestKg: sql<number | null>`max(case when ${setLog.result} = 'success' then ${setLog.loadKg} end)`,
    })
    .from(exerciseLog)
    .innerJoin(exercise, eq(exercise.id, exerciseLog.exerciseId))
    .innerJoin(workout, eq(workout.id, exerciseLog.workoutId))
    .leftJoin(setLog, and(eq(setLog.exerciseLogId, exerciseLog.id), isNull(setLog.deletedAt)))
    .where(and(eq(workout.athleteId, athlete.id), isNull(workout.deletedAt), isNull(exerciseLog.deletedAt)))
    .groupBy(exerciseLog.id)
    // Same order as getLastLoggedExercise: by day, then by the last set saved.
    .orderBy(asc(workout.performedOn), sql`max(${setLog.createdAt})`)
    .all()
    .filter((row) => row.sets > 0);

  return loggedExercises(rows);
}
