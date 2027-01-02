// Rows of the log shown under the timer, and how timer results fill them
// (docs/timer.md §6).

import type { SetResult } from '@/db/enums';

import { climbRestS, setCount, sidesOf } from './build-steps';
import type { StepResult, StepSide, TimerDosage } from './types';

export type LogRow = {
  key: string;
  /** Set, round (circuit) or slot number. */
  setIndex: number;
  /** Climb number inside a circuit round. */
  itemIndex: number | null;
  side: StepSide | null;
  reps: number | null;
  durationS: number | null;
  loadKg: number | null;
  /** Grade of the climb (circuit, slots, free duration). */
  grade: string | null;
  result: SetResult;
  /** Done once the set has been performed (by the timer or by hand). */
  done: boolean;
  /** Values changed by hand are never overwritten by the timer. */
  edited: boolean;
  /** Passed without being done: left unticked and not saved. */
  skipped?: boolean;
};

const rowKey = (setIndex: number, side: StepSide | null, itemIndex: number | null) =>
  `${setIndex}:${side ?? '-'}:${itemIndex ?? '-'}`;

/** Rows for every planned set, pre-filled with the prescribed values. */
export function buildPlannedRows(dosage: TimerDosage, loadKg: number | null): LogRow[] {
  const rows: LogRow[] = [];
  const sides = sidesOf(dosage);
  const items = dosage.scheme === 'circuit' ? (dosage.itemsPerRound ?? 1) : 1;

  for (let setIndex = 1; setIndex <= setCount(dosage); setIndex++) {
    for (const side of sides) {
      for (let item = 1; item <= items; item++) {
        const itemIndex = dosage.scheme === 'circuit' ? item : null;
        rows.push({
          key: rowKey(setIndex, side, itemIndex),
          setIndex,
          itemIndex,
          side,
          reps: plannedReps(dosage),
          durationS: plannedDuration(dosage),
          loadKg,
          grade: null,
          result: 'success',
          done: false,
          edited: false,
        });
      }
    }
  }
  return rows;
}

/** The same boulders come back at every round: a grade holds for the next rounds. */
export const repeatsBoulders = (dosage: TimerDosage) => dosage.scheme === 'circuit' && climbRestS(dosage) == null;

/** Pre-fills the climbs of a circuit with the grades of the last time, by climb number. */
export function prefillGrades(rows: LogRow[], dosage: TimerDosage, lastGrades: (string | null)[]): LogRow[] {
  if (!repeatsBoulders(dosage)) return rows;
  return rows.map((row) => ({ ...row, grade: lastGrades[(row.itemIndex ?? 0) - 1] ?? null }));
}

/**
 * Grade of a climb. It also goes to the climbs of the same boulder that have
 * none, or still have its previous grade:
 * - boulder climbed several times: the other climbs of the round;
 * - same boulders at every round: this climb in the next rounds, unless it was
 *   done or changed by hand with a grade of its own.
 * They are not marked edited, so a climb never done is still dropped when the
 * timer stops.
 */
export function pickGrade(rows: LogRow[], dosage: TimerDosage, key: string, grade: string | null): LogRow[] {
  const picked = rows.find((row) => row.key === key);
  if (!picked) return rows;
  const sameBoulder = climbRestS(dosage) != null;
  const repeats = repeatsBoulders(dosage);
  return rows.map((row) => {
    if (row.key === key) return { ...row, grade, edited: true };
    if (row.side !== picked.side) return row;
    const follows = row.grade == null || row.grade === picked.grade;
    const sibling = sameBoulder && row.setIndex === picked.setIndex && follows;
    const nextRound =
      repeats &&
      row.itemIndex === picked.itemIndex &&
      row.setIndex > picked.setIndex &&
      (row.grade == null || (follows && !row.done && !row.edited));
    return sibling || nextRound ? { ...row, grade } : row;
  });
}

function plannedReps(dosage: TimerDosage): number | null {
  return dosage.scheme === 'reps' || dosage.scheme === 'intervals' ? (dosage.reps ?? null) : null;
}

function plannedDuration(dosage: TimerDosage): number | null {
  if (dosage.scheme === 'isometric') return dosage.durationS ?? null;
  if (dosage.scheme === 'free_duration') return dosage.totalDurationS ?? null;
  return null;
}

/** A climb checked on its own only fills its own row. */
const isResultOf = (result: StepResult, row: LogRow, dosage: TimerDosage) =>
  result.setIndex === row.setIndex &&
  result.side === row.side &&
  (dosage.scheme !== 'circuit' || result.repIndex == null || result.repIndex === row.itemIndex);

/**
 * Writes the timer results into the rows. A set skipped, or stopped before it
 * counts, stays unticked. With `final` (timer stopped), only ticked sets are
 * kept. `failable`: see `canFail`.
 */
export function applyTimerResults(
  rows: LogRow[],
  dosage: TimerDosage,
  results: StepResult[],
  final: boolean,
  failable: boolean,
): LogRow[] {
  const lastStartedSet = results.reduce((max, result) => Math.max(max, result.setIndex), 0);
  const short = failable ? 'fail' : 'success';

  const updated = rows.map((row): LogRow => {
    const own = results.filter((result) => isResultOf(result, row, dosage));
    // Not reached yet, or played again after Back.
    if (own.length === 0) return row.skipped ? { ...row, skipped: false, edited: false } : row;
    // Unticked by hand after the timer counted it.
    if (row.skipped && row.edited) return row;
    const [result] = own;

    switch (dosage.scheme) {
      case 'intervals': {
        const repsDone = own.filter((r) => r.completed).length;
        const closed = own.length >= (dosage.reps ?? 0) || final || lastStartedSet > row.setIndex;
        if (closed && repsDone === 0) return notDone(row);
        const complete = repsDone >= (dosage.reps ?? 0);
        return fill(row, { reps: repsDone, result: complete ? 'success' : short }, closed);
      }
      case 'isometric':
        if (result.skipped || (!result.completed && result.elapsedS === 0)) return notDone(row);
        return fill(row, { durationS: result.elapsedS, result: result.completed ? 'success' : short }, true);
      case 'free_duration':
        // Ended early, it still happened: only its time changes.
        return fill(row, { durationS: result.elapsedS, result: 'success' }, true);
      default:
        // reps, circuit, slots: done once checked; values stay as prescribed.
        return result.completed ? fill(row, { result: 'success' }, true) : notDone(row);
    }
  });

  return final ? updated.filter((row) => row.done) : updated;
}

function fill(row: LogRow, values: Partial<LogRow>, done: boolean): LogRow {
  const next = row.edited ? { ...row, done: row.done || done } : { ...row, ...values, done };
  return row.skipped ? { ...next, skipped: false } : next;
}

/** Passed without being done. A set ticked by hand stays ticked. */
const notDone = (row: LogRow): LogRow =>
  row.edited && row.done ? row : { ...row, result: 'success', done: false, skipped: true };

/** The set in progress: the first one neither done nor skipped. */
export function currentRowKey(rows: LogRow[]): string | null {
  return rows.find((row) => !row.done && !row.skipped)?.key ?? null;
}

/** Saved sets in their place among the planned ones: those missing were not done. */
export function mergeSavedRows(planned: LogRow[], saved: LogRow[]): LogRow[] {
  const keyOf = (row: LogRow) => rowKey(row.setIndex, row.side, row.itemIndex);
  const plannedKeys = new Set(planned.map(keyOf));
  const lastPlanned = planned.reduce((max, row) => Math.max(max, row.setIndex), 0);
  // Logged another way (other sides, other rounds): nothing to compare.
  if (saved.some((row) => row.setIndex <= lastPlanned && !plannedKeys.has(keyOf(row)))) return saved;
  const savedByKey = new Map(saved.map((row) => [keyOf(row), row]));
  return [
    ...planned.map((row) => savedByKey.get(keyOf(row)) ?? { ...row, skipped: true }),
    ...saved.filter((row) => !plannedKeys.has(keyOf(row))),
  ];
}

/** Adds one set (all its sides / climbs) after the last one. */
export function addSetRows(rows: LogRow[], dosage: TimerDosage, loadKg: number | null): LogRow[] {
  const nextCount = setCount(dosage) + 1;
  const template = buildPlannedRows(
    dosage.scheme === 'circuit' ? { ...dosage, rounds: nextCount } : { ...dosage, sets: nextCount },
    loadKg,
  );
  const previous = repeatsBoulders(dosage) ? rows.filter((row) => row.setIndex === nextCount - 1) : [];
  const added = template
    .filter((row) => row.setIndex === nextCount)
    .map((row) => ({
      ...row,
      grade: previous.find((same) => same.itemIndex === row.itemIndex && same.side === row.side)?.grade ?? null,
    }));
  return [...rows, ...added];
}

/** Removes the last set if it has not been performed. Returns null if it cannot be removed. */
export function removeLastSetRows(rows: LogRow[]): LogRow[] | null {
  const last = rows.reduce((max, row) => Math.max(max, row.setIndex), 0);
  if (last <= 1) return null;
  if (rows.some((row) => row.setIndex === last && row.done)) return null;
  return rows.filter((row) => row.setIndex !== last);
}

/** Free duration: adds a climb after the session row (the timer only uses set 1). */
export function addClimbRow(rows: LogRow[]): LogRow[] {
  const next = rows.reduce((max, row) => Math.max(max, row.setIndex), 1) + 1;
  return [
    ...rows,
    {
      key: `climb:${next}:${Date.now()}`,
      setIndex: next,
      itemIndex: null,
      side: null,
      reps: null,
      durationS: null,
      loadKg: null,
      grade: null,
      result: 'success',
      done: true,
      edited: true,
    },
  ];
}

/** Removes a free-duration climb and renumbers the following ones. */
export function removeClimbRow(rows: LogRow[], key: string): LogRow[] {
  const removed = rows.find((row) => row.key === key);
  if (!removed || removed.setIndex <= 1) return rows;
  return rows
    .filter((row) => row.key !== key)
    .map((row) => (row.setIndex > removed.setIndex ? { ...row, setIndex: row.setIndex - 1 } : row));
}

/** State of a set after a tap on its tick: to do, done, failed when it can be, to do. */
export function nextTick(
  { done, result }: Pick<LogRow, 'done' | 'result'>,
  failable: boolean,
): Pick<LogRow, 'done' | 'edited' | 'result'> {
  if (!done) return { done: true, edited: true, result: 'success' };
  if (failable && result === 'success') return { done: true, edited: true, result: 'fail' };
  return { done: false, edited: false, result: 'success' };
}

/** Taps the tick of a set. One the timer already passed stays unticked until the next tap. */
export function tapTick(row: LogRow, dosage: TimerDosage, results: StepResult[], failable: boolean): LogRow {
  const next = nextTick(row, failable);
  const passed = !next.done && results.some((result) => isResultOf(result, row, dosage));
  return { ...row, ...next, edited: next.edited || passed, skipped: passed };
}
