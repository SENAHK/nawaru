import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  durationFigure,
  groupByCategory,
  itemFigures,
  loadFigure,
  ringArcs,
  shortDosage,
  splitUnit,
  volumeLabel,
} from '../../src/features/film/figures';
import { nextTick } from '../../src/features/timer/rows';
import { canCut, cutPaths } from '../../src/features/film/glyphs';

const reps = { scheme: 'reps', sets: 4, reps: 8 } as const;
const arc = { scheme: 'free_duration', totalDurationS: 3600 } as const;

type Item = Parameters<typeof itemFigures>[0] & Parameters<typeof ringArcs>[0][number];
const item = (dosage: object, extra: Partial<Item> = {}) =>
  ({ dosage, loadKg: null, loadOnBodyweight: true, category: 'strength', state: 'todo', ...extra }) as Item;

describe('film figures', () => {
  it('sets the unit of a figure apart', () => {
    assert.deepEqual(splitUnit('+12.5 kg'), { value: '+12.5', unit: 'kg' });
    assert.deepEqual(splitUnit('62%'), { value: '62', unit: '%' });
    assert.deepEqual(splitUnit('45s'), { value: '45', unit: 's' });
    for (const text of ['BW', '6A+', '6h 20', '0.49', 'RPE 7.5', '3 / 4', '–']) {
      assert.deepEqual(splitUnit(text), { value: text });
      assert.ok(canCut(text));
    }
  });

  it('writes durations and loads', () => {
    assert.deepEqual(durationFigure('Hold', 45), { label: 'Hold', value: '45', unit: 's' });
    assert.deepEqual(durationFigure('Hold', 120), { label: 'Hold', value: '2', unit: 'min' });
    assert.equal(durationFigure('Hold', 150).value, '2:30');
    assert.equal(loadFigure(0, true).value, 'BW');
    assert.equal(loadFigure(-10, true).value, '−10');
    assert.equal(loadFigure(20, false).value, '20');
  });

  it('sums up an exercise and a session', () => {
    assert.deepEqual(itemFigures(item(reps, { loadKg: 35 })).map(({ value }) => value), ['4', '8', '+35']);
    assert.equal(shortDosage(item(reps).dosage), '4 × 8');
    assert.equal(shortDosage(item(arc).dosage), '60 min');
    assert.equal(volumeLabel([item(reps), item(arc)]), '4 sets + 60 min');
    assert.equal(volumeLabel([]), '');
  });

  it('groups by category in the order of the session', () => {
    const items = [item(reps, { category: 'fingers' }), item(reps), item(arc, { category: 'fingers' })];
    assert.deepEqual(groupByCategory(items).map((group) => [group.category, group.items.length]), [['fingers', 2], ['strength', 1]]);
  });

  it('closes the ring whatever the mix, one arc per set', () => {
    for (const items of [[item(reps)], [item(arc)], [item(reps, { state: 'done' }), item(arc)], Array.from({ length: 12 }, () => item(arc)).concat(item(reps))]) {
      const arcs = ringArcs(items);
      assert.ok(arcs.every(({ from, to }) => to > from));
      const last = arcs[arcs.length - 1];
      assert.ok(Math.abs(last.to + arcs[0].from - 360) < 3, `ends at ${last.to}`);
    }
    assert.equal(ringArcs([item(reps, { state: 'done' }), item(arc)]).filter(({ done }) => done).length, 4);
    assert.deepEqual(ringArcs([]), []);
  });

  it('cuts every word of the timer and keeps the same cut', () => {
    const words = ['HANG', 'PULL', 'GO', 'Rest', 'Get ready', 'Switch', 'LEFT', 'PAUSED', 'Quiz, box & jug 0123456789 +−.:'];
    for (const word of words) assert.ok(canCut(word), word);
    assert.deepEqual(cutPaths('DAY 2'), cutPaths('Day 2'));
    assert.ok(!canCut('★'));
  });

  it('taps a strength set from to do to done and back', () => {
    const done = nextTick({ done: false, result: 'success' }, false);
    assert.deepEqual([done, nextTick(done, false)], [
      { done: true, edited: true, result: 'success' },
      { done: false, edited: false, result: 'success' },
    ]);
  });

  it('taps a hang or a climb from to do to done, to failed, and back', () => {
    const done = nextTick({ done: false, result: 'success' }, true);
    const missed = nextTick(done, true);
    assert.deepEqual([done, missed, nextTick(missed, true)], [
      { done: true, edited: true, result: 'success' },
      { done: true, edited: true, result: 'fail' },
      { done: false, edited: false, result: 'success' },
    ]);
  });
});
