import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { SessionSummary } from '@/db/queries/schedule';
import { addDays } from '@/lib/dates';
import { emptyDay, programProgress, weekPages, weekRings } from '@/features/today/summary';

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
  it('gives the day of month and counts its sessions', () => {
    const days = weekRings('2026-12-21', '2026-12-22', [
      session('2026-12-21', 'done'),
      session('2026-12-21', 'planned', 'blue'),
      session('2026-12-23', 'planned', null, true),
    ]);
    assert.equal(days[0].dayOfMonth, 21);
    assert.deepEqual([days[0].done, days[0].planned], [1, 2]);
    // A free workout not done yet counts for nothing.
    assert.deepEqual([days[2].done, days[2].planned], [0, 0]);
    assert.equal(days[1].isToday, true);
  });
});

describe('sessions left incomplete', () => {
  it('count once their day is over', () => {
    const days = weekRings('2026-12-21', '2026-12-22', [
      session('2026-12-21', 'in_progress'),
      session('2026-12-22', 'in_progress'),
    ]);
    assert.deepEqual([days[0].done, days[1].done], [1, 0]);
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

describe('emptyDay', () => {
  it('names the next session on a rest day, or invites to start a program', () => {
    assert.deepEqual(emptyDay(session('2026-12-23', 'planned'), true), { title: 'Rest day', subtitle: 'Next: Wed 23 Dec · Day 1' });
    assert.equal(emptyDay(null, true).subtitle, 'No session planned');
    assert.equal(emptyDay(null, false).title, 'Start a program');
  });
});

describe('programProgress', () => {
  // Four weeks from Monday 7 Dec, sessions on Tuesday and Sunday.
  const sessions = [1, 2, 3, 4].flatMap((week) =>
    [1, 6].map((day) => ({ date: addDays('2026-12-07', (week - 1) * 7 + day), week, done: week < 2 })),
  );
  const base = { today: '2026-12-21', startDate: '2026-12-07', paused: false, totalWeeks: 4, sessions, phases: [] };
  const phases = [
    { name: 'Force', startWeek: 1, endWeek: 3, isTest: false, isDeload: false },
    { name: 'Deload', startWeek: 4, endWeek: 4, isTest: false, isDeload: true },
  ];

  it('fills a segment per week and starts the week on Monday', () => {
    const progress = programProgress(base);
    assert.deepEqual([progress.done, progress.planned, progress.percent], [2, 8, 25]);
    assert.deepEqual(progress.weeks.map((week) => week.done), [1, 0, 0, 0]);
    assert.deepEqual(progress.weeks.map((week) => week.isCurrent), [false, false, true, false]);
    assert.deepEqual([progress.position, progress.upcoming], ['Week 3 of 4', 'Ends 3 Jan']);
  });

  it('names the phase and the next one, dated from its shifted sessions', () => {
    assert.deepEqual(
      [programProgress({ ...base, phases }).position, programProgress({ ...base, phases }).upcoming],
      ['Week 3 of 4 · Force', 'Deload in 1 wk'],
    );
    const shifted = sessions.map((item) => (item.week === 4 ? { ...item, date: addDays(item.date, 7) } : item));
    assert.equal(programProgress({ ...base, phases, sessions: shifted }).upcoming, 'Deload in 2 wk');
  });

  it('names the deload over the longer phase it sits in', () => {
    const inside = [{ ...phases[0], endWeek: 4 }, { ...phases[1], startWeek: 3, endWeek: 3 }];
    assert.equal(programProgress({ ...base, phases: inside }).position, 'Week 3 of 4 · Deload');
  });

  it('says when it starts, ends or is paused', () => {
    const upcoming = (today: string) => programProgress({ ...base, today }).upcoming;
    assert.equal(upcoming('2026-12-01'), 'Starts Mon 7 Dec');
    assert.equal(upcoming('2026-12-29'), 'Ends Sun');
    assert.equal(upcoming('2027-01-03'), 'Ends today');
    assert.equal(upcoming('2027-01-05'), 'Ended 3 Jan');
    assert.equal(programProgress({ ...base, paused: true }).upcoming, 'Paused');
    const early = programProgress({ ...base, today: '2026-12-01' });
    assert.equal(early.position, '4 weeks');
    assert.ok(early.weeks.every((week) => !week.isCurrent));
  });
});
