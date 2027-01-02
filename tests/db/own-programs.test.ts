// An athlete who writes their own program: started, edited, copied and
// compared from the phone's database, without a server.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';

import { eq, sql } from 'drizzle-orm';

import { db, schema } from '../../src/db/client';
import { uuidv7 } from '../../src/db/ids';
import { getCatalogExercises } from '../../src/db/queries/coaching';
import { enrollInProgram, getProgramsOverview, shiftEnrollment, stopEnrollment } from '../../src/db/queries/enrollment';
import { deleteOwnProgram, getOwnPrograms } from '../../src/db/queries/own-programs';
import { completeOnboarding } from '../../src/db/queries/profile';
import { ensureWorkout, getScheduledSessions } from '../../src/db/queries/schedule';
import { seedDatabase } from '../../src/db/seed';
import { basesOf, basisText, references, sentPrograms, weeklyAverage, weeksFor } from '../../src/features/coaching/compare';
import { readOwnProgram, readOwnTraining, writeOwnProgram } from '../../src/features/coaching/own-training';
import { setDeloadWeek, copyProgram, copyWeekForward, newProgramDraft, type PrescriptionDraft, type ProgramDraft } from '../../src/features/coaching/program-draft';
import { addDays, mondayOf, today } from '../../src/lib/dates';
import { enrollInDemoProgram } from '../fixtures/demo-program';

const monday = mondayOf(today());
const nextMonday = addDays(monday, 7);

const hang = (): PrescriptionDraft => ({
  id: uuidv7(),
  exerciseId: 'ex:max-hang',
  dosage: { sets: 5, durationS: 10, restBetweenSetsS: 180 },
  loadKg: 5,
  effortScale: 'rpe',
  targetEffort: 8,
  gripType: 'half_crimp',
  notes: '',
});

function weekly(name: string, startDate: string, days: number[], weeks = 3): ProgramDraft {
  const draft = { ...newProgramDraft({ id: uuidv7(), enrollmentId: uuidv7() }, startDate, '#9A7DD4'), name, weeks };
  const sessions = days.map((day) => ({ id: uuidv7(), week: 1, day, name: 'Hangs', notes: '', items: [hang()] }));
  return copyWeekForward({ ...draft, sessions }, 1, uuidv7);
}

const queued = () => db.all<{ table_name: string }>(sql`select table_name from sync_outbox`).map((row) => row.table_name);
const clearQueue = () => db.run(sql`delete from sync_outbox`);
const calendar = (programId: string) =>
  getScheduledSessions({ from: addDays(monday, -60), to: addDays(monday, 120) }).filter((session) => session.program?.id === programId);
const datesOf = (programId: string) => calendar(programId).map(({ scheduledDate }) => scheduledDate);

function logFirstSet(scheduledSessionId: string) {
  const [session] = getScheduledSessions({ scheduledSessionId });
  const workoutId = ensureWorkout(scheduledSessionId);
  const [log] = db.select().from(schema.exerciseLog).where(eq(schema.exerciseLog.workoutId, workoutId)).all();
  db.insert(schema.setLog).values({ exerciseLogId: log.id, setIndex: 0, durationS: 10, loadKg: 5, result: 'success' }).run();
  return session;
}

before(() => {
  const dir = join(__dirname, '..', '..', 'drizzle');
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.sql')).sort()) {
    for (const statement of readFileSync(join(dir, file), 'utf8').split('--> statement-breakpoint')) {
      if (statement.trim()) db.run(statement);
    }
  }
  db.run('PRAGMA foreign_keys = ON');
  seedDatabase(db);
  completeOnboarding({ displayName: 'Mike', weightUnit: 'kg', boulderGradeSystem: 'font', routeGradeSystem: 'french', bodyweightKg: 70 });
});

describe('own programs', () => {
  const block = weekly('My block', monday, [1, 7]);

  it('starts a program: on the calendar, by you, and queued for the server', () => {
    clearQueue();
    writeOwnProgram(block);
    const [active] = getProgramsOverview().active;
    assert.deepEqual([active.name, active.author, active.own, active.totalWeeks], ['My block', 'you', true, 3]);
    assert.deepEqual(datesOf(block.id), [0, 6, 7, 13, 14, 20].map((days) => addDays(monday, days)));
    assert.deepEqual(
      [...new Set(queued())].sort(),
      ['enrollment', 'planned_session', 'prescription', 'program', 'scheduled_session'],
    );
  });

  it('writes nothing when nothing changed, started twice or saved as is', () => {
    clearQueue();
    writeOwnProgram(block);
    writeOwnProgram(readOwnProgram(block.id).draft);
    assert.deepEqual(queued(), []);
  });

  it('keeps the start free until something is logged, then protects what was logged', () => {
    assert.equal(readOwnProgram(block.id).canMoveStart, true);
    // The Sunday session, done early or today: never in the past.
    const sunday = calendar(block.id).find(({ scheduledDate }) => scheduledDate === addDays(monday, 6))!;
    logFirstSet(sunday.scheduledSessionId!);
    const { draft, canMoveStart } = readOwnProgram(block.id);
    assert.equal(canMoveStart, false);

    writeOwnProgram({ ...draft, sessions: draft.sessions.filter(({ week, day }) => week !== 1 || day !== 7) });
    assert.ok(datesOf(block.id).includes(addDays(monday, 6)));
  });

  it('adds a session after a shift where its week now is', () => {
    const [active] = getProgramsOverview().active;
    shiftEnrollment(active.enrollmentId, 2, 2);
    const { draft } = readOwnProgram(block.id);
    writeOwnProgram({
      ...draft,
      weeks: 4,
      sessions: [
        ...draft.sessions,
        { id: uuidv7(), week: 2, day: 3, name: 'Added', notes: '', items: [hang()] },
        { id: uuidv7(), week: 4, day: 3, name: 'Added', notes: '', items: [hang()] },
      ],
    });
    assert.deepEqual(
      calendar(block.id).filter(({ title }) => title === 'Added').map(({ scheduledDate }) => scheduledDate),
      [addDays(monday, 7 + 2 + 14), addDays(monday, 21 + 2 + 14)],
    );
  });

  it('lists a stopped program once, editable without touching the calendar', () => {
    const [active] = getProgramsOverview().active;
    stopEnrollment(active.enrollmentId);
    const { mine, archived } = getProgramsOverview();
    assert.deepEqual([mine.map(({ name, editable }) => [name, editable]), archived.length], [[['My block', true]], 0]);
    const before = datesOf(block.id);
    writeOwnProgram({ ...readOwnProgram(block.id).draft, name: 'My block v2' });
    assert.deepEqual(datesOf(block.id), before);
    assert.equal(getProgramsOverview().mine[0].name, 'My block v2');
  });

  it('reads the enrollment under way of a program followed again', () => {
    const enrollmentId = enrollInProgram(block.id, nextMonday, '#9A7DD4');
    const { draft } = readOwnProgram(block.id);
    assert.deepEqual([draft.enrollmentId, draft.startDate], [enrollmentId, nextMonday]);
    assert.ok(readOwnTraining().history.sessions.every((session) => !session.program || session.enrollmentId === enrollmentId));
  });

  it('copies a coach program with its test loads, and refuses to edit the original', () => {
    enrollInDemoProgram(monday);
    const coached = sentPrograms(getOwnPrograms().rows, today()).find(({ id }) => id !== block.id)!;
    assert.throws(() => readOwnProgram(coached.id), /Only your coach/);

    const copy = copyProgram(coached.content, nextMonday, uuidv7);
    writeOwnProgram(copy);
    const loads = (programId: string) =>
      db.all(sql`
        select p.load_mode, p.load_value, p.grip_type, p.finger_count, p.edge_mm, p.is_test, n.is_test as test_session
          from prescription p join planned_session n on n.id = p.planned_session_id
         where n.program_id = ${programId} order by n.week_index, n.day_of_week, n.sort, p.sort`);
    assert.deepEqual(loads(copy.id), loads(coached.id));
    assert.ok(loads(copy.id).some((row) => (row as { load_mode: string }).load_mode === 'percent_reference'));
    assert.ok(loads(copy.id).some((row) => (row as { test_session: number }).test_session === 1));

    // The deload flag follows the copy, and reaches its sessions.
    assert.deepEqual(readOwnProgram(copy.id).draft.deloadWeeks, [4]);
    const flagged = calendar(copy.id).map(({ program }) => [program?.week, program?.deload]);
    assert.ok(flagged.some(([week]) => week === 4));
    assert.ok(flagged.every(([week, deload]) => deload === (week === 4)));
    writeOwnProgram(setDeloadWeek(readOwnProgram(copy.id).draft, 4, false));
    assert.ok(calendar(copy.id).every(({ program }) => program?.deload === false));
  });

  it('compares a draft with every program followed, plan and logs, the coach ones included', () => {
    // A block already over, with one session of two logged.
    const past = weekly('Past block', addDays(monday, -14), [1, 3], 2);
    writeOwnProgram(past);
    logFirstSet(calendar(past.id)[0].scheduledSessionId!);

    const { rows, history } = readOwnTraining();
    const draft = weekly('Next', nextMonday, [1]);
    const found = references(rows, history, [draft], getCatalogExercises(), today());
    assert.ok(found.every(({ planned }) => planned != null));
    assert.ok(found.length >= 4);
    const reference = found.find(({ id }) => id === past.id)!;
    assert.deepEqual([reference.phase, basesOf(reference)], ['ended', ['done', 'planned']]);
    assert.equal(weeklyAverage(weeksFor(reference, 'planned')).sets, 10);
    assert.equal(weeklyAverage(weeksFor(reference, 'done')).sets, 0.5);
    assert.equal(basisText(reference, 'done', null), 'What you did, 2 weeks');
  });

  it('deletes a program only once it is stopped, and keeps its logs', () => {
    deleteOwnProgram(block.id);
    assert.ok(getProgramsOverview().active.some(({ programId }) => programId === block.id));
    stopEnrollment(getProgramsOverview().active.find(({ programId }) => programId === block.id)!.enrollmentId);
    deleteOwnProgram(block.id);
    const { active, mine } = getProgramsOverview();
    assert.ok([...active, ...mine].every(({ programId }) => programId !== block.id));
    assert.ok(calendar(block.id).some(({ workoutId }) => workoutId != null));
  });
});
