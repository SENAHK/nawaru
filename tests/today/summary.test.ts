import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { SessionSummary } from '@/db/queries/schedule';
import { weekPages, weekRings } from '@/features/today/summary';

const session = (date: string, status: SessionSummary['status'], color: string | null = 'sage', free = false): SessionSummary => ({
  scheduledSessionId: free ? null : `s-${date}-${status}`,
  workoutId: free ? `w-${date}` : null,
  title: 'Day 1',
  isTest: false,
  scheduledDate: date,
  performedOn: null,
  status,
  program: free ? null : { id: 'p', name: 'Block', color, author: 'me', week: 1, day: 1 },
  items: [],
});

describe('weekRings', () => {
  it('gives the day of month and one dot per counted session', () => {
    const days = weekRings('2026-12-21', '2026-12-22', [
      session('2026-12-21', 'done'),
      session('2026-12-21', 'planned', 'blue'),
      session('2026-12-23', 'planned', null, true),
    ]);
    assert.equal(days[0].dayOfMonth, 21);
    assert.deepEqual(days[0].dots, ['sage', 'blue']);
    // A free workout not done yet counts for nothing.
    assert.deepEqual(days[2].dots, []);
    assert.equal(days[1].isToday, true);
  });
});

describe('weekPages', () => {
  it('titles each week and counts its sessions', () => {
    const pages = weekPages('2026-12-22', [session('2026-12-21', 'done'), session('2026-12-24', 'planned'), session('2026-12-14', 'missed')], 2, 1);
    assert.deepEqual(
      pages.map((page) => [page.monday, page.title, page.count, page.isCurrent]),
      [
        ['2026-12-07', '2 weeks ago', 'Nothing planned', false],
        ['2026-12-14', 'Last week', '0 / 1 sessions', false],
        ['2026-12-21', 'This week', '1 / 2 sessions', true],
        ['2026-12-28', 'Next week', 'Nothing planned', false],
      ],
    );
  });
});
