import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FREE, hiddenFromParam, hiddenToParam, isShown } from '@/features/calendar/filter';
import { categoryNames, categoryVolumes, sessionPieces } from '@/features/calendar/strips';

type Item = Parameters<typeof sessionPieces>[0]['items'][number];
const item = (category: Item['category'], sets: number, state: Item['state'] = 'todo'): Item => ({
  category,
  state,
  dosage: { scheme: 'reps', sets, reps: 8 } as Item['dosage'],
});
const hour = { category: 'climbing', state: 'todo', dosage: { scheme: 'free_duration', totalDurationS: 3600 } } as Item;

describe('session on the calendar', () => {
  it('gives one piece per category, as long as its sets', () => {
    const items = [item('warmup', 3), item('strength', 4), item('fingers', 6), item('strength', 5)];
    assert.deepEqual(sessionPieces({ status: 'planned', items }), [
      { category: 'warmup', look: 'todo', amount: 3 },
      { category: 'strength', look: 'todo', amount: 9 },
      { category: 'fingers', look: 'todo', amount: 6 },
    ]);
  });

  it('splits a category under way, and dashes what a finished or missed session left', () => {
    const items = [item('strength', 4, 'done'), item('strength', 5)];
    const looks = (status: 'in_progress' | 'done' | 'missed') => sessionPieces({ status, items }).map(({ look }) => look);
    assert.deepEqual(looks('in_progress'), ['done', 'todo']);
    assert.deepEqual(looks('done'), ['done', 'missed']);
    assert.deepEqual(sessionPieces({ status: 'missed', items: [item('fingers', 2)] })[0].look, 'missed');
  });

  it('keeps room for an exercise without sets, and none for an empty session', () => {
    assert.ok(sessionPieces({ status: 'planned', items: [hour] })[0].amount > 1);
    assert.deepEqual(sessionPieces({ status: 'done', items: [] }), []);
  });

  it('names the categories and their volume', () => {
    const items = [item('warmup', 3), item('climbing', 4), hour];
    assert.equal(categoryNames(items), 'Warm-up, climbing');
    assert.deepEqual(categoryVolumes(items), [
      { category: 'warmup', volume: '3' },
      { category: 'climbing', volume: '4 + 60 min' },
    ]);
  });

  it('carries the filter to the screen of a day', () => {
    const hidden = hiddenFromParam(hiddenToParam(new Set([FREE, 'p1'])));
    assert.ok(!isShown({ program: null }, hidden));
    assert.ok(isShown({ program: null }, hiddenFromParam('')));
  });
});
