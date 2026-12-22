import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildHistory,
  clientExercises,
  clientHangs,
  clientHangSeries,
  clientWeek,
  currentProgram,
  doneSessions,
  previousSession,
  programResults,
  weeklyLoads,
  weeklyRatios,
  type ClientLogsPayload,
} from '@/features/coaching/history';

// A Friday. The week is 14 to 20 December.
const TODAY = '2026-12-18';
const MONDAY = '2026-12-14';

const session = (id: string, date: string, week: number, extra: Partial<ClientLogsPayload['sessions'][number]> = {}) => ({
  id, scheduled_date: date, enrollment_id: 'e', planned_session_id: `p-${id}`, title: 'Max hangs', is_test: false,
  week_index: week, day_of_week: 1, enrollment_status: 'active' as const, paused_at: null, color: null,
  program_id: 'prog', program_name: 'Fingers', duration_days: 56, own: true, ...extra,
});
const workout = (id: string, date: string, scheduled: string | null) => ({
  id, scheduled_session_id: scheduled, performed_on: date, notes: '',
});
const log = (id: string, workoutId: string, rpe = 8) => ({
  id, workout_id: workoutId, exercise_id: 'hang', notes: '', sets: 2, duration_s: 10, rest_between_sets_s: 590, target_load_kg: 20,
  grip_type: 'half_crimp' as const, finger_count: 'four' as const, edge_mm: 20, effort_scale: 'rpe' as const, effort_value: rpe,
});
const set = (logId: string, index: number, kg: number, result: 'success' | 'fail' = 'success') => ({
  exercise_log_id: logId, set_index: index, load_kg: kg, result,
});

function payload(): ClientLogsPayload {
  return {
    athlete: { bodyweight_kg: 60, boulder_grade_system: 'font' },
    first_logged_on: '2026-10-01',
    sessions: [
      session('s1', '2026-12-07', 1),
      session('s2', '2026-12-14', 2),
      session('s3', '2026-12-16', 2, { title: 'Strength' }),
      session('s4', '2026-12-19', 2),
    ],
    workouts: [
      workout('w1', '2026-12-07', 's1'),
      // Planned on Monday, done on Tuesday.
      workout('w2', '2026-12-15', 's2'),
      workout('free', '2026-12-17', null),
      // Opened, nothing logged.
      workout('opened', '2026-12-18', null),
    ],
    logs: [log('l1', 'w1', 7), log('l2', 'w2'), log('l3', 'free', 6)],
    sets: [set('l1', 1, 15), set('l1', 2, 17.5), set('l2', 1, 20), set('l2', 2, 22.5, 'fail'), set('l3', 1, 10)],
    exercises: [
      { id: 'hang', name: 'Max hangs', category: 'fingers', dosage_scheme: 'isometric', load_on_bodyweight: true, hangboard: true },
    ],
    references: [],
  };
}
const history = () => buildHistory(payload(), '2026-09-28', TODAY);

describe('client week', () => {
  it('places a session on the day it was done, and counts it in its planned week', () => {
    const week = clientWeek(history(), MONDAY, TODAY);
    assert.deepEqual(week.days.map((day) => day.state), ['rest', 'done', 'missed', 'free', 'rest', 'planned', 'rest']);
    assert.deepEqual(week.days.map((day) => day.load), [null, 160, null, 60, null, null, null]);
    assert.deepEqual([week.done, week.planned, week.free, week.load], [1, 3, 1, 220]);
  });

  it('gives the ratio at the end of a past week, today for this one, none ahead', () => {
    // 7 days: 160 + 60. 28 days: 140 more, a quarter of 360.
    assert.equal(clientWeek(history(), MONDAY, TODAY).ratio?.ratio, Math.round((220 / 90) * 100) / 100);
    assert.equal(clientWeek(history(), '2026-12-07', TODAY).ratio?.ratio, 4);
    assert.equal(clientWeek(history(), '2026-12-21', TODAY).ratio, null);
    assert.deepEqual(weeklyRatios(history(), TODAY, 2).map((week) => week.ratio), [4, 2.44]);
  });

  it('gives no ratio without three weeks of history', () => {
    const data = { ...payload(), first_logged_on: '2026-12-07' };
    assert.equal(clientWeek(buildHistory(data, '2026-09-28', TODAY), MONDAY, TODAY).ratio?.ratio, null);
  });

  it('hides the unlogged sessions of a pause', () => {
    const data = payload();
    data.sessions = data.sessions.map((row) => ({ ...row, enrollment_status: 'paused', paused_at: '2026-12-15' }));
    const week = clientWeek(buildHistory(data, '2026-09-28', TODAY), MONDAY, TODAY);
    assert.deepEqual([week.done, week.planned], [1, 1]);
  });

  it('adds up the load of each week', () => {
    assert.deepEqual(weeklyLoads(history(), TODAY, 3), [0, 140, 220]);
  });
});

describe('client sessions and program', () => {
  it('lists what was done, newest first, without a workout only opened', () => {
    assert.deepEqual(doneSessions(history()).map((item) => item.workoutId), ['free', 'w2', 'w1']);
  });

  it('marks a session with exercises left as in progress, and still counts it', () => {
    const data = payload();
    data.logs = [...data.logs, log('l4', 'w2')];
    const [, last] = doneSessions(buildHistory(data, '2026-09-28', TODAY));
    assert.deepEqual([last.workoutId, last.status], ['w2', 'in_progress']);
  });

  it('finds the previous time of the same session', () => {
    const [, last] = doneSessions(history());
    assert.equal(previousSession(history(), last)?.workoutId, 'w1');
  });

  it('gives the program under way at its planned week', () => {
    assert.deepEqual([currentProgram(history(), TODAY)?.week, currentProgram(history(), TODAY)?.totalWeeks], [2, 8]);
    assert.equal(currentProgram(history(), '2026-12-28'), null);
    assert.equal(currentProgram(history(), '2026-11-30'), null);
  });

  it('compares what was planned and done', () => {
    const rx = (sessionId: string) => ({
      t: 'prescription',
      r: { id: `rx-${sessionId}`, planned_session_id: `p-${sessionId}`, exercise_id: 'hang', sort: 0, sets: 2, duration_s: 10, load_mode: 'added', load_value: 20 },
    });
    const [result] = programResults(history(), ['s1', 's2', 's3', 's4'].map(rx), TODAY);
    assert.deepEqual(result.sessions, { done: 2, missed: 1, upcoming: 1, total: 4 });
    assert.deepEqual(result.volume, { done: 4, planned: 6 });
    assert.deepEqual([result.targets.hit, result.targets.total], [1, 2]);
  });
});

describe('client progress', () => {
  it('reads max hangs from successful sets', () => {
    const [combo] = clientHangs(history()).combos;
    assert.equal(combo.sets, 4);
    assert.deepEqual(clientHangSeries(history(), combo).points, [
      { date: '2026-12-07', kg: 17.5 },
      { date: '2026-12-15', kg: 20 },
      { date: '2026-12-17', kg: 10 },
    ]);
  });

  it('gives one line per exercise', () => {
    const [exercise] = clientExercises(history());
    assert.deepEqual([exercise.logs, exercise.bestKg, exercise.trend], [3, 20, [17.5, 20, 10]]);
  });
});
