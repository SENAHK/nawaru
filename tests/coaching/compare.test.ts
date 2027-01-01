import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { CoachRow } from '@/features/coaching/api';
import {
  basesOf,
  basisFor,
  basisText,
  changes,
  exerciseChanges,
  followingMonday,
  formatDelta,
  headline,
  NO_GRIP,
  plannedWeeks,
  references,
  sentPrograms,
  weeklyAverage,
  weeksFor,
  weekValues,
  type CountedExercise,
} from '@/features/coaching/compare';
import { buildHistory, type ClientLogsPayload } from '@/features/coaching/history';
import { copyProgram, programRows, type PrescriptionDraft, type ProgramDraft } from '@/features/coaching/program-draft';

const muscle = (id: string, role: 'primary' | 'secondary') => ({ id, name: id, region: 'back' as const, role });
const exercises = new Map<string, CountedExercise>([
  ['hang', { name: 'Max hangs', category: 'fingers', scheme: 'isometric', loadOnBodyweight: true, unilateral: false, muscles: [muscle('Forearms', 'primary'), muscle('Lats', 'secondary')] }],
  ['row', { name: 'Row', category: 'strength', scheme: 'reps', loadOnBodyweight: false, unilateral: true, muscles: [muscle('Lats', 'primary')] }],
  ['squat', { name: 'Squat', category: 'strength', scheme: 'reps', loadOnBodyweight: false, unilateral: false, muscles: [muscle('Quads', 'primary')] }],
]);

let count = 0;
const newId = () => `id-${++count}`;
const item = (exerciseId: string, dosage: PrescriptionDraft['dosage'], extra: Partial<PrescriptionDraft> = {}): PrescriptionDraft => ({
  id: newId(), exerciseId, dosage, loadKg: null, effortScale: 'rpe', targetEffort: 8, notes: '', ...extra,
});
const hang = (sets: number, extra: Partial<PrescriptionDraft> = {}) => item('hang', { sets, durationS: 10 }, { gripType: 'half_crimp', ...extra });
const session = (week: number, items: PrescriptionDraft[], day = 1) => ({ id: newId(), week, day, name: '', notes: '', items });
const program = (name: string, startDate: string, weeks: number, sessions: ProgramDraft['sessions']): ProgramDraft => ({
  id: newId(), enrollmentId: newId(), name, description: '', weeks, startDate, color: '', sessions,
});
const rowsOf = (draft: ProgramDraft, today = draft.startDate): CoachRow[] =>
  programRows(draft, { link: { coachProfileId: 'c', athleteProfileId: 'a' }, exercises, existing: [], now: 1, today, newId });

const averageOf = (draft: ProgramDraft) => weeklyAverage(plannedWeeks(draft, exercises));

describe('weekly average', () => {
  it('counts sets per muscle, secondary ones for half, over the weeks', () => {
    const average = averageOf(program('p', '2026-12-07', 2, [session(1, [hang(4), item('row', { sets: 3, reps: 8 })])]));
    assert.equal(average.sets, 3.5);
    assert.equal(average.muscles.get('Lats')!.value, (4 / 2 + 3) / 2);
    assert.equal(average.muscles.get('Forearms')!.value, 2);
  });

  it('counts seconds per grip, and finger work without a grip apart', () => {
    const average = averageOf(program('p', '2026-12-07', 1, [session(1, [hang(6), hang(3, { gripType: 'sloper' }), hang(1, { gripType: undefined })])]));
    assert.equal(average.grips.get('half_crimp')!.value, 60);
    assert.equal(average.grips.get('sloper')!.value, 30);
    assert.equal(average.grips.get(NO_GRIP)!.value, 10);
    assert.equal(average.hangSeconds, 100);
  });

  it('weighs the effort by sets, on one scale, and leaves out what has none', () => {
    const average = averageOf(
      program('p', '2026-12-07', 1, [
        session(1, [hang(3, { targetEffort: 9 }), item('row', { sets: 1, reps: 8 }, { effortScale: 'rir', targetEffort: 3 }), item('squat', { sets: 9, reps: 8 }, { targetEffort: null })]),
      ]),
    );
    assert.equal(average.rpe, (3 * 9 + 7) / 4);
    assert.equal(average.muscles.get('Quads')!.rpe, null);
  });
});

describe('differences', () => {
  const was = averageOf(program('p', '2026-12-07', 1, [session(1, [hang(4), item('squat', { sets: 3, reps: 8 })])]));
  const now = averageOf(program('p', '2026-12-07', 1, [session(1, [hang(6), item('row', { sets: 2, reps: 8 })])]));

  it('puts the biggest change first and says it in words', () => {
    const muscles = changes(was.muscles, now.muscles, 'sets');
    assert.deepEqual(muscles.map(({ key, delta }) => [key, delta]), [['Lats', 3], ['Quads', -3], ['Forearms', 2]]);
    assert.deepEqual(headline(muscles), ['More sets for lats and forearms.', 'No more sets for quads.']);
  });

  it('reads small changes as the same', () => {
    const [change] = changes(was.grips, new Map([['half_crimp', { ...was.grips.get('half_crimp')!, value: 42 }]]), 'seconds');
    assert.equal(change.delta, 0);
    assert.equal(formatDelta(change.delta, 'seconds'), 'Same');
    assert.deepEqual(headline([{ ...change }]), ['Same sets for every muscle.']);
  });

  it('explains a muscle by its exercises', () => {
    assert.deepEqual(
      exerciseChanges(was.muscles.get('Lats'), now.muscles.get('Lats'), 'sets').map(({ label, was: from, now: to }) => [label, from, to]),
      [['Row', 0, 2], ['Max hangs', 2, 3]],
    );
  });

  it('writes minutes and signs', () => {
    assert.equal(formatDelta(-23, 'seconds'), '−0:23');
    assert.equal(formatDelta(128, 'seconds'), '+2:08');
    assert.equal(formatDelta(0.66, 'rpe'), '+0.7');
  });
});

describe('references', () => {
  // A Wednesday of the third week of the current program.
  const TODAY = '2026-12-23';
  const weekly = (name: string, start: string, weeks: number) =>
    program(name, start, weeks, Array.from({ length: weeks }, (_, index) => session(index + 1, [hang(4)])));
  const base = weekly('Base', '2026-11-02', 4);
  const current = weekly('Strength', '2026-12-07', 4);
  const rows = [...rowsOf(base), ...rowsOf(current)];
  const dates = (draft: ProgramDraft) =>
    rows.filter(({ t, r }) => t === 'scheduled_session' && r.enrollment_id === draft.enrollmentId).map(({ r }) => r);

  /** Logs `sets` hangs in each of these weeks of a program. */
  function history(draft: ProgramDraft, sets: Record<number, number>, own = true) {
    const scheduled = dates(draft);
    const payload: ClientLogsPayload = {
      athlete: { bodyweight_kg: 60, boulder_grade_system: 'font' },
      first_logged_on: null,
      sessions: scheduled.map((row) => {
        const planned = draft.sessions.find(({ id }) => id === row.planned_session_id)!;
        return {
          id: String(row.id), scheduled_date: String(row.scheduled_date), enrollment_id: draft.enrollmentId, planned_session_id: planned.id,
          title: null, is_test: false, week_index: planned.week, day_of_week: planned.day, enrollment_status: 'active' as const, paused_at: null,
          color: null, program_id: draft.id, program_name: draft.name, duration_days: draft.weeks * 7, own,
        };
      }),
      workouts: Object.keys(sets).map((week) => ({
        id: `w${week}`, scheduled_session_id: String(scheduled[Number(week) - 1].id), performed_on: String(scheduled[Number(week) - 1].scheduled_date), ended_at: 1, notes: '',
      })),
      logs: Object.keys(sets).map((week) => ({
        id: `l${week}`, workout_id: `w${week}`, exercise_id: 'hang', grip_type: 'half_crimp' as const, sets: 4, duration_s: 10, effort_scale: 'rpe' as const, effort_value: 7, notes: '',
      })),
      sets: Object.entries(sets).flatMap(([week, done]) =>
        Array.from({ length: done }, (_, index) => ({ exercise_log_id: `l${week}`, set_index: index + 1, result: 'success' as const })),
      ),
      exercises: [{ id: 'hang', name: 'Max hangs', category: 'fingers', dosage_scheme: 'isometric', load_on_bodyweight: true, hangboard: true }],
      references: [],
    };
    return buildHistory(payload, '2026-01-01', TODAY);
  }

  it('knows where each program stands', () => {
    assert.deepEqual(
      sentPrograms(rows, TODAY).map(({ name, phase, week }) => [name, phase, week]),
      [['Strength', 'now', 3], ['Base', 'ended', null]],
    );
  });

  it('offers the week after the current program', () => {
    const mondays = ['2026-12-21', '2026-12-28', '2027-01-04'];
    assert.equal(followingMonday(sentPrograms(rows, TODAY), mondays, '2026-12-28'), '2027-01-04');
    assert.equal(followingMonday([], mondays, '2026-12-28'), '2026-12-28');
  });

  it('starts with the current program, and counts a missed week but not one still to come', () => {
    // Week 2 missed; week 3 was due on Monday and done.
    const found = references(rows, history(current, { 1: 4, 3: 2 }), [weekly('Idea', '2027-01-04', 2)], exercises, TODAY);
    assert.deepEqual(found.map(({ name }) => name), ['Strength', 'Base', 'Idea']);
    const [now] = found;
    assert.deepEqual(now.done.map((week) => week && weeklyAverage([week]).sets), [4, 0, 2, null]);
    assert.equal(weeklyAverage(weeksFor(now, 'done')).sets, 2);
    assert.equal(weeklyAverage(weeksFor(now, 'planned')).sets, 4);
    assert.equal(basisText(now, 'done', 'Léa'), 'What Léa did, weeks 1 to 3');
    assert.deepEqual(weekValues(now, 'done', 'hang').map(({ value, ahead }) => [value, ahead]), [[40, false], [0, false], [20, false], [40, true]]);
  });

  it('falls back to the plan without logs, and to the logs without a plan', () => {
    const [unlogged] = references(rows, null, [], exercises, TODAY);
    assert.deepEqual(basesOf(unlogged), ['planned']);
    assert.equal(basisFor(unlogged, 'done'), 'planned');

    const [other] = references([], history(base, { 1: 4, 2: 4 }, false), [], exercises, TODAY);
    assert.equal(other.planned, null);
    assert.deepEqual(basesOf(other), ['done']);
    assert.equal(basisText(other, 'done', 'Léa'), 'What Léa did, 4 weeks');
  });
});

describe('copying a program', () => {
  it('keeps the grip and the columns the editor does not show, under new ids', () => {
    const source = program('Base', '2026-11-02', 1, [session(1, [hang(4, { gripType: 'open_drag', kept: { edge_mm: 20, finger_count: 'three_front' } })])]);
    const copy = copyProgram(source, '2027-01-04', newId);
    assert.notEqual(copy.id, source.id);
    assert.equal(copy.startDate, '2027-01-04');
    const prescription = rowsOf(copy).find(({ t }) => t === 'prescription')!.r;
    assert.deepEqual([prescription.grip_type, prescription.edge_mm, prescription.finger_count, prescription.tempo], ['open_drag', 20, 'three_front', null]);
  });
});
