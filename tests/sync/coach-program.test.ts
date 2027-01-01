// The coach's program editor (src/features/coaching/program-draft.ts) against
// the server RPCs on PGlite: create, edit and remove, as the client sees it.

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import type { PGlite } from '@electric-sql/pglite';

import type { CoachRow } from '../../src/features/coaching/api';
import {
  canMoveStartDate,
  copyWeekForward,
  draftFromRows,
  draftProblems,
  newProgramDraft,
  programRows,
  setDeloadWeek,
  setWeeks,
  type ClientLink,
  type ExerciseInfo,
  type ProgramDraft,
} from '../../src/features/coaching/program-draft';
import { snapEffort } from '../../src/lib/effort';
import { asUser, createServer, rpc, userA, userB } from './pg';

type Row = Record<string, unknown>;

const coach = userA;
const athlete = userB;

const profile = (id: string, displayName: string) => ({
  t: 'user_profile',
  r: {
    id,
    created_at: 1,
    updated_at: 1,
    display_name: displayName,
    is_coach: 0,
    weight_unit: 'kg',
    boulder_grade_system: 'font',
    route_grade_system: 'french',
    prep_countdown_s: 10,
    side_switch_rest_s: 8,
    theme: 'dark',
    timer_sounds_enabled: 1,
    timer_volume: 100,
    haptics_enabled: 1,
  },
});

async function call<T>(pg: PGlite, userId: string, name: string, args: Record<string, unknown> = {}): Promise<T> {
  return asUser(pg, userId, async (tx) => {
    const keys = Object.keys(args);
    const params = keys.map((key, i) => `${key} => $${i + 1}`).join(', ');
    const { rows } = await tx.query<{ result: T }>(`select public.${name}(${params}) as result`, Object.values(args));
    return rows[0].result;
  });
}

const exercises = new Map<string, ExerciseInfo>([
  ['ex:max-hang', { loadOnBodyweight: true, unilateral: false }],
  ['ex:weighted-pull-ups', { loadOnBodyweight: true, unilateral: false }],
  ['ex:pistol-squat', { loadOnBodyweight: true, unilateral: true }],
]);

let pg: PGlite;
let link: ClientLink;
let counter = 0;
const newId = () => `id-${++counter}`;

const pull = async () => (await call<{ rows: CoachRow[] }>(pg, coach, 'coach_pull', { athlete })).rows;
const athleteRows = async (table: string) =>
  (await pg.query<Row>(`select * from ${table} where account_id = $1 and deleted_at is null`, [athlete])).rows;

async function save(draft: ProgramDraft, today: string, now: number) {
  const rows = programRows(draft, { link, exercises, existing: await pull(), now, today, newId });
  if (rows.length > 0) await call(pg, coach, 'coach_push', { athlete, changes: JSON.stringify(rows) });
  return rows;
}

before(async () => {
  pg = await createServer();
  await rpc(pg, coach, 'sync_push', [profile('a-athlete', 'Mike')]);
  await rpc(pg, athlete, 'sync_push', [profile('b-athlete', 'Lea')]);
  const code = await call<string>(pg, coach, 'create_coach_invite');
  await call(pg, athlete, 'accept_coach_invite', { code });
  const [client] = await call<{ coach_profile_id: string; athlete_profile_id: string }[]>(pg, coach, 'coach_clients');
  link = { coachProfileId: client.coach_profile_id, athleteProfileId: client.athlete_profile_id };
});
after(async () => {
  await pg.close();
});

describe('coach program editor', () => {
  let draft: ProgramDraft;

  it('lists what blocks saving', () => {
    draft = newProgramDraft({ id: 'prog', enrollmentId: 'enr' }, '2026-12-21', '#9A7DD4');
    assert.deepEqual(draftProblems(draft), ['Give the program a name.', 'Add at least one session.']);
  });

  it('creates the program, its enrollment and every scheduled session', async () => {
    draft = {
      ...setWeeks(draft, 3),
      name: 'Fingers',
      sessions: [
        {
          id: 's1',
          week: 1,
          day: 1,
          name: 'Hangs',
          notes: '',
          items: [
            { id: 'p1', exerciseId: 'ex:max-hang', dosage: { sets: 6, durationS: 10, restBetweenSetsS: 180 }, loadKg: 5, effortScale: 'rpe', targetEffort: 8.5, notes: '' },
            { id: 'p2', exerciseId: 'ex:weighted-pull-ups', dosage: { sets: 3, reps: 5, restBetweenSetsS: 120 }, loadKg: -10, effortScale: 'rir', targetEffort: null, notes: 'Band' },
          ],
        },
      ],
    };
    assert.deepEqual(draftProblems(draft), []);
    draft = copyWeekForward(draft, 1, newId);
    assert.equal(draft.sessions.length, 3);

    await save(draft, '2026-12-20', 100);
    assert.equal((await athleteRows('program'))[0].owner_id, link.coachProfileId);
    assert.equal((await athleteRows('planned_session')).length, 3);
    assert.equal((await athleteRows('prescription')).length, 6);
    const dates = (await athleteRows('scheduled_session')).map((row) => row.scheduled_date).sort();
    assert.deepEqual(dates, ['2026-12-21', '2026-12-28', '2027-01-04']);
    const [enrollment] = await athleteRows('enrollment');
    assert.deepEqual([enrollment.start_date, enrollment.athlete_id], ['2026-12-21', 'b-athlete']);
    const pullUp = (await athleteRows('prescription')).find((row) => row.id === 'p2');
    assert.deepEqual([pullUp?.load_mode, pullUp?.load_value], ['assisted', 10]);
    assert.deepEqual([pullUp?.effort_scale, pullUp?.target_effort], ['rir', null]);
    const hangs = (await athleteRows('prescription')).find((row) => row.id === 'p1');
    assert.deepEqual([hangs?.effort_scale, hangs?.target_effort], ['rpe', 8.5]);
  });

  it('reads back the same draft', async () => {
    const back = draftFromRows('prog', await pull());
    assert.equal(back.name, 'Fingers');
    assert.equal(back.weeks, 3);
    assert.equal(back.startDate, '2026-12-21');
    assert.deepEqual(back.sessions[0].items.map((item) => [item.id, item.loadKg, item.effortScale, item.targetEffort]), [
      ['p1', 5, 'rpe', 8.5],
      ['p2', -10, 'rir', null],
    ]);
  });

  it('writes nothing when nothing changed', async () => {
    const back = draftFromRows('prog', await pull());
    assert.deepEqual(await save(back, '2026-12-20', 200), []);
  });

  it('flags deload weeks, and touches nothing else', async () => {
    const phases = async () => (await athleteRows('program_phase')).map((row) => [row.name, row.start_week, row.end_week, row.is_deload]);
    const flag = async (weeks: [number, boolean][], now: number) => {
      const back = weeks.reduce((draft, [week, on]) => setDeloadWeek(draft, week, on), draftFromRows('prog', await pull()));
      return (await save(back, '2026-12-20', now)).map((row) => row.t);
    };
    assert.deepEqual(await flag([[3, true], [2, true]], 210), ['program_phase']);
    assert.deepEqual(await phases(), [['Deload', 2, 3, true]]);
    assert.deepEqual(draftFromRows('prog', await pull()).deloadWeeks, [2, 3]);
    assert.deepEqual(await flag([], 211), []);
    assert.deepEqual(setWeeks(draftFromRows('prog', await pull()), 2).deloadWeeks, [2]);
    await flag([[1, true], [2, false]], 212);
    assert.deepEqual((await phases()).sort(), [['Deload', 1, 1, true], ['Deload', 3, 3, true]]);
    await flag([[1, false], [3, false]], 213);
    assert.deepEqual(await phases(), []);
  });

  it('edits in place: moved, removed and new sessions, upcoming dates only', async () => {
    let back = draftFromRows('prog', await pull());
    const [week1, week2, week3] = [1, 2, 3].map((week) => back.sessions.find((session) => session.week === week)!);
    back = {
      ...back,
      sessions: [
        // Week 1 already happened: its removal keeps the past date.
        { ...week2, day: 3, items: week2.items.slice(0, 1) },
        week3,
        { id: 's-new', week: 3, day: 5, name: '', notes: '', items: [{ ...week3.items[0], id: 'p-new' }] },
      ],
    };
    // The client shifted week 3 by one week on their side.
    await pg.query(
      `update scheduled_session set scheduled_date = '2027-01-11' where planned_session_id = $1`,
      [week3.id],
    );

    await save(back, '2026-12-27', 300);
    const sessions = await athleteRows('planned_session');
    assert.deepEqual(sessions.map((row) => row.id).sort(), [week2.id, week3.id, 's-new'].sort());
    const dates = new Map((await athleteRows('scheduled_session')).map((row) => [row.planned_session_id, row.scheduled_date]));
    assert.equal(dates.get(week1.id), '2026-12-21');
    assert.equal(dates.get(week2.id), '2026-12-30');
    assert.equal(dates.get(week3.id), '2027-01-11');
    assert.equal(dates.get('s-new'), '2027-01-08');
    const removed = await pg.query<Row>(`select deleted_at from prescription where id = $1`, [week2.items[1].id]);
    assert.equal(removed.rows[0].deleted_at, 300);
    const [program] = await athleteRows('program');
    assert.equal(program.updated_at, 100);
  });

  it('keeps fields the simple editor does not show', async () => {
    await pg.query(`update prescription set edge_mm = 20, grip_type = 'half_crimp' where id = 'p-new'`);
    const back = draftFromRows('prog', await pull());
    const item = back.sessions.flatMap((session) => session.items).find((entry) => entry.id === 'p-new')!;
    item.dosage = { ...item.dosage, sets: 8 };
    await save(back, '2026-12-27', 400);
    const [row] = (await pg.query<Row>(`select sets, edge_mm, grip_type from prescription where id = 'p-new'`)).rows;
    assert.deepEqual([row.sets, row.edge_mm, row.grip_type], [8, 20, 'half_crimp']);
  });

  it('changes and clears a target effort, 0 RIR included', async () => {
    const targets: (number | null)[] = [0, null];
    for (const [index, target] of targets.entries()) {
      const back = draftFromRows('prog', await pull());
      const item = back.sessions.flatMap((session) => session.items).find((entry) => entry.id === 'p-new')!;
      item.targetEffort = target;
      const pushed = await save(back, '2026-12-27', 410 + index);
      assert.deepEqual(pushed.map((row) => [row.t, row.r.id]), [['prescription', 'p-new']]);
      const [row] = (await pg.query<Row>(`select target_effort from prescription where id = 'p-new'`)).rows;
      assert.equal(row.target_effort, target);
    }
  });

  it('sets the side from the exercise, on new and saved prescriptions', () => {
    const item = { dosage: { sets: 3, reps: 5 }, loadKg: null, effortScale: 'rir', targetEffort: null, notes: '' } as const;
    const sided: ProgramDraft = {
      ...newProgramDraft({ id: 'sides', enrollmentId: 'enr-sides' }, '2026-12-21', '#9A7DD4'),
      sessions: [
        {
          id: 'legs',
          week: 1,
          day: 1,
          name: '',
          notes: '',
          items: [
            { ...item, id: 'pistol', exerciseId: 'ex:pistol-squat' },
            { ...item, id: 'pull', exerciseId: 'ex:weighted-pull-ups' },
          ],
        },
      ],
    };
    const options = { link, exercises, now: 1, today: '2026-12-20', newId };
    const sides = (rows: CoachRow[]) =>
      rows.filter((row) => row.t === 'prescription').map((row) => [row.r.id, row.r.side]);
    const created = programRows(sided, { ...options, existing: [] });
    assert.deepEqual(sides(created), [['pistol', 'alternate'], ['pull', 'both']]);
    // Saved before the side was set: fixed at the next save.
    const existing = created.map((row) => (row.r.id === 'pistol' ? { ...row, r: { ...row.r, side: null } } : row));
    assert.deepEqual(sides(programRows(sided, { ...options, existing })), [['pistol', 'alternate']]);
  });

  it('snaps a typed target to the scale', () => {
    assert.deepEqual([snapEffort('rir', 2.4), snapEffort('rpe', 7.6), snapEffort('feel', 9)], [2, 7.5, 5]);
  });

  it('shortens the program and drops the sessions past the end', async () => {
    const back = setWeeks(draftFromRows('prog', await pull()), 2);
    await save(back, '2026-12-27', 500);
    const [program] = await athleteRows('program');
    assert.equal(program.duration_days, 14);
    assert.ok((await athleteRows('planned_session')).every((row) => Number(row.week_index) <= 2));
  });

  it('moves the start until the client logs a session, client shifts and past dates included', async () => {
    const pullAll = () => call<{ rows: CoachRow[]; logged_enrollments: string[] }>(pg, coach, 'coach_pull', { athlete });
    const draftOf = async () => draftFromRows('prog', await pull());
    const datesOf = async () => {
      const weeks = new Map((await draftOf()).sessions.map((session) => [session.id, session]));
      return (await athleteRows('scheduled_session')).flatMap((row) => {
        const session = weeks.get(String(row.planned_session_id));
        return session ? [[session.week, session.day, row.scheduled_date]] : [];
      });
    };

    let data = await pullAll();
    let current = await draftOf();
    assert.equal(canMoveStartDate(current, data.rows, data.logged_enrollments), true);
    // Today is past every session of the new dates.
    await save({ ...current, startDate: '2026-12-14' }, '2027-02-01', 600);
    assert.equal((await athleteRows('enrollment'))[0].start_date, '2026-12-14');
    assert.deepEqual(await datesOf(), [[2, 3, '2026-12-23']]);

    // A workout only opened does not lock the start; a logged set does.
    const [scheduled] = (await athleteRows('scheduled_session')).filter((row) => row.scheduled_date === '2026-12-23');
    await pg.query(
      `insert into workout (id, athlete_id, scheduled_session_id, performed_on, account_id)
       values ('w1', 'b-athlete', $1, '2026-12-23', $2)`,
      [scheduled.id, athlete],
    );
    assert.deepEqual((await pullAll()).logged_enrollments, []);
    await pg.query(`update workout set started_at = 1 where id = 'w1'`);
    data = await pullAll();
    current = await draftOf();
    assert.deepEqual(data.logged_enrollments, ['enr']);
    assert.equal(canMoveStartDate(current, data.rows, data.logged_enrollments), false);
    await assert.rejects(save({ ...current, startDate: '2026-12-28' }, '2026-12-20', 700), /already logged a session/);
    assert.equal((await athleteRows('enrollment'))[0].start_date, '2026-12-14');
    // The rest of the program can still be edited.
    await save({ ...current, name: 'Renamed' }, '2026-12-20', 800);
    assert.equal((await athleteRows('program'))[0].name, 'Renamed');
  });
});
