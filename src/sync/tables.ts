// Tables synced with the server (docs/sync.md §2), in an order that respects
// foreign keys. Pure: imported by the app, the tests and the Mac scripts.

/** Account data: pushed and pulled, one owner per row. */
export const syncedTables = [
  'user_profile',
  'exercise_favorite',
  'coach_athlete',
  'program',
  'program_phase',
  'planned_session',
  'progression_rule',
  'prescription',
  'enrollment',
  'scheduled_session',
  'workout',
  'exercise_log',
  'set_log',
  'reference',
] as const;

export type SyncedTable = (typeof syncedTables)[number];

export const isSyncedTable = (name: string): name is SyncedTable =>
  (syncedTables as readonly string[]).includes(name);

/** Exercise library: pulled only, the same for every account; the server is the reference. */
export const catalogTables = [
  'muscle',
  'equipment',
  'exercise',
  'exercise_muscle',
  'exercise_equipment',
  'exercise_measure',
  'exercise_media',
] as const;

export type CatalogTable = (typeof catalogTables)[number];

export const isCatalogTable = (name: string): name is CatalogTable =>
  (catalogTables as readonly string[]).includes(name);
