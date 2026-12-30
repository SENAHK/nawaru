// End-to-end database flow: migrations, seed, onboarding, a test session that
// produces a reference, and loads resolved from it.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';

import { eq, sql } from 'drizzle-orm';

import { db, schema } from '../../src/db/client';
import { addFreeExercise, clearLog, getAddExerciseDraft, hasLoggedSets, loadLogSession, removeExercise, saveLog } from '../../src/db/queries/log';
import { completeOnboarding, getAthlete } from '../../src/db/queries/profile';
import {
  deleteWorkout,
  ensureWorkout,
  findExerciseLog,
  finishWorkout,
  getFreeWorkouts,
  getScheduledSessions,
  getSessionOfWorkout,
  isSessionComplete,
  getTodayData,
  lastEdgeMm,
  lastLoadKg,
  reopenWorkout,
  setPerformedOn,
} from '../../src/db/queries/schedule';
import {
  enrollInProgram,
  getProgramsOverview,
  getProgramsProgress,
  getShiftPlan,
  pauseEnrollment,
  resumeEnrollment,
  shiftEnrollment,
  stopEnrollment,
} from '../../src/db/queries/enrollment';
import { canSkip, finishIfOnlySkipped, nextItem, skipExercise } from '../../src/features/session/skips';
import { getSessionRecap } from '../../src/features/film/recap';
import { getLibrary, isFavorite, toggleFavorite } from '../../src/db/queries/library';
import {
  getConsistencySessions,
  getExerciseHistory,
  getHangOverview,
  getHangSeries,
  getLastLoggedExercise,
  getLoggedExercises,
} from '../../src/db/queries/progress';
import { getGlobalStats, getProgramStats, getProgramStatsHeader, getPyramid } from '../../src/db/queries/stats';
import { BackupError, exportBackup, importBackup, validateBackup } from '../../src/db/backup';
import { updateProfile } from '../../src/db/queries/profile';
import { seedDatabase, syncCatalog } from '../../src/db/seed';
import { addClimbRow, buildPlannedRows, removeClimbRow } from '../../src/features/timer/rows';
import { countsAsDone } from '../../src/features/schedule/schedule';
import { addDays, mondayOf, today } from '../../src/lib/dates';
import { enrollInDemoProgram } from '../fixtures/demo-program';

const monday = mondayOf(today());

before(() => {
  const dir = join(__dirname, '..', '..', 'drizzle');
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.sql')).sort()) {
    for (const statement of readFileSync(join(dir, file), 'utf8').split('--> statement-breakpoint')) {
      if (statement.trim()) db.run(statement);
    }
  }
  // What drizzle's migrator records; the backup reads it as the schema version.
  db.run('CREATE TABLE __drizzle_migrations (id integer PRIMARY KEY, hash text NOT NULL, created_at numeric)');
  readdirSync(dir)
    .filter((name) => name.endsWith('.sql'))
    .forEach((name, index) => db.run(`INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('${name}', ${index})`));
  db.run('PRAGMA foreign_keys = ON');
  seedDatabase(db);
});

describe('database flow', () => {
  it('starts without an athlete, then onboarding creates one, without any program or coach', () => {
    assert.equal(getAthlete(), null);
    completeOnboarding({ displayName: 'Mike', weightUnit: 'kg', boulderGradeSystem: 'font', routeGradeSystem: 'french', bodyweightKg: 70 });
    assert.equal(getAthlete()?.displayName, 'Mike');
    assert.equal(getAthlete()?.palette, 'film');
    assert.equal(getAthlete()?.theme, 'light');
    assert.deepEqual(getProgramsOverview(), { active: [], mine: [], archived: [] });
    assert.equal(db.select().from(schema.userProfile).all().length, 1);
  });

  it('puts the sessions of a coach program on the calendar', () => {
    enrollInDemoProgram(monday);
    const all = getScheduledSessions({ from: monday, to: addDays(monday, 27) });
    assert.equal(all.length, 10);
    assert.equal(all[0].scheduledDate, monday);
    assert.deepEqual(all[0].program && [all[0].program.week, all[0].program.day, all[0].program.author], [1, 1, 'Coach Alex']);

    const data = getTodayData(today());
    assert.equal(data.hasActiveProgram, true);
    assert.equal(data.week.planned, 2);
    assert.equal(data.lastReference, null);
  });

  it('shows percentage loads without a reference before the test', () => {
    const [session] = getScheduledSessions({ from: addDays(monday, 7), to: addDays(monday, 7) });
    assert.equal(session.title, 'Finger strength');
    assert.deepEqual(
      session.items.map((item) => [item.name, item.summary, item.loadLabel]),
      [
        ['Progressive finger warm-up', '5 sets × 10s · 20 mm · 4F HC', ''],
        ['Max hangs', '5 sets × 10s · 20 mm · 4F HC', '85% ref · no test yet'],
        ['Weighted pull-ups', '4 sets × 5 reps', ''],
      ],
    );
  });

  it('logs the test session and creates a reference from the best successful set', () => {
    const [session] = getScheduledSessions({ from: monday, to: monday });
    assert.equal(session.isTest, true);
    const workoutId = ensureWorkout(session.scheduledSessionId!);
    assert.equal(ensureWorkout(session.scheduledSessionId!), workoutId);

    const testItem = session.items[1];
    const exerciseLogId = findExerciseLog(workoutId, testItem.key)!;
    const log = loadLogSession(exerciseLogId)!;
    assert.equal(log.exerciseName, 'Max hang test (10s)');
    assert.equal(log.usesHangboard, true);

    const loads = [20, 26, 24];
    const rows = buildPlannedRows(log.dosage, null).map((row, index) => ({
      ...row,
      loadKg: loads[index],
      result: index === 1 ? ('fail' as const) : ('success' as const),
      done: true,
    }));
    const details = { ...log.details, effortValue: 9, notes: '  Felt strong  ' };
    saveLog(exerciseLogId, rows, details, log.gradeSystem);
    // Saving twice must not duplicate anything.
    const created = saveLog(exerciseLogId, rows, details, log.gradeSystem);
    assert.equal(created?.valueKg, 24);

    const saved = loadLogSession(exerciseLogId)!;
    assert.deepEqual([saved.details.effortValue, saved.details.notes, saved.savedSets.length], [9, 'Felt strong', 3]);

    const references = db.select().from(schema.reference).all().filter((r) => r.deletedAt == null);
    assert.equal(references.length, 1);
    assert.deepEqual(
      [references[0].valueKg, references[0].edgeMm, references[0].gripType, references[0].durationS],
      [24, 20, 'half_crimp', 10],
    );

    const [after] = getScheduledSessions({ scheduledSessionId: session.scheduledSessionId! });
    assert.equal(after.status, 'in_progress');
    assert.deepEqual(after.items.map((item) => item.state), ['todo', 'partial']);

    // Finished early: done everywhere, what is left stays to do; resuming undoes it.
    finishWorkout(workoutId);
    const [early] = getScheduledSessions({ scheduledSessionId: session.scheduledSessionId! });
    assert.deepEqual([early.status, early.ended, early.items[0].state], ['done', true, 'todo']);
    assert.equal(getProgramsProgress(today())[0].weeks[0].done > 0, true);
    assert.equal(getSessionRecap(workoutId, today())?.session.items.length, 2);
    reopenWorkout(workoutId);
    assert.equal(getSessionOfWorkout(workoutId)?.status, 'in_progress');

    // The last exercise ends the session, with nothing to press.
    assert.equal(isSessionComplete(exerciseLogId), false);
    const warmUpId = findExerciseLog(workoutId, session.items[0].key)!;
    // Skipped, it no longer holds the session back, and stays not done.
    assert.equal(finishIfOnlySkipped(workoutId), false);
    skipExercise(warmUpId);
    assert.equal(finishIfOnlySkipped(workoutId), true);
    const skippedOne = getSessionOfWorkout(workoutId)!;
    assert.deepEqual([skippedOne.status, skippedOne.ended, skippedOne.items[0].state], ['done', true, 'todo']);
    // Resumed, it is proposed again.
    reopenWorkout(workoutId);
    assert.equal(finishIfOnlySkipped(workoutId), false);

    const warmUp = loadLogSession(warmUpId)!;
    saveLog(warmUpId, buildPlannedRows(warmUp.dosage, null).map((row) => ({ ...row, done: true })), warmUp.details, warmUp.gradeSystem);
    assert.equal(isSessionComplete(exerciseLogId), true);
    assert.equal(getScheduledSessions({ scheduledSessionId: session.scheduledSessionId! })[0].status, 'done');
    assert.equal(getTodayData(today()).lastReference?.valueKg, 24);
  });

  it('resolves later percentage prescriptions from that reference', () => {
    const [session] = getScheduledSessions({ from: addDays(monday, 7), to: addDays(monday, 7) });
    assert.equal(session.items[1].loadLabel, '+20.5 kg (85% ref)');

    const workoutId = ensureWorkout(session.scheduledSessionId!);
    const log = db
      .select()
      .from(schema.exerciseLog)
      .where(eq(schema.exerciseLog.id, findExerciseLog(workoutId, session.items[1].key)!))
      .all()[0];
    assert.equal(log.targetLoadKg, 20.5);

    const [withWorkout] = getScheduledSessions({ scheduledSessionId: session.scheduledSessionId! });
    assert.equal(withWorkout.items[1].loadLabel, '+20.5 kg (85% ref)');
    // A workout opened with nothing logged keeps the planned status.
    assert.notEqual(withWorkout.status, 'in_progress');
  });

  it('adds a free exercise to today, pre-filled from the last time', () => {
    const [deadlift] = db.select().from(schema.exercise).where(eq(schema.exercise.slug, 'deadlift')).all();
    const draft = getAddExerciseDraft(deadlift.id)!;
    assert.equal(draft.source, 'default');
    const exerciseLogId = addFreeExercise(null, { ...draft, dosage: { ...draft.dosage, reps: 5 } });
    const log = loadLogSession(exerciseLogId)!;
    assert.equal(log.dosage.restBetweenSetsS, 120);
    assert.equal(log.prescribed, null);
    saveLog(
      exerciseLogId,
      buildPlannedRows(log.dosage, 80).map((row) => ({ ...row, done: true })),
      log.details,
      log.gradeSystem,
    );

    const next = getAddExerciseDraft(deadlift.id)!;
    assert.deepEqual([next.source, next.dosage.reps, next.targetLoadKg], ['last', 5, 80]);
    addFreeExercise(null, next);

    const free = getFreeWorkouts({ from: today(), to: today() });
    assert.equal(free.length, 1);
    assert.deepEqual(free[0].items.map((item) => item.summary), ['3 sets × 5 reps', '3 sets × 5 reps']);
  });

  it('remembers the grades of a circuit for the next time', () => {
    const [circuit] = db.select().from(schema.exercise).where(eq(schema.exercise.dosageScheme, 'circuit')).all();
    const first = addFreeExercise(null, getAddExerciseDraft(circuit.id)!);
    const log = loadLogSession(first)!;
    assert.deepEqual(log.lastGrades, []);
    const rows = buildPlannedRows(log.dosage, null).map((row) => ({
      ...row,
      done: true,
      grade: row.setIndex > 1 ? '8A' : row.itemIndex === 2 ? null : `6${'ABC'[row.itemIndex! % 3]}`,
    }));
    saveLog(first, rows, log.details, log.gradeSystem);
    assert.deepEqual(loadLogSession(first)!.lastGrades, []);
    const second = addFreeExercise(null, getAddExerciseDraft(circuit.id)!);
    assert.deepEqual(loadLogSession(second)!.lastGrades, ['6B', null, '6A', '6B']);

    // Cleared grades are forgotten, and leave the pyramid of the next tests alone.
    clearLog(first);
    assert.deepEqual(loadLogSession(second)!.lastGrades, []);
  });

  it('logs climbs with grades on a free duration exercise', () => {
    const [bouldering] = db
      .select()
      .from(schema.exercise)
      .where(eq(schema.exercise.dosageScheme, 'free_duration'))
      .all();
    const exerciseLogId = addFreeExercise(null, getAddExerciseDraft(bouldering.id)!);
    const log = loadLogSession(exerciseLogId)!;
    let rows = addClimbRow(addClimbRow(addClimbRow(buildPlannedRows(log.dosage, null))));
    rows = removeClimbRow(rows, rows[2].key).map((row, index) => ({ ...row, grade: index > 0 ? `7A${index}` : null }));
    assert.deepEqual(rows.map((row) => row.setIndex), [1, 2, 3]);
    saveLog(exerciseLogId, rows, log.details, log.gradeSystem);

    const saved = loadLogSession(exerciseLogId)!.savedSets;
    assert.deepEqual(
      saved.map((set) => [set.setIndex, set.grade, set.gradeSystem]),
      [
        [1, null, null],
        [2, '7A1', 'font'],
        [3, '7A2', 'font'],
      ],
    );
  });

  it('adds an exercise to a planned session, then moves and deletes its log', () => {
    const date = addDays(monday, 14);
    const [session] = getScheduledSessions({ from: date, to: date });
    const [pullUps] = db.select().from(schema.exercise).where(eq(schema.exercise.slug, 'pull-ups')).all();
    addFreeExercise({ scheduledSessionId: session.scheduledSessionId! }, getAddExerciseDraft(pullUps.id)!);

    let [after] = getScheduledSessions({ scheduledSessionId: session.scheduledSessionId! });
    assert.equal(after.items.length, session.items.length + 1);
    assert.equal(after.items.at(-1)?.name, 'Pull-ups');

    setPerformedOn(after.workoutId!, addDays(date, -1));
    [after] = getScheduledSessions({ scheduledSessionId: session.scheduledSessionId! });
    assert.deepEqual([after.scheduledDate, after.performedOn], [date, addDays(date, -1)]);

    deleteWorkout(after.workoutId!);
    [after] = getScheduledSessions({ scheduledSessionId: session.scheduledSessionId! });
    assert.deepEqual([after.workoutId, after.items.length], [null, session.items.length]);
    // It can be logged again.
    assert.ok(ensureWorkout(session.scheduledSessionId!));
  });
  it('proposes the last load of the same grip, whatever edge was used', () => {
    const [lifts] = db.select().from(schema.exercise).where(eq(schema.exercise.slug, 'finger-lifts')).all();
    const athleteId = getAthlete()!.id;
    const logWith = (gripType: 'pinch' | 'half_crimp', edgeMm: number | null, loadKg: number) => {
      const id = addFreeExercise(null, getAddExerciseDraft(lifts.id)!);
      const log = loadLogSession(id)!;
      const rows = buildPlannedRows(log.dosage, loadKg).map((row) => ({ ...row, result: 'success' as const, done: true }));
      saveLog(id, rows, { ...log.details, gripType, fingerCount: null, edgeMm }, log.gradeSystem);
    };
    logWith('pinch', null, 12);
    logWith('half_crimp', 20, 20);
    const key = { exerciseId: lifts.id, fingerCount: null, edgeMm: null };
    // A prescription without an edge: the half crimp done on 20 mm counts, the pinch does not.
    assert.equal(lastLoadKg(db, athleteId, { ...key, gripType: 'half_crimp' }), 20);
    assert.equal(lastLoadKg(db, athleteId, { ...key, gripType: 'pinch' }), 12);
    // An edge in the prescription narrows the search to it.
    assert.equal(lastLoadKg(db, athleteId, { ...key, gripType: 'half_crimp', edgeMm: 15 }), null);
  });

  it('pre-fills the edge used last time', () => {
    const [lifts] = db.select().from(schema.exercise).where(eq(schema.exercise.slug, 'finger-lifts')).all();
    const athleteId = getAthlete()!.id;
    // Half crimp was logged on 20 mm, pinch without an edge.
    assert.equal(lastEdgeMm(db, athleteId, { exerciseId: lifts.id, gripType: 'half_crimp', fingerCount: null }), 20);
    assert.equal(lastEdgeMm(db, athleteId, { exerciseId: lifts.id, gripType: 'full_crimp', fingerCount: null }), 20);
    const id = addFreeExercise(null, getAddExerciseDraft(lifts.id)!);
    assert.equal(loadLogSession(id)!.details.edgeMm, 20);
    db.update(schema.exerciseLog).set({ deletedAt: Date.now() }).where(eq(schema.exerciseLog.id, id)).run();
  });

  it('clears the log of one exercise, the rest of the session kept', () => {
    const [press] = db.select().from(schema.exercise).where(eq(schema.exercise.slug, 'bench-press')).all();
    const exerciseLogId = addFreeExercise(null, getAddExerciseDraft(press.id)!);
    const log = loadLogSession(exerciseLogId)!;
    const rows = buildPlannedRows(log.dosage, 60).map((row, index) => ({
      ...row,
      result: index === 0 ? ('fail' as const) : ('success' as const),
      done: true,
    }));
    saveLog(exerciseLogId, rows, { ...log.details, effortValue: 2, notes: 'Heavy' }, log.gradeSystem);
    const before = getFreeWorkouts({ from: today(), to: today() })[0];
    const item = () => getFreeWorkouts({ from: today(), to: today() })[0].items.find((i) => i.exerciseLogId === exerciseLogId)!;
    assert.equal(item().state, 'partial');
    assert.equal(hasLoggedSets(exerciseLogId), true);

    clearLog(exerciseLogId);
    assert.equal(item().state, 'todo');
    assert.equal(hasLoggedSets(exerciseLogId), false);
    const cleared = loadLogSession(exerciseLogId)!;
    assert.deepEqual([cleared.savedSets.length, cleared.details.effortValue, cleared.details.notes], [0, null, '']);
    // The other exercises of the workout keep their logs.
    const after = getFreeWorkouts({ from: today(), to: today() })[0];
    assert.deepEqual(
      after.items.filter((i) => i.exerciseLogId !== exerciseLogId).map((i) => i.state),
      before.items.filter((i) => i.exerciseLogId !== exerciseLogId).map((i) => i.state),
    );
  });

  it('removes an added exercise, and the free session with its last one', () => {
    const [press] = db.select().from(schema.exercise).where(eq(schema.exercise.slug, 'bench-press')).all();
    const [{ id: workoutId }] = db
      .insert(schema.workout)
      .values({ athleteId: getAthlete()!.id, performedOn: addDays(today(), -40) })
      .returning()
      .all();
    const add = () => addFreeExercise({ workoutId }, getAddExerciseDraft(press.id)!);
    const [first, second] = [add(), add()];
    const log = loadLogSession(first)!;
    saveLog(first, buildPlannedRows(log.dosage, 60).map((row) => ({ ...row, done: true })), log.details, log.gradeSystem);
    const items = () => getFreeWorkouts({ workoutId })[0]?.items.map((item) => item.key);

    assert.equal(removeExercise(first), false);
    assert.deepEqual(items(), [second]);
    assert.equal(hasLoggedSets(first), false);

    assert.equal(removeExercise(second), true);
    assert.equal(items(), undefined);
  });

  it('keeps an exercise of the program, and the planned session of a removed one', () => {
    const [prescribed] = db.select().from(schema.exerciseLog).all().filter((log) => log.prescriptionId && !log.deletedAt);
    assert.ok(prescribed);
    const keys = () => getSessionOfWorkout(prescribed.workoutId)!.items.map((item) => item.key);
    const before = keys();
    assert.equal(removeExercise(prescribed.id), false);
    assert.deepEqual(keys(), before);

    const added = addFreeExercise({ workoutId: prescribed.workoutId }, getAddExerciseDraft(prescribed.exerciseId)!);
    assert.equal(keys().length, before.length + 1);
    const session = getSessionOfWorkout(prescribed.workoutId)!;
    assert.equal(session.items.find((item) => item.key === added)?.added, true);
    assert.equal(session.items.find((item) => item.key === prescribed.id)?.added, false);
    assert.equal(removeExercise(added), false);
    assert.deepEqual(keys(), before);
  });
});

describe('skipped exercises', () => {
  const item = (exerciseLogId: string, state: 'todo' | 'done' = 'todo') => ({ exerciseLogId, state });
  const [a, b] = [item('a'), item('b')];

  it('come after the others', () => {
    assert.equal(nextItem([a, b], new Set()), a);
    assert.equal(nextItem([a, b], new Set(['a'])), b);
    assert.equal(nextItem([a, item('b', 'done')], new Set(['a'])), a);
  });

  it('never leave a session with nothing to do and nothing logged', () => {
    assert.equal(canSkip([a, b], a, new Set()), true);
    assert.equal(canSkip([a, b], b, new Set(['a'])), false);
    assert.equal(canSkip([a, item('b', 'done')], a, new Set()), true);
    assert.equal(canSkip([a], a, new Set()), false);
  });
});

describe('enrollments', () => {
  const range = () => getScheduledSessions({ from: addDays(monday, -7), to: addDays(monday, 90) });
  const datesOfWeek = (week: number) =>
    range()
      .filter((session) => session.program?.week === week)
      .map((session) => session.scheduledDate);

  it('lists the coach program as active, in week 1 of 4', () => {
    const { active, archived, mine } = getProgramsOverview();
    assert.equal(active.length, 1);
    assert.deepEqual([active[0].name, active[0].author, active[0].currentWeek, active[0].totalWeeks], [
      'Finger strength block',
      'Coach Alex',
      1,
      4,
    ]);
    assert.deepEqual([archived.length, mine.length], [0, 0]);
    assert.throws(() => enrollInProgram(active[0].programId, monday, '#fff'), /Already enrolled/);
  });

  it('counts the sessions done of the program followed, as Home does', () => {
    const [progress] = getProgramsProgress(today());
    const all = range().filter((session) => session.program != null);
    assert.equal(progress.planned, all.length);
    assert.equal(progress.done, all.filter((session) => countsAsDone(session, today())).length);
    assert.equal(progress.weeks.length, 4);
  });

  it('shifts unlogged sessions from a week on, keeping weekdays', () => {
    const { enrollmentId } = getProgramsOverview().active[0];
    const plan = getShiftPlan(enrollmentId)!;
    assert.deepEqual([plan.fromWeek, plan.weeks, plan.weekStarts[1]], [1, 0, monday]);

    const before = datesOfWeek(4);
    shiftEnrollment(enrollmentId, 4, 2);
    assert.deepEqual(datesOfWeek(4), before.map((date) => addDays(date, 14)));
    // Week 1 holds a logged session: it never moves, even when shifting from week 1.
    const week1 = datesOfWeek(1);
    shiftEnrollment(enrollmentId, 1, -1);
    assert.ok(datesOfWeek(1).includes(week1[0]));
    assert.ok(datesOfWeek(1).includes(addDays(week1[1], -7)));
    shiftEnrollment(enrollmentId, 1, 1);
    assert.deepEqual(datesOfWeek(1), week1);
  });

  it('pauses, then resumes with the suggested shift', () => {
    const { enrollmentId } = getProgramsOverview().active[0];
    pauseEnrollment(enrollmentId);
    let row = getProgramsOverview().active[0];
    assert.deepEqual([row.status, row.pausedAt], ['paused', today()]);
    // Unlogged sessions from today on are hidden while paused.
    assert.ok(range().every((session) => session.scheduledDate < today() || session.workoutId != null));

    const plan = getShiftPlan(enrollmentId)!;
    assert.equal(plan.weeks, 0);
    resumeEnrollment(enrollmentId, plan.fromWeek, 1);
    row = getProgramsOverview().active[0];
    assert.deepEqual([row.status, row.pausedAt], ['active', null]);
  });

  it('stops: upcoming unlogged sessions go, logged ones stay, and it can be followed again', () => {
    const { enrollmentId, programId } = getProgramsOverview().active[0];
    stopEnrollment(enrollmentId);
    const overview = getProgramsOverview();
    assert.deepEqual([overview.active.length, overview.archived.length], [0, 1]);
    assert.ok(range().every((session) => session.workoutId != null));
    assert.equal(getTodayData(today()).hasActiveProgram, false);

    const next = addDays(monday, 7);
    enrollInProgram(programId, next, '#9A7DD4');
    const again = getProgramsOverview();
    assert.deepEqual([again.active.length, again.archived.length, again.active[0].startDate], [1, 0, next]);
    assert.throws(() => enrollInProgram(programId, addDays(next, 1), '#fff'), /not a Monday/);
  });
});

describe('library', () => {
  it('lists the seeded exercises with muscles and equipment', () => {
    const library = getLibrary();
    assert.equal(library.length, 77);
    const hangs = library.find((item) => item.name === 'Max hangs')!;
    assert.ok(hangs.equipment.some((gear) => gear.name === 'Hangboard'));
    assert.ok(hangs.muscles.some((muscle) => muscle.role === 'primary'));
  });

  it('stars and unstars an exercise without duplicating rows', () => {
    const [first] = getLibrary();
    assert.equal(toggleFavorite(first.id), true);
    assert.equal(toggleFavorite(first.id), false);
    assert.equal(toggleFavorite(first.id), true);
    assert.equal(isFavorite(first.id), true);
    assert.equal(getLibrary().filter((item) => item.favorite).length, 1);
    assert.equal(db.select().from(schema.exerciseFavorite).all().length, 1);
  });
});

describe('progress', () => {
  it('charts the max hang test: one combination, its best set and its reference', () => {
    const { combos } = getHangOverview();
    const test = combos.find((combo) => combo.durationS === 10 && combo.edgeMm === 20)!;
    assert.deepEqual([test.gripType, test.fingerCount], ['half_crimp', 'four']);
    const series = getHangSeries(test);
    // The missed Monday test was performed today: points and reference carry that date.
    assert.deepEqual(series.points, [{ date: today(), kg: 24 }]);
    assert.deepEqual(series.references, [{ date: today(), kg: 24 }]);
  });

  it('lists the history of an exercise with its record', () => {
    const last = getLastLoggedExercise();
    assert.ok(last);
    const [hangTest] = db.select().from(schema.exercise).where(eq(schema.exercise.slug, 'max-hang-test')).all();
    const history = getExerciseHistory(hangTest.id);
    assert.equal(history.length, 1);
    assert.deepEqual([history[0].sets, history[0].fails, history[0].bestKg, history[0].pr], [3, 1, 24, true]);
  });

  it('keeps a record per grip, and never mixes grips in a trend', () => {
    // Finger lifts were logged in pinch (12 kg), then in half crimp on 20 mm (20 kg).
    const [lifts] = db.select().from(schema.exercise).where(eq(schema.exercise.slug, 'finger-lifts')).all();
    const history = getExerciseHistory(lifts.id);
    assert.deepEqual(
      history.map((entry) => [entry.gripLabel, entry.bestKg, entry.pr]),
      [
        ['HC · 20 mm', 20, true],
        ['Pinch', 12, true],
      ],
    );
    const logged = getLoggedExercises().find((item) => item.id === lifts.id);
    assert.deepEqual([logged?.gripLabel, logged?.grips, logged?.bestKg, logged?.trend], ['HC · 20 mm', 2, 20, [20]]);
  });

  it('lists the logged exercises, most recent first, with their best load', () => {
    const exercises = getLoggedExercises();
    assert.ok(exercises.length > 0);
    assert.equal(exercises[0].id, getLastLoggedExercise()?.id);
    assert.ok(exercises.every((item, index) => index === 0 || item.lastDate <= exercises[index - 1].lastDate));
    const [hangTest] = db.select().from(schema.exercise).where(eq(schema.exercise.slug, 'max-hang-test')).all();
    const hang = exercises.find((item) => item.id === hangTest.id);
    assert.deepEqual([hang?.logs, hang?.bestKg, hang?.trend], [1, 24, [24]]);
  });

  it('feeds the consistency bars from the scheduled sessions', () => {
    const sessions = getConsistencySessions(today());
    assert.ok(sessions.length > 0);
    assert.ok(sessions.every((session) => session.scheduledDate <= addDays(mondayOf(today()), 6)));
  });
});

describe('training stats', () => {
  it('sums session load from the logged efforts, and splits the volume', () => {
    const stats = getGlobalStats(today());
    assert.equal(stats.hasData, true);
    assert.equal(stats.weeks.length, 8);
    // Everything was logged this week: the average covers one week.
    assert.equal(stats.elapsedWeeks, 1);
    assert.ok(stats.totals.sessions.load > 0);
    assert.ok(stats.totals.fingers.hangSeconds > 0);
    assert.ok(stats.muscles.some((item) => item.label === 'Forearm flexors'));
    assert.deepEqual(stats.grips.grips.map((item) => item.key).includes('half_crimp'), true);
    // The test session had one failed set.
    assert.ok(stats.failures.fails >= 1);
    // Less than three weeks of history: no ratio yet.
    assert.equal(stats.ratio.ratio, null);
  });

  it('gives the stats of each following of a program, and its plan', () => {
    const { programId } = getProgramsOverview().active[0];
    const header = getProgramStatsHeader(programId)!;
    assert.equal(header.totalWeeks, 4);
    assert.equal(header.enrollments.length, 2);
    const stopped = header.enrollments.find((item) => item.status === 'archived')!;

    const followed = getProgramStats(programId, stopped.id, today())!;
    assert.equal(followed.weeks.length, 4);
    assert.ok(followed.planVsDone!.sessions.done >= 1);
    assert.ok(followed.planVsDone!.volume.done > 0);
    assert.ok(followed.weeks[0].plannedSets! > 0);
    assert.ok(followed.weeks.some((week) => week.sessions > 0));
    // Muscles of the weeks done add up to the total of the following.
    const weekSets = followed.weeks.flatMap((week) => week.muscles).reduce((sum, item) => sum + item.value, 0);
    const totalSets = followed.muscles.reduce((sum, item) => sum + item.value, 0);
    assert.ok(Math.abs(weekSets - totalSets) < 0.5);
    assert.ok(followed.elapsedWeeks >= 1 && followed.elapsedWeeks <= 4);

    const plan = getProgramStats(programId, null, today())!;
    assert.equal(plan.planVsDone, null);
    assert.equal(plan.enrollment, null);
    assert.ok(plan.weeks.every((week) => week.plannedSets != null));
    assert.ok(plan.muscles.length > 0);
    assert.equal(plan.elapsedWeeks, 4);
    assert.ok(plan.weeks[0].muscles.length > 0);
    assert.equal(plan.weeks.reduce((sum, week) => sum + week.sessions, 0), 0);
  });
});

describe('boulder pyramid', () => {
  it('builds the pyramid from the graded boulders sent, ignoring unknown grades', () => {
    // So far only climbs graded "7A1" and "7A2": not grades of the scale.
    assert.equal(getPyramid(today(), '12m').pyramid, null);

    const [bouldering] = db
      .select()
      .from(schema.exercise)
      .where(eq(schema.exercise.dosageScheme, 'free_duration'))
      .all();
    const exerciseLogId = addFreeExercise(null, getAddExerciseDraft(bouldering.id)!);
    const log = loadLogSession(exerciseLogId)!;
    const grades = [null, '6C', '6B+', '6B+', '7A'];
    const rows = addClimbRow(addClimbRow(addClimbRow(addClimbRow(buildPlannedRows(log.dosage, null))))).map(
      (row, index) => ({ ...row, grade: grades[index], result: index === 4 ? ('fail' as const) : ('success' as const) }),
    );
    saveLog(exerciseLogId, rows, log.details, log.gradeSystem);

    const { pyramid } = getPyramid(today(), '3m');
    assert.deepEqual(
      pyramid!.tiers.map((tier) => [tier.label, tier.sent]),
      [
        ['6C', 1],
        ['6B+', 2],
        ['6B', 0],
        ['6A+', 0],
      ],
    );
    assert.equal(pyramid!.attemptsAbove, 1);
    assert.equal(pyramid!.next[0].label, '6C+');
  });
});

describe('settings and backup', () => {
  it('saves profile settings', () => {
    updateProfile({ bodyweightKg: 68.5, theme: 'light', timerVolume: 40 });
    const athlete = getAthlete()!;
    assert.deepEqual([athlete.bodyweightKg, athlete.theme, athlete.timerVolume], [68.5, 'light', 40]);
  });

  it('exports every table and imports it back exactly', () => {
    const backup = JSON.parse(JSON.stringify(exportBackup(new Date('2026-11-18T10:00:00Z'))));
    assert.equal(backup.app, 'nawaru');
    assert.ok(!('active_timer' in backup.tables) && !('__drizzle_migrations' in backup.tables));
    const counts = Object.fromEntries(
      Object.entries(backup.tables as Record<string, unknown[]>).map(([name, rows]) => [name, rows.length]),
    );
    assert.ok(counts.exercise === 77 && counts.set_log > 0);

    // Changes after the export are rolled back by the import.
    updateProfile({ displayName: 'Changed' });
    toggleFavorite(getLibrary()[1].id);
    importBackup(backup);

    assert.equal(getAthlete()?.displayName, 'Mike');
    assert.deepEqual(JSON.parse(JSON.stringify(exportBackup(new Date('2026-11-18T10:00:00Z')))), backup);
  });

  it('refuses files that are not a backup, without touching the data', () => {
    assert.throws(() => validateBackup({ hello: 'world' }), BackupError);
    assert.throws(() => validateBackup({ app: 'nawaru', format: 1, schemaVersion: 99, tables: {} }), /newer version/);
    assert.throws(
      () => importBackup({ app: 'nawaru', format: 1, schemaVersion: 1, tables: { nope: [] } }),
      /Unknown table/,
    );
    assert.throws(
      () => importBackup({ app: 'nawaru', format: 1, schemaVersion: 1, tables: { exercise: [{ bogus: 1 }] } }),
      /Unknown column/,
    );
    assert.equal(getLibrary().length, 77);
  });

  it('rolls back an import that breaks a foreign key', () => {
    const backup = JSON.parse(JSON.stringify(exportBackup()));
    const broken = structuredClone(backup);
    broken.tables.set_log = [{ ...broken.tables.set_log[0], exercise_log_id: 'missing' }];
    assert.throws(() => importBackup(broken));
    assert.deepEqual(JSON.parse(JSON.stringify(exportBackup(new Date(backup.exportedAt)))), backup);
  });

  it('syncs the library of an older database: adds missing exercises, updates changed ones', () => {
    const slug = (value: string) => eq(schema.exercise.slug, value);
    const [curl] = db.select().from(schema.exercise).where(slug('hammer-curl')).all();
    db.delete(schema.exerciseMuscle).where(eq(schema.exerciseMuscle.exerciseId, curl.id)).run();
    db.delete(schema.exerciseEquipment).where(eq(schema.exerciseEquipment.exerciseId, curl.id)).run();
    db.delete(schema.exerciseMeasure).where(eq(schema.exerciseMeasure.exerciseId, curl.id)).run();
    db.delete(schema.exercise).where(eq(schema.exercise.id, curl.id)).run();
    db.update(schema.exercise).set({ name: 'Finger lifts', dosageScheme: 'reps', loadOnBodyweight: true }).where(slug('finger-lifts')).run();

    syncCatalog(db);
    syncCatalog(db);

    const [added] = db.select().from(schema.exercise).where(slug('hammer-curl')).all();
    assert.equal(added.name, 'Kettlebell hammer curl');
    assert.equal(db.select().from(schema.exerciseMuscle).where(eq(schema.exerciseMuscle.exerciseId, added.id)).all().length, 3);
    const [lifts] = db.select().from(schema.exercise).where(slug('finger-lifts')).all();
    assert.deepEqual([lifts.name, lifts.dosageScheme], ['Finger lifts (no hang)', 'isometric']);
    assert.equal(lifts.loadOnBodyweight, false);
    const [hangs] = db.select().from(schema.exercise).where(slug('max-hang')).all();
    assert.equal(hangs.loadOnBodyweight, true);
    assert.equal(getLibrary().length, 77);
  });

  it('moves an old random exercise id to its catalog id, with every row pointing at it', () => {
    const logsBefore = db.all<{ n: number }>(sql`select count(*) as n from exercise_log where exercise_id = 'ex:max-hang'`)[0].n;
    assert.ok(logsBefore > 0);
    db.transaction((tx) => {
      tx.run(sql`PRAGMA defer_foreign_keys = ON`);
      for (const table of ['exercise_log', 'prescription', 'reference', 'exercise_muscle', 'exercise_equipment', 'exercise_measure']) {
        tx.run(sql`update ${sql.identifier(table)} set exercise_id = 'legacy-1' where exercise_id = 'ex:max-hang'`);
      }
      tx.run(sql`update exercise set id = 'legacy-1' where id = 'ex:max-hang'`);
    });

    syncCatalog(db);

    assert.equal(db.all(sql`select 1 from exercise where id = 'legacy-1'`).length, 0);
    const logsAfter = db.all<{ n: number }>(sql`select count(*) as n from exercise_log where exercise_id = 'ex:max-hang'`)[0].n;
    assert.equal(logsAfter, logsBefore);
    assert.equal(db.all(sql`select 1 from exercise_muscle where exercise_id = 'ex:max-hang'`).length, 3);
    assert.deepEqual(db.all(sql`PRAGMA foreign_key_check`), []);
  });
});
