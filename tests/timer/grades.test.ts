import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { addSetRows, applyTimerResults, buildPlannedRows, pickGrade, prefillGrades } from '../../src/features/timer/rows';
import type { TimerDosage } from '../../src/features/timer/types';

const circuit: TimerDosage = { scheme: 'circuit', side: 'both', rounds: 3, itemsPerRound: 2 };
const grades = (rows: { grade: string | null }[]) => rows.map((row) => row.grade);

describe('grades of a circuit', () => {
  it('starts from the last time, in every round', () => {
    const rows = prefillGrades(buildPlannedRows(circuit, null), circuit, ['6A', null]);
    assert.deepEqual(grades(rows), ['6A', null, '6A', null, '6A', null]);
    assert.ok(rows.every((row) => !row.edited && !row.done));
    assert.deepEqual(grades(prefillGrades(rows, { ...circuit, offS: 30 }, ['7A'])), grades(rows));
  });

  it('carries a grade to the next rounds, not to one that has its own', () => {
    let rows = prefillGrades(buildPlannedRows(circuit, null), circuit, ['6A', '6B']);
    rows = pickGrade(rows, circuit, rows[4].key, '7A');
    rows = pickGrade(rows, circuit, rows[0].key, '6C');
    assert.deepEqual(grades(rows), ['6C', '6B', '6C', '6B', '7A', '6B']);
    assert.deepEqual(rows.map((row) => row.edited), [true, false, false, false, true, false]);
  });

  it('does not rewrite a round already done, but fills its missing grades', () => {
    const done = (last: (string | null)[]) => {
      const rows = prefillGrades(buildPlannedRows(circuit, null), circuit, last);
      return rows.map((row) => ({ ...row, done: true }));
    };
    let rows = done(['6A', null]);
    rows = pickGrade(rows, circuit, rows[0].key, '6C');
    rows = pickGrade(rows, circuit, rows[1].key, '7A');
    assert.deepEqual(grades(rows), ['6C', '7A', '6A', '7A', '6A', '7A']);
  });

  it('gives an added round the grades of the one before', () => {
    const rows = prefillGrades(buildPlannedRows(circuit, null), circuit, ['6A', '6B']);
    assert.deepEqual(grades(addSetRows(rows, circuit, null)).slice(6), ['6A', '6B']);
  });

  it('keeps the grades of the rounds done, and drops the others, when the timer stops', () => {
    const rows = prefillGrades(buildPlannedRows(circuit, null), circuit, ['6A', '6B']);
    const result = { stepIndex: 0, setIndex: 1, repIndex: null, side: null, elapsedS: 60, completed: true };
    assert.deepEqual(grades(applyTimerResults(rows, circuit, [result] as never, true, true)), ['6A', '6B']);
  });
});
