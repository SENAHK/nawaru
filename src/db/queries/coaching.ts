import { and, asc, eq, isNull } from 'drizzle-orm';

import type { ExerciseInfo } from '@/features/coaching/program-draft';
import type { StatMuscle } from '@/features/stats/metrics';

import { db, schema } from '../client';
import { musclesByExercise } from './stats';

const { coachAthlete, exercise, exerciseMeasure, userProfile } = schema;

export type MyCoach = { coachProfileId: string; name: string };

/** The coaches of the athlete using the app, from the synced coach_athlete rows. */
export function getMyCoaches(): MyCoach[] {
  return db
    .select({ coachProfileId: userProfile.id, name: userProfile.displayName })
    .from(coachAthlete)
    .innerJoin(userProfile, eq(userProfile.id, coachAthlete.coachId))
    .where(and(eq(coachAthlete.status, 'active'), isNull(coachAthlete.deletedAt), isNull(userProfile.deletedAt)))
    .orderBy(asc(userProfile.displayName))
    .all();
}

export type CatalogExercise = {
  name: string;
  category: (typeof exercise.$inferSelect)['category'];
  scheme: (typeof exercise.$inferSelect)['dosageScheme'];
  loadOnBodyweight: boolean;
  /** Done one side after the other. */
  unilateral: boolean;
  /** Scale of the target effort the editor offers. */
  effortScale: (typeof exercise.$inferSelect)['defaultEffortScale'];
  /** Load is a measure of the exercise: the editor offers a target load. */
  hasLoad: boolean;
  /** Same for the grip. */
  hasGrip: boolean;
  muscles: StatMuscle[];
};

/** Every exercise of the catalog, by id: names and dosage schemes for the program editor. */
export function getCatalogExercises(): Map<string, CatalogExercise> {
  const measured = new Set(
    db
      .select({ id: exerciseMeasure.exerciseId, measure: exerciseMeasure.measure })
      .from(exerciseMeasure)
      .where(isNull(exerciseMeasure.deletedAt))
      .all()
      .map(({ id, measure }) => `${id} ${measure}`),
  );
  const muscles = musclesByExercise();
  return new Map(
    db
      .select({
        id: exercise.id,
        name: exercise.name,
        category: exercise.category,
        scheme: exercise.dosageScheme,
        loadOnBodyweight: exercise.loadOnBodyweight,
        unilateral: exercise.unilateralAllowed,
        effortScale: exercise.defaultEffortScale,
      })
      .from(exercise)
      .all()
      .map(({ id, ...rest }) => [
        id,
        {
          ...rest,
          hasLoad: measured.has(`${id} load`),
          hasGrip: measured.has(`${id} grip`),
          muscles: muscles.get(id) ?? [],
        },
      ]),
  );
}

/** What writing a program needs to know about each exercise. */
export function getExerciseInfo(): Map<string, ExerciseInfo> {
  return new Map(
    [...getCatalogExercises()].map(([id, { loadOnBodyweight, unilateral }]) => [id, { loadOnBodyweight, unilateral }]),
  );
}
