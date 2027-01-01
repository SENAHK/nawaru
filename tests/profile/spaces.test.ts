import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { SessionItem, SessionSummary } from '@/db/queries/schedule';
import { shownRings, todayText, trainingText, weekColumns } from '@/features/profile/spaces';

const MONDAY = '2026-12-28';
const item = (category: SessionItem['category'], sets: number, state: SessionItem['state']) =>
  ({ category, state, dosage: { sets } }) as SessionItem;
const session = (scheduledDate: string, status: SessionSummary['status'], items: SessionItem[], title = 'Max strength') => ({
  scheduledDate, status, items, title,
});
const client = (id: string) => ({ id, name: id, done: 0, planned: 0 });

describe('space cards', () => {
  it('shows the week: done, to do, and nothing for rest and missed days', () => {
    const columns = weekColumns(MONDAY, [
      session(MONDAY, 'done', [item('fingers', 5, 'done'), item('strength', 3, 'done')]),
      session('2026-12-29', 'missed', [item('fingers', 5, 'todo')]),
      session('2027-01-01', 'planned', [item('strength', 4, 'todo')]),
    ]);
    assert.deepEqual(columns.map(({ look }) => look), ['done', 'rest', 'rest', 'rest', 'todo', 'rest', 'rest']);
    assert.equal(columns[0].category, 'fingers');
    assert.ok(columns[0].amount > columns[4].amount);
  });

  it('says what today holds', () => {
    const today = session('2027-01-01', 'planned', []);
    assert.equal(todayText('2027-01-01', [today]), 'Max strength today');
    assert.equal(todayText('2027-01-01', [today, today]), '2 sessions today');
    assert.equal(todayText('2027-01-02', [today]), 'Rest day');
  });

  it('counts the clients, known or not', () => {
    assert.equal(trainingText(['a', 'b', 'c'].map(client)), 'Training 3 clients');
    assert.equal(trainingText([client('a')]), 'Training 1 client');
    assert.equal(trainingText([]), 'No clients yet');
    assert.equal(trainingText(null), 'My clients');
  });

  it('keeps three discs, the last one for the clients left out', () => {
    assert.deepEqual(shownRings(['a', 'b', 'c'].map(client)).more, 0);
    const { rings, more } = shownRings(['a', 'b', 'c', 'd', 'e'].map(client));
    assert.deepEqual([rings.length, more], [2, 3]);
  });
});
