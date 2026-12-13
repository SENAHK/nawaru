// Builds a Nawaru backup holding coach Simone's program, with its first weeks
// logged as done, from an existing backup exported from the app.
//
//   npm run import:simone -- --from <backup-in.json> --out <backup-out.json>
//   npm run import:simone -- --name Mike --bodyweight 66 --unit kg --grades font --out <backup-out.json>
//
// With --from, keeps the athlete profile, settings and favourites of that
// backup. Without it, starts from a new profile with default settings. Removes every other
// program, enrollment, workout, log and reference. The output is imported
// from Settings > Data > Import, which replaces everything on the phone.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { and, asc, eq, ne, sql } from 'drizzle-orm';

import { exportBackup, importBackup } from '../../src/db/backup';
import { db, schema } from '../../src/db/client';
import { assertValidDosage } from '../../src/db/dosage';
import { enrollInProgram, nextProgramColor } from '../../src/db/queries/enrollment';
import { loadLogSession, saveLog } from '../../src/db/queries/log';
import { completeOnboarding, requireAthlete } from '../../src/db/queries/profile';
import { getConsistencySessions, getHangOverview } from '../../src/db/queries/progress';
import { ensureWorkout, finishWorkout, getScheduledSessions, setPerformedOn } from '../../src/db/queries/schedule';
import { seedDatabase, syncCatalog } from '../../src/db/seed';
import { buildPlannedRows } from '../../src/features/timer/rows';
import { addDays } from '../../src/lib/dates';
import { coach, program, sessions } from './program';

const { values: args } = parseArgs({
  options: {
    from: { type: 'string' },
    out: { type: 'string' },
    name: { type: 'string', default: 'Test athlete' },
    bodyweight: { type: 'string', default: '70' },
    unit: { type: 'string', default: 'kg' },
    grades: { type: 'string', default: 'font' },
  },
});
const output = args.out;
if (!output) {
  console.error('Usage: import.ts [--from backup.json | --name --bodyweight --unit --grades] --out backup-out.json');
  process.exit(1);
}
if (!['kg', 'lbs'].includes(args.unit) || !['font', 'v_scale'].includes(args.grades)) {
  throw new Error('--unit is kg or lbs, --grades is font or v_scale');
}

// --- Empty database at the app's schema version ---
const migrationsDir = join(__dirname, '..', '..', 'drizzle');
const migrationFiles = readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort();
for (const file of migrationFiles) {
  for (const statement of readFileSync(join(migrationsDir, file), 'utf8').split('--> statement-breakpoint')) {
    if (statement.trim()) db.run(statement);
  }
}
db.run('CREATE TABLE __drizzle_migrations (id integer PRIMARY KEY, hash text NOT NULL, created_at numeric)');
migrationFiles.forEach((name, index) =>
  db.run(`INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('${name}', ${index})`),
);
db.run('PRAGMA foreign_keys = ON');

if (args.from) {
  importBackup(JSON.parse(readFileSync(args.from, 'utf8')));
} else {
  seedDatabase(db);
  completeOnboarding({
    displayName: args.name,
    weightUnit: args.unit as 'kg' | 'lbs',
    boulderGradeSystem: args.grades as 'font' | 'v_scale',
    routeGradeSystem: args.grades === 'font' ? 'french' : 'yds',
    bodyweightKg: Number(args.bodyweight),
  });
}
syncCatalog(db);

const athlete = requireAthlete();

// --- Remove previous programs, logs and demo coaches ---
db.transaction((tx) => {
  for (const table of [
    'active_timer',
    'reference',
    'set_log',
    'exercise_log',
    'workout',
    'scheduled_session',
    'enrollment',
    'prescription',
    'progression_rule',
    'planned_session',
    'program_phase',
    'program',
    'coach_athlete',
  ]) {
    tx.run(sql`delete from ${sql.identifier(table)}`);
  }
  tx.delete(schema.userProfile)
    .where(and(eq(schema.userProfile.isCoach, true), ne(schema.userProfile.id, athlete.id)))
    .run();
});

// --- Coach, program, sessions, prescriptions ---
const exerciseIds = new Map(
  db
    .select({ slug: schema.exercise.slug, id: schema.exercise.id, scheme: schema.exercise.dosageScheme })
    .from(schema.exercise)
    .all()
    .map((row) => [row.slug, row]),
);

const programId = db.transaction((tx) => {
  const [coachRow] = tx
    .insert(schema.userProfile)
    .values({ displayName: coach.displayName, isCoach: true })
    .returning()
    .all();
  tx.insert(schema.coachAthlete).values({ coachId: coachRow.id, athleteId: athlete.id }).run();
  const [programRow] = tx
    .insert(schema.program)
    .values({
      ownerId: coachRow.id,
      athleteId: athlete.id,
      name: program.name,
      description: program.description,
      durationDays: program.weeks * 7,
    })
    .returning()
    .all();

  for (let week = 1; week <= program.weeks; week++) {
    for (const session of sessions) {
      const [planned] = tx
        .insert(schema.plannedSession)
        .values({ programId: programRow.id, weekIndex: week, dayOfWeek: session.day, name: session.name })
        .returning()
        .all();
      session.prescriptions.forEach(({ exercise: slug, ...values }, sort) => {
        const found = exerciseIds.get(slug);
        if (!found) throw new Error(`Unknown exercise "${slug}"`);
        assertValidDosage(found.scheme, values);
        tx.insert(schema.prescription)
          .values({
            plannedSessionId: planned.id,
            exerciseId: found.id,
            sort,
            effortScale: found.scheme === 'circuit' || found.scheme === 'free_duration' ? 'feel' : 'rir',
            ...values,
          })
          .run();
      });
    }
  }
  return programRow.id;
});

const enrollmentId = enrollInProgram(programId, program.startDate, nextProgramColor());

// --- Log the first weeks as done, exactly as prescribed ---
// Simone prescribed 6B, but those were too hard in open drag: the athlete
// climbed 6A boulders.
const transferGrade = athlete.boulderGradeSystem === 'font' ? '6A' : 'V3';
const lastLoggedDay = addDays(program.startDate, program.loggedWeeks * 7 - 1);
const toLog = getScheduledSessions({ from: program.startDate, to: lastLoggedDay });

/** 18:00 local time on a calendar date. */
const eveningOf = (date: string) => new Date(`${date}T18:00:00`).getTime();

for (const session of toLog) {
  const workoutId = ensureWorkout(session.scheduledSessionId!, true);
  setPerformedOn(workoutId, session.scheduledDate);

  const logs = db
    .select({ id: schema.exerciseLog.id, prescriptionId: schema.exerciseLog.prescriptionId })
    .from(schema.exerciseLog)
    .where(eq(schema.exerciseLog.workoutId, workoutId))
    .orderBy(asc(schema.exerciseLog.sort))
    .all();
  for (const { id, prescriptionId } of logs) {
    const log = loadLogSession(id)!;
    const [rx] = db
      .select({ targetEffort: schema.prescription.targetEffort })
      .from(schema.prescription)
      .where(eq(schema.prescription.id, prescriptionId!))
      .all();
    const rows = buildPlannedRows(log.dosage, log.targetLoadKg).map((row) => ({
      ...row,
      grade: log.dosage.scheme === 'circuit' ? transferGrade : null,
      done: true,
    }));
    saveLog(id, rows, { ...log.details, effortValue: rx?.targetEffort ?? null }, log.gradeSystem);
  }
  finishWorkout(workoutId);

  // Timestamps of the day the session was done, so history sorts as on the phone.
  const start = eveningOf(session.scheduledDate);
  const end = start + 90 * 60 * 1000;
  db.update(schema.workout)
    .set({ startedAt: start, endedAt: end, createdAt: start, updatedAt: end })
    .where(eq(schema.workout.id, workoutId))
    .run();
  db.run(sql`update exercise_log set created_at = ${start}, updated_at = ${end} where workout_id = ${workoutId}`);
  db.run(
    sql`update set_log set created_at = ${start}, updated_at = ${end}
        where exercise_log_id in (select id from exercise_log where workout_id = ${workoutId})`,
  );
}

const enrolledAt = eveningOf(program.startDate) - 24 * 60 * 60 * 1000;
db.update(schema.enrollment)
  .set({ createdAt: enrolledAt, updatedAt: enrolledAt })
  .where(eq(schema.enrollment.id, enrollmentId))
  .run();

// --- Checks ---
const violations = db.all(sql`PRAGMA foreign_key_check`);
if (violations.length > 0) throw new Error(`Foreign key violations: ${JSON.stringify(violations)}`);

const all = getScheduledSessions({ from: program.startDate, to: addDays(program.startDate, program.weeks * 7 - 1) });
const byStatus = all.reduce<Record<string, number>>((acc, s) => ({ ...acc, [s.status]: (acc[s.status] ?? 0) + 1 }), {});
const count = (table: string) => db.all<{ n: number }>(sql`select count(*) as n from ${sql.identifier(table)}`)[0].n;

console.log(`Athlete: ${athlete.displayName}`);
console.log(`Program: ${program.name} by ${coach.displayName}, ${all.length} sessions`, byStatus);
console.log(
  `Rows: workout=${count('workout')} exercise_log=${count('exercise_log')} set_log=${count('set_log')} exercise=${count('exercise')}`,
);
console.log('Max hang combos:', getHangOverview().combos.map((c) => `${c.key} (${c.sets} sets)`));
console.log('Consistency (8 weeks):', getConsistencySessions(addDays(program.startDate, program.loggedWeeks * 7)).length);

writeFileSync(output, JSON.stringify(exportBackup()));
console.log(`Backup written to ${output}`);
