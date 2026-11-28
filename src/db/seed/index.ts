import { count, eq } from 'drizzle-orm';

import type { Database } from '../client';
import {
  equipment,
  exercise,
  exerciseEquipment,
  exerciseMeasure,
  exerciseMuscle,
  muscle,
  plannedSession,
  prescription,
  program,
  programPhase,
  userProfile,
} from '../schema';
import { buildSeed, type SeedRows } from './build';
import { equipment as catalogEquipment, exercises as catalogExercises, muscles as catalogMuscles } from './catalog';
import { uuidv7 } from '../ids';

/** Seeded tables, in an insert order that respects foreign keys. */
export const seedTables = {
  muscle,
  equipment,
  exercise,
  exerciseMuscle,
  exerciseEquipment,
  exerciseMeasure,
  userProfile,
  program,
  programPhase,
  plannedSession,
  prescription,
} as const satisfies Record<keyof SeedRows, unknown>;

export const seedOrder = Object.keys(seedTables) as (keyof SeedRows)[];

/** Seeds the library, dummy coach and demo program on first launch only. */
export function seedDatabase(db: Database): void {
  const [{ value: exerciseCount }] = db.select({ value: count() }).from(exercise).all();
  if (exerciseCount > 0) return;

  const rows = buildSeed();
  db.transaction((tx) => {
    for (const table of seedOrder) {
      // Each key of SeedRows holds rows typed for the table of the same name.
      tx.insert(seedTables[table])
        .values(rows[table] as never)
        .run();
    }
  });
}

/**
 * Brings an existing database in line with the exercise library in code:
 * adds the muscles, equipment and exercises it lacks (matched by slug) and
 * updates the descriptive columns of the ones it has. Links of an existing
 * exercise are left as they are. Runs on every launch; a no-op when in sync.
 */
export function syncCatalog(db: Database): void {
  db.transaction((tx) => {
    const muscleIds = new Map(tx.select({ slug: muscle.slug, id: muscle.id }).from(muscle).all().map((r) => [r.slug, r.id]));
    for (const item of catalogMuscles) {
      if (muscleIds.has(item.slug)) continue;
      const id = uuidv7();
      tx.insert(muscle).values({ id, ...item }).run();
      muscleIds.set(item.slug, id);
    }

    const equipmentIds = new Map(
      tx.select({ slug: equipment.slug, id: equipment.id }).from(equipment).all().map((r) => [r.slug, r.id]),
    );
    for (const item of catalogEquipment) {
      if (equipmentIds.has(item.slug)) continue;
      const id = uuidv7();
      tx.insert(equipment).values({ id, ...item }).run();
      equipmentIds.set(item.slug, id);
    }

    const existing = new Map(tx.select().from(exercise).all().map((row) => [row.slug, row]));
    for (const seed of catalogExercises) {
      const values = {
        name: seed.name,
        description: seed.description,
        instructions: seed.instructions,
        category: seed.category,
        dosageScheme: seed.scheme,
        defaultEffortScale: seed.effort,
        unilateralAllowed: seed.unilateral ?? false,
        isTestable: seed.testable ?? false,
        loadOnBodyweight: !seed.externalLoad,
      };
      const row = existing.get(seed.slug);
      if (row) {
        const changed = (Object.keys(values) as (keyof typeof values)[]).some((key) => row[key] !== values[key]);
        if (changed) tx.update(exercise).set({ ...values, updatedAt: Date.now() }).where(eq(exercise.id, row.id)).run();
        continue;
      }

      const id = uuidv7();
      tx.insert(exercise).values({ id, slug: seed.slug, ...values }).run();
      const link = (slug: string, ids: Map<string, string>, kind: string) => {
        const found = ids.get(slug);
        if (!found) throw new Error(`Catalog: unknown ${kind} "${slug}"`);
        return found;
      };
      const muscles = [
        ...seed.primary.map((slug) => ({ exerciseId: id, muscleId: link(slug, muscleIds, 'muscle'), role: 'primary' as const })),
        ...(seed.secondary ?? []).map((slug) => ({
          exerciseId: id,
          muscleId: link(slug, muscleIds, 'muscle'),
          role: 'secondary' as const,
        })),
      ];
      if (muscles.length > 0) tx.insert(exerciseMuscle).values(muscles).run();
      if (seed.equipment.length > 0) {
        tx.insert(exerciseEquipment)
          .values(seed.equipment.map((slug) => ({ exerciseId: id, equipmentId: link(slug, equipmentIds, 'equipment') })))
          .run();
      }
      if (seed.measures.length > 0) {
        tx.insert(exerciseMeasure).values(seed.measures.map((measure) => ({ exerciseId: id, measure }))).run();
      }
    }
  });
}
