// Rows of the exercise library, with ids derived from slugs so that every
// device and the server agree on them (docs/sync.md §2). Pure: no database.

import type * as schema from '../schema';
import { equipment, exercises, muscles } from './catalog';

type Insert<T extends { $inferInsert: unknown }> = T['$inferInsert'];

export const catalogId = {
  muscle: (slug: string) => `mu:${slug}`,
  equipment: (slug: string) => `eq:${slug}`,
  exercise: (slug: string) => `ex:${slug}`,
  exerciseMuscle: (exercise: string, muscle: string) => `exm:${exercise}:${muscle}`,
  exerciseEquipment: (exercise: string, item: string) => `exe:${exercise}:${item}`,
  exerciseMeasure: (exercise: string, measure: string) => `exs:${exercise}:${measure}`,
};

export type CatalogRows = {
  muscle: Insert<typeof schema.muscle>[];
  equipment: Insert<typeof schema.equipment>[];
  exercise: Insert<typeof schema.exercise>[];
  exerciseMuscle: Insert<typeof schema.exerciseMuscle>[];
  exerciseEquipment: Insert<typeof schema.exerciseEquipment>[];
  exerciseMeasure: Insert<typeof schema.exerciseMeasure>[];
};

/** Catalog tables in an insert order that respects foreign keys. */
export const catalogTables = [
  'muscle',
  'equipment',
  'exercise',
  'exerciseMuscle',
  'exerciseEquipment',
  'exerciseMeasure',
] as const satisfies readonly (keyof CatalogRows)[];

function known(kind: string, slugs: Set<string>, slug: string): string {
  if (!slugs.has(slug)) throw new Error(`Catalog: unknown ${kind} "${slug}"`);
  return slug;
}

/**
 * Every catalog row as it should be in the database. Timestamps are left to
 * the column defaults: they do not take part in comparisons.
 */
export function catalogRows(): CatalogRows {
  const muscleSlugs = new Set(muscles.map((item) => item.slug));
  const equipmentSlugs = new Set(equipment.map((item) => item.slug));
  const rows: CatalogRows = {
    muscle: muscles.map((item) => ({ id: catalogId.muscle(item.slug), ...item })),
    equipment: equipment.map((item) => ({ id: catalogId.equipment(item.slug), ...item })),
    exercise: [],
    exerciseMuscle: [],
    exerciseEquipment: [],
    exerciseMeasure: [],
  };

  for (const seed of exercises) {
    const exerciseId = catalogId.exercise(seed.slug);
    rows.exercise.push({
      id: exerciseId,
      slug: seed.slug,
      name: seed.name,
      description: seed.description,
      instructions: seed.instructions,
      category: seed.category,
      dosageScheme: seed.scheme,
      defaultEffortScale: seed.effort,
      unilateralAllowed: seed.unilateral ?? false,
      isTestable: seed.testable ?? false,
      loadOnBodyweight: !seed.externalLoad,
    });
    const links = [
      ...seed.primary.map((slug) => ({ slug, role: 'primary' as const })),
      ...(seed.secondary ?? []).map((slug) => ({ slug, role: 'secondary' as const })),
    ];
    for (const { slug, role } of links) {
      rows.exerciseMuscle.push({
        id: catalogId.exerciseMuscle(seed.slug, known('muscle', muscleSlugs, slug)),
        exerciseId,
        muscleId: catalogId.muscle(slug),
        role,
      });
    }
    for (const slug of seed.equipment) {
      rows.exerciseEquipment.push({
        id: catalogId.exerciseEquipment(seed.slug, known('equipment', equipmentSlugs, slug)),
        exerciseId,
        equipmentId: catalogId.equipment(slug),
      });
    }
    for (const measure of seed.measures) {
      rows.exerciseMeasure.push({ id: catalogId.exerciseMeasure(seed.slug, measure), exerciseId, measure });
    }
  }
  return rows;
}
