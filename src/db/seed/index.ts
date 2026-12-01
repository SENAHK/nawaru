import { count, eq, sql } from 'drizzle-orm';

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
import { catalogRows, catalogTables } from './catalog-rows';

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

/** Tables outside the catalog whose rows point at an exercise. */
const exerciseReferences = [
  'exercise_media',
  'exercise_favorite',
  'prescription',
  'exercise_log',
  'reference',
] as const;

type CatalogRow = { id?: string; slug?: string } & Record<string, unknown>;

/** Values that matter when comparing a row with the catalog (no timestamps). */
function sameRow(current: Record<string, unknown>, wanted: Record<string, unknown>): boolean {
  return Object.keys(wanted).every((key) => current[key] === wanted[key]);
}

/**
 * Brings the library of the database in line with the catalog shipped in the
 * code (docs/sync.md §2), in one transaction:
 * - muscles, equipment and exercises found by slug under an old random id get
 *   their catalog id, and every row pointing at them follows;
 * - missing rows are added.
 * Until the device has received the catalog from the server, the code is the
 * reference: changed rows are updated and link rows (exercise ↔ muscle,
 * equipment, measure) the code no longer has are removed. Once the server has
 * sent it, the server is the reference and the code only fills in what is
 * missing (a fresh install offline). Exercises are never removed: logs may
 * point at them. Runs on every launch and after a backup import.
 */
export function syncCatalog(db: Database): void {
  const wanted = catalogRows();
  const [state] = db.all<{ catalog_cursor: number }>(sql`select catalog_cursor from sync_state where id = 1`);
  const fromServer = (state?.catalog_cursor ?? 0) > 0;
  db.transaction((tx) => {
    tx.run(sql`PRAGMA defer_foreign_keys = ON`);

    // 1. Old random ids → catalog ids.
    const remaps: { table: 'muscle' | 'equipment' | 'exercise'; rows: CatalogRow[] }[] = [
      { table: 'muscle', rows: wanted.muscle },
      { table: 'equipment', rows: wanted.equipment },
      { table: 'exercise', rows: wanted.exercise },
    ];
    for (const { table, rows } of remaps) {
      const bySlug = new Map(rows.map((row) => [row.slug, row.id!]));
      const existing = tx.all<{ id: string; slug: string }>(sql`select id, slug from ${sql.identifier(table)}`);
      for (const row of existing) {
        const target = bySlug.get(row.slug);
        if (!target || target === row.id) continue;
        if (table === 'exercise') {
          for (const ref of exerciseReferences) {
            tx.run(sql`update ${sql.identifier(ref)} set exercise_id = ${target} where exercise_id = ${row.id}`);
          }
        }
        // Link rows are rebuilt below; drop the ones pointing at the old id.
        const linkColumn = table === 'muscle' ? 'muscle_id' : table === 'equipment' ? 'equipment_id' : 'exercise_id';
        const linkTables =
          table === 'exercise'
            ? ['exercise_muscle', 'exercise_equipment', 'exercise_measure']
            : [table === 'muscle' ? 'exercise_muscle' : 'exercise_equipment'];
        for (const link of linkTables) {
          tx.run(sql`delete from ${sql.identifier(link)} where ${sql.identifier(linkColumn)} = ${row.id}`);
        }
        tx.run(sql`update ${sql.identifier(table)} set id = ${target} where id = ${row.id}`);
      }
    }

    // 2. Add or update every catalog row; drop link rows the code no longer has.
    for (const key of catalogTables) {
      const table = seedTables[key];
      const rows = wanted[key] as CatalogRow[];
      const existing = new Map(
        (tx.select().from(table).all() as CatalogRow[]).map((row) => [row.id!, row]),
      );
      for (const row of rows) {
        const current = existing.get(row.id!);
        if (!current) tx.insert(table).values(row as never).run();
        else if (!fromServer && !sameRow(current, row)) {
          tx.update(table)
            .set({ ...row, updatedAt: Date.now() } as never)
            .where(eq(table.id, row.id!))
            .run();
        }
      }
      if (!fromServer && (key === 'exerciseMuscle' || key === 'exerciseEquipment' || key === 'exerciseMeasure')) {
        const keep = new Set(rows.map((row) => row.id));
        for (const id of existing.keys()) {
          if (!keep.has(id)) tx.delete(table).where(eq(table.id, id)).run();
        }
      }
    }
  });
}
