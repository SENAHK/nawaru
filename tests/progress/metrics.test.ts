import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  calendarWeeks,
  effectiveSets,
  failures,
  familyTotals,
  gradeLabel,
  gradeLevel,
  gripVolume,
  loadRatio,
  loadZone,
  muscleVolume,
  perWeek,
  plannedLog,
  planVsDone,
  programWeeks,
  referenceChanges,
  timeUnderTension,
  toRpe,
  workoutLoad,
  workoutMinutes,
  workoutRpe,
  type StatLog,
  type StatSet,
  type StatWorkout,
} from '../../src/features/stats/metrics';

const dosage = {
  sets: null,
  reps: null,
  durationS: null,
  onS: null,
  offS: null,
  restBetweenSetsS: null,
  rounds: null,
  itemsPerRound: null,
  slotDurationS: null,
  totalDurationS: null,
};

const set = (values: Partial<StatSet> = {}): StatSet => ({
  setIndex: 1,
  roundIndex: null,
  repsDone: null,
  durationS: null,
  loadKg: null,
  grade: null,
  gradeSystem: null,
  result: 'success',
  effortValue: null,
  ...values,
});

const log = (values: Partial<StatLog> = {}): StatLog => ({
  id: 'log',
  exerciseId: 'ex:max-hang',
  exerciseName: 'Max hang',
  category: 'fingers',
  scheme: 'isometric',
  loadOnBodyweight: true,
  muscles: [
    { id: 'mu:forearm-flexors', name: 'Forearm flexors', region: 'arms', role: 'primary' },
    { id: 'mu:lats', name: 'Lats', region: 'back', role: 'secondary' },
  ],
  gripType: 'half_crimp',
  fingerCount: 'four',
  side: 'both',
  dosage: { ...dosage, sets: 3, durationS: 10, restBetweenSetsS: 180 },
  targetLoadKg: null,
  effortScale: 'rpe',
  effortValue: null,
  sets: [],
  ...values,
});

const workout = (values: Partial<StatWorkout> = {}): StatWorkout => ({
  id: 'w',
  date: '2026-11-16',
  startedAt: null,
  endedAt: null,
  week: 1,
  logs: [],
  ...values,
});

const hangs = log({
  sets: [
    set({ setIndex: 1, durationS: 10, loadKg: 20 }),
    set({ setIndex: 2, durationS: 10, loadKg: 22 }),
    set({ setIndex: 3, durationS: 8, loadKg: 24, result: 'fail' }),
  ],
});

const pullUps = log({
  id: 'pull',
  exerciseId: 'ex:pull-up',
  exerciseName: 'Pull-up',
  category: 'strength',
  scheme: 'reps',
  gripType: null,
  fingerCount: null,
  muscles: [{ id: 'mu:lats', name: 'Lats', region: 'back', role: 'primary' }],
  dosage: { ...dosage, sets: 2, reps: 5, restBetweenSetsS: 120 },
  effortScale: 'rir',
  effortValue: 2,
  sets: [set({ setIndex: 1, repsDone: 5, loadKg: 10 }), set({ setIndex: 2, repsDone: 4, loadKg: 10 })],
});

describe('training stats', () => {
  it('puts every effort scale on the RPE scale', () => {
    assert.equal(toRpe('rpe', 8.5), 8.5);
    assert.equal(toRpe('rir', 2), 8);
    assert.equal(toRpe('rir', 12), 1);
    assert.equal(toRpe('feel', 3), 8);
  });

  it('measures session length from the clock, or estimates it from the logs', () => {
    const start = Date.UTC(2026, 10, 16, 18);
    assert.deepEqual(workoutMinutes(workout({ startedAt: start, endedAt: start + 60 * 60000 })), {
      minutes: 60,
      estimated: false,
    });
    // A session left open overnight is not believed.
    const estimate = workoutMinutes(workout({ startedAt: start, endedAt: start + 10 * 3600000, logs: [hangs] }));
    assert.equal(estimate.estimated, true);
    assert.equal(estimate.minutes, (3 * (10 + 180)) / 60);
  });

  it('deduces the session effort from the exercises, weighted by their sets', () => {
    const start = Date.UTC(2026, 10, 16, 18);
    const clocked = { startedAt: start, endedAt: start + 50 * 60000 };
    // Pull-ups at 2 RIR: RPE 8.
    assert.deepEqual(workoutLoad(workout({ ...clocked, logs: [pullUps] })), { load: 400, rpe: 8, assumedRpe: false });
    // 3 hang sets at RPE 9 and 2 pull-up sets at RPE 8: (27 + 16) / 5.
    const both = workout({ ...clocked, logs: [{ ...hangs, effortValue: 9 }, pullUps] });
    assert.equal(workoutRpe(both), 8.6);
    assert.equal(workoutLoad(both).load, 430);
    assert.deepEqual(workoutLoad(workout({ ...clocked, logs: [hangs] })), { load: 300, rpe: null, assumedRpe: true });
  });

  it('counts effective sets, time under tension and failures', () => {
    assert.equal(effectiveSets(hangs), 3);
    assert.equal(timeUnderTension(hangs), 28);
    const circuit = log({
      scheme: 'circuit',
      category: 'climbing',
      sets: [1, 1, 1, 2, 2, 2].map((round, index) => set({ setIndex: index + 1, roundIndex: round })),
    });
    assert.equal(effectiveSets(circuit), 2);
    // An hour of bouldering: the session row, then one row per climb without a duration.
    const free = log({
      scheme: 'free_duration',
      category: 'climbing',
      dosage: { ...dosage, totalDurationS: 3600 },
      sets: [set({ durationS: 3600 }), set({ setIndex: 2, grade: '6C' }), set({ setIndex: 3, grade: '7A' })],
    });
    assert.equal(effectiveSets(free), 6);
    const repeaters = log({ scheme: 'intervals', dosage: { ...dosage, reps: 6, onS: 7 }, sets: [set(), set({ setIndex: 2, repsDone: 4 })] });
    assert.equal(timeUnderTension(repeaters), 70);
    const result = failures([workout({ logs: [hangs, pullUps] })]);
    assert.equal(result.fails, 1);
    assert.equal(result.total, 5);
    assert.deepEqual(result.exercises.map((row) => row.name), ['Max hang']);
  });

  it('splits volume across muscles, grips and families', () => {
    const workouts = [workout({ logs: [hangs, pullUps] })];
    assert.deepEqual(
      muscleVolume(workouts).map((item) => [item.label, item.value]),
      [
        ['Forearm flexors', 3],
        ['Lats', 3.5],
      ].sort((a, b) => (b[1] as number) - (a[1] as number)),
    );
    assert.deepEqual(gripVolume(workouts).grips, [{ key: 'half_crimp', label: 'half_crimp', value: 28 }]);
    const totals = familyTotals(workouts, 70);
    assert.equal(totals.fingers.hangSeconds, 28);
    assert.equal(totals.fingers.avgLoadKg, 21);
    assert.equal(totals.fingers.avgPercentBw, 130);
    assert.equal(totals.strength.reps, 9);
    assert.equal(totals.strength.tonnageKg, 9 * 80);
    // Without bodyweight, a pull-up's tonnage is unknown.
    assert.equal(familyTotals(workouts, null).strength.tonnageKg, null);
  });

  it('compares grades across systems', () => {
    assert.equal(gradeLevel('7A'), gradeLevel('V6'));
    assert.equal(gradeLabel(gradeLevel('6B+')!, 'v_scale'), 'V4');
    assert.equal(gradeLevel('nope'), null);
    const climbs = log({
      category: 'climbing',
      scheme: 'slots',
      sets: [set({ grade: '6B' }), set({ setIndex: 2, grade: '7A' }), set({ setIndex: 3, grade: '8A', result: 'fail' })],
    });
    const totals = familyTotals([workout({ logs: [climbs] })], null).climbing;
    assert.equal(totals.climbs, 3);
    assert.equal(totals.sent, 2);
    assert.equal(gradeLabel(totals.maxGrade!, 'font'), '7A');
  });

  it('gives the acute : chronic ratio once there is enough history', () => {
    const start = Date.UTC(2026, 10, 1, 18);
    const session = (date: string, minutes: number) =>
      workout({ id: date, date, startedAt: start, endedAt: start + minutes * 60000, logs: [{ ...hangs, effortScale: 'rir', effortValue: 5 }] });
    const workouts = [
      session('2026-11-20', 60),
      session('2026-11-27', 60),
      session('2026-12-04', 60),
      session('2026-12-11', 120),
    ];
    const ratio = loadRatio(workouts, '2026-12-13', '2026-10-01');
    assert.equal(ratio.acute, 600);
    assert.equal(ratio.chronic, 375);
    assert.equal(ratio.ratio, 1.6);
    assert.equal(ratio.zone, 'high');
    assert.equal(loadRatio(workouts, '2026-12-13', '2026-12-01').ratio, null);
    assert.deepEqual([0.5, 1, 1.4, 2].map(loadZone), ['low', 'optimal', 'caution', 'high']);
  });

  it('builds weeks: calendar weeks and program weeks against the plan', () => {
    const weeks = calendarWeeks([workout({ date: '2026-12-08', logs: [hangs] })], '2026-12-13', 2);
    assert.deepEqual(weeks.map((week) => [week.monday, week.sets.fingers, week.sessions]), [
      ['2026-11-30', 0, 0],
      ['2026-12-07', 3, 1],
    ]);
    const planned = [workout({ week: 1, logs: [plannedLog({ ...hangs, loadKg: null })] })];
    const program = programWeeks([workout({ week: 1, logs: [hangs] })], planned, 2, 'done');
    assert.equal(program[0].plannedSets, 3);
    assert.equal(program[0].sets.fingers, 3);
    assert.equal(program[1].plannedSets, 0);
  });

  it('splits muscles and grips by week, from the logs or from the plan', () => {
    const planned = [
      workout({ week: 1, logs: [plannedLog({ ...hangs, loadKg: null })] }),
      workout({ week: 2, logs: [plannedLog({ ...pullUps, loadKg: null })] }),
    ];
    const done = programWeeks([workout({ week: 2, logs: [hangs] })], planned, 2, 'done');
    assert.deepEqual(done[0].muscles, []);
    assert.deepEqual(done[1].muscles.map((item) => [item.label, item.value]), [['Forearm flexors', 3], ['Lats', 1.5]]);
    assert.equal(done[1].grips.grips[0].value, 28);
    const plan = programWeeks([], planned, 2, 'planned');
    assert.deepEqual(plan[1].muscles.map((item) => [item.label, item.value]), [['Lats', 2]]);
    assert.deepEqual(plan[0].grips.grips, [{ key: 'half_crimp', label: 'half_crimp', value: 30 }]);
    // Weekly average of a total.
    assert.deepEqual(perWeek([{ key: 'a', label: 'Lats', value: 25 }], 4), [{ key: 'a', label: 'Lats', value: 6.3 }]);
    assert.equal(perWeek([{ key: 'a', label: 'Lats', value: 5 }], 0)[0].value, 5);
  });

  it('turns a prescription into the sets it plans', () => {
    const alternate = plannedLog({ ...hangs, side: 'alternate', loadKg: 5 });
    assert.equal(alternate.sets.length, 6);
    assert.equal(effectiveSets(alternate), 3);
    assert.equal(timeUnderTension(alternate), 60);
    assert.equal(alternate.targetLoadKg, 5);
    const circuit = plannedLog({ ...hangs, scheme: 'circuit', dosage: { ...dosage, rounds: 4, itemsPerRound: 4 }, loadKg: null });
    assert.equal(circuit.sets.length, 16);
    assert.equal(effectiveSets(circuit), 4);
  });

  it('compares the plan with what was done', () => {
    const planned = new Map([['ps1', [plannedLog({ ...hangs, loadKg: null })]], ['ps2', [plannedLog({ ...pullUps, loadKg: 10 })]]]);
    const done = workout({ id: 'w1', logs: [{ ...hangs, targetLoadKg: 22 }] });
    const result = planVsDone(
      [
        { status: 'done', date: '2026-12-01', workoutId: 'w1', plannedSessionId: 'ps1' },
        { status: 'missed', date: '2026-12-03', workoutId: null, plannedSessionId: 'ps2' },
        { status: 'planned', date: '2026-12-20', workoutId: null, plannedSessionId: 'ps2' },
      ],
      [done],
      planned,
      '2026-12-13',
    );
    assert.deepEqual(result.sessions, { done: 1, missed: 1, upcoming: 1, total: 3 });
    assert.deepEqual(result.volume, { done: 3, planned: 5 });
    assert.deepEqual(result.targets, { hit: 1, total: 1, avgGapKg: 0 });
  });

  it('finds test results before and after a period', () => {
    const ref = (measuredOn: string, valueKg: number, key = 'a') => ({
      exerciseId: 'ex:max-hang',
      exerciseName: 'Max hang',
      key,
      label: '20 mm',
      measuredOn,
      valueKg,
    });
    const changes = referenceChanges(
      [ref('2026-09-01', 10), ref('2026-10-30', 20), ref('2026-12-10', 26), ref('2026-11-10', 18, 'b')],
      '2026-11-02',
      '2026-12-20',
    );
    assert.deepEqual(changes.map((change) => [change.key, change.before.kg, change.after.kg, change.changeKg]), [
      ['a', 20, 26, 6],
    ]);
  });
});
