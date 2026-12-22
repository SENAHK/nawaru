// Coaching between two accounts (supabase/migrations/*_coaching.sql), on a
// PGlite stand-in: invitation, coach writes into the athlete's account, and
// everything a coach must not reach.

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import type { PGlite } from '@electric-sql/pglite';

import { asUser, createServer, rpc, userA, userB } from './pg';

type Row = { t: string; r: Record<string, unknown> };
type Pull = { rows: Row[]; cursor: number };
type Client = { link_id: string; athlete_account_id: string; athlete_name: string; coach_profile_id: string; status: string };

// Mike coaches userB; userC has no link with anyone.
const coach = userA;
const athlete = userB;
const userC = '00000000-0000-4000-8000-00000000000c';

const profile = (id: string, displayName: string): Row => ({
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

/** Calls an RPC with named arguments. */
async function call<T>(pg: PGlite, userId: string | null, name: string, args: Record<string, unknown> = {}): Promise<T> {
  return asUser(pg, userId, async (tx) => {
    const keys = Object.keys(args);
    const params = keys.map((key, i) => `${key} => $${i + 1}`).join(', ');
    const { rows } = await tx.query<{ result: T }>(`select public.${name}(${params}) as result`, Object.values(args));
    return rows[0].result;
  });
}

let pg: PGlite;
let coachProfileId: string;
let linkId: string;

// A program of the coach for the athlete, with one row of each coach table.
function coachProgram(updatedAt: number, name = 'Fingers block'): Row[] {
  const base = { created_at: 1, updated_at: updatedAt };
  return [
    { t: 'scheduled_session', r: { ...base, id: 'c-sch', enrollment_id: 'c-enr', planned_session_id: 'c-ses', scheduled_date: '2026-12-21' } },
    { t: 'prescription', r: { ...base, id: 'c-pre', planned_session_id: 'c-ses', exercise_id: 'ex:max-hang', sort: 0, sets: 5, load_mode: 'none', effort_scale: 'rpe', is_test: 0, notes: '' } },
    { t: 'program', r: { ...base, id: 'c-prog', owner_id: coachProfileId, athlete_id: 'b-athlete', name, is_template: 0, description: '', duration_days: 28 } },
    { t: 'program_phase', r: { ...base, id: 'c-pha', program_id: 'c-prog', name: 'Base', start_week: 1, end_week: 4, is_test: 0, sort: 0 } },
    { t: 'planned_session', r: { ...base, id: 'c-ses', program_id: 'c-prog', week_index: 1, day_of_week: 1, sort: 0, is_test: 0, notes: '' } },
    { t: 'progression_rule', r: { ...base, id: 'c-rul', program_id: 'c-prog', kind: 'add_load_per_week', value: 1 } },
    { t: 'enrollment', r: { ...base, id: 'c-enr', athlete_id: 'b-athlete', program_id: 'c-prog', start_date: '2026-12-21', status: 'active' } },
  ];
}

before(async () => {
  pg = await createServer();
  await pg.query('insert into auth.users values ($1)', [userC]);
  await rpc(pg, coach, 'sync_push', [profile('a-athlete', 'Mike')]);
  await rpc(pg, athlete, 'sync_push', [
    profile('b-athlete', 'Lea'),
    { t: 'program', r: { id: 'b-own', created_at: 1, updated_at: 1, owner_id: 'b-athlete', athlete_id: 'b-athlete', name: 'Mine', is_template: 0, description: '', duration_days: 7 } },
  ]);
});
after(async () => {
  await pg.close();
});

describe('coach invitation', () => {
  let code: string;

  it('needs a session and a finished onboarding', async () => {
    await assert.rejects(call(pg, null, 'create_coach_invite'), /permission denied|Not signed in/);
    await assert.rejects(call(pg, userC, 'create_coach_invite'), /Finish onboarding first/);
  });

  it('gives the coach a code that the coach cannot accept', async () => {
    code = await call<string>(pg, coach, 'create_coach_invite');
    assert.match(code, /^[0-9A-F]{8}$/);
    await assert.rejects(call(pg, coach, 'accept_coach_invite', { code }), /cannot coach yourself/);
  });

  it('refuses an athlete who has not finished onboarding', async () => {
    await assert.rejects(call(pg, userC, 'accept_coach_invite', { code }), /Finish onboarding first/);
  });

  it('links the accounts and writes the coach into the athlete account', async () => {
    const accepted = await call<{ link_id: string; coach_name: string }>(pg, athlete, 'accept_coach_invite', {
      code: ` ${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `,
    });
    assert.equal(accepted.coach_name, 'Mike');
    linkId = accepted.link_id;

    const pulled = await rpc<Pull>(pg, athlete, 'sync_pull', 0);
    const coachRow = pulled.rows.find((row) => row.t === 'user_profile' && row.r.is_coach === true);
    assert.equal(coachRow?.r.display_name, 'Mike');
    coachProfileId = coachRow!.r.id as string;
    const link = pulled.rows.find((row) => row.t === 'coach_athlete');
    assert.deepEqual([link?.r.coach_id, link?.r.athlete_id, link?.r.status], [coachProfileId, 'b-athlete', 'active']);
  });

  it('is single use', async () => {
    await assert.rejects(call(pg, athlete, 'accept_coach_invite', { code }), /Invalid or expired code/);
    await assert.rejects(call(pg, athlete, 'accept_coach_invite', { code: 'NOPE1234' }), /Invalid or expired code/);
  });

  it('refuses an expired code', async () => {
    const old = await call<string>(pg, coach, 'create_coach_invite');
    await pg.query(`update coach_invite set expires_at = now() - interval '1 minute' where code = $1`, [old]);
    await assert.rejects(call(pg, userC, 'accept_coach_invite', { code: old }), /Invalid or expired code/);
  });

  it('lists the athlete for the coach only', async () => {
    const clients = await call<Client[]>(pg, coach, 'coach_clients');
    assert.deepEqual(
      clients.map((c) => [c.athlete_account_id, c.athlete_name, c.coach_profile_id, c.status]),
      [[athlete, 'Lea', coachProfileId, 'active']],
    );
    assert.deepEqual(await call(pg, athlete, 'coach_clients'), []);
  });

  it('shows the link to both sides and lets nobody write it directly', async () => {
    const seen = async (userId: string) =>
      (await asUser(pg, userId, (tx) => tx.query('select id from coach_link'))).rows.length;
    assert.equal(await seen(coach), 1);
    assert.equal(await seen(athlete), 1);
    assert.equal(await seen(userC), 0);
    await assert.rejects(
      asUser(pg, userC, (tx) =>
        tx.query(
          `insert into coach_link (coach_account_id, athlete_account_id, coach_profile_id, athlete_profile_id) values ($1, $2, 'x', 'y')`,
          [userC, athlete],
        ),
      ),
    );
  });
});

describe('coach writes', () => {
  it('writes a program into the athlete account, in any order', async () => {
    const written = await call<number>(pg, coach, 'coach_push', { athlete, changes: JSON.stringify(coachProgram(10)) });
    assert.equal(written, 7);

    const { rows } = await pg.query<{ account_id: string }>(`select distinct account_id from program where id = 'c-prog'`);
    assert.deepEqual(rows, [{ account_id: athlete }]);
    const pulled = await rpc<Pull>(pg, athlete, 'sync_pull', 0);
    assert.ok(pulled.rows.some((row) => row.t === 'scheduled_session' && row.r.id === 'c-sch'));
  });

  it('keeps the newest version', async () => {
    await call(pg, coach, 'coach_push', { athlete, changes: JSON.stringify(coachProgram(5, 'Older')) });
    const { rows } = await pg.query<{ name: string }>(`select name from program where id = 'c-prog'`);
    assert.equal(rows[0].name, 'Fingers block');
  });

  it('reads back its programs, not the athlete own ones', async () => {
    const { rows } = await call<{ rows: Row[] }>(pg, coach, 'coach_pull', { athlete });
    assert.deepEqual(
      rows.map((row) => [row.t, row.r.id]).sort(),
      [
        ['enrollment', 'c-enr'],
        ['planned_session', 'c-ses'],
        ['prescription', 'c-pre'],
        ['program', 'c-prog'],
        ['program_phase', 'c-pha'],
        ['progression_rule', 'c-rul'],
        ['scheduled_session', 'c-sch'],
        ['user_profile', 'b-athlete'],
        ['user_profile', coachProfileId],
      ].sort(),
    );
    assert.equal('account_id' in rows[0].r, false);
  });

  it('refuses someone who is not the coach', async () => {
    await assert.rejects(call(pg, userC, 'coach_push', { athlete, changes: '[]' }), /Not the coach/);
    await assert.rejects(call(pg, userC, 'coach_pull', { athlete }), /Not the coach/);
    await assert.rejects(call(pg, athlete, 'coach_pull', { athlete: coach }), /Not the coach/);
  });

  it('refuses tables a coach does not write', async () => {
    const changes = JSON.stringify([{ t: 'workout', r: { id: 'w' } }]);
    await assert.rejects(call(pg, coach, 'coach_push', { athlete, changes }), /not written by coaches/);
  });

  it('cannot touch the athlete own program', async () => {
    const takeOver = [{ t: 'program', r: { id: 'b-own', created_at: 1, updated_at: 99, owner_id: coachProfileId, athlete_id: 'b-athlete', name: 'Hijack', is_template: 0, description: '', duration_days: 7 } }];
    await assert.rejects(call(pg, coach, 'coach_push', { athlete, changes: JSON.stringify(takeOver) }), /not yours/);
    const phase = [{ t: 'program_phase', r: { id: 'b-pha', created_at: 1, updated_at: 1, program_id: 'b-own', name: 'X', start_week: 1, end_week: 1, is_test: 0, sort: 0 } }];
    await assert.rejects(call(pg, coach, 'coach_push', { athlete, changes: JSON.stringify(phase) }), /not yours/);
    const { rows } = await pg.query<{ name: string }>(`select name from program where id = 'b-own'`);
    assert.equal(rows[0].name, 'Mine');
  });

  it('cannot give its program away or write a row id of another account', async () => {
    const giveAway = coachProgram(20).filter((row) => row.t === 'program');
    giveAway[0].r.owner_id = 'b-athlete';
    await assert.rejects(call(pg, coach, 'coach_push', { athlete, changes: JSON.stringify(giveAway) }), /not yours/);
    const foreign = coachProgram(20).filter((row) => row.t === 'program');
    foreign[0].r.id = 'a-own';
    await rpc(pg, coach, 'sync_push', [
      { t: 'program', r: { id: 'a-own', created_at: 1, updated_at: 1, owner_id: 'a-athlete', athlete_id: 'a-athlete', name: 'Mike', is_template: 0, description: '', duration_days: 7 } },
    ]);
    await assert.rejects(call(pg, coach, 'coach_push', { athlete, changes: JSON.stringify(foreign) }), /not yours/);
  });
});

describe('coach reads the logs', () => {
  const base = { created_at: 1, updated_at: 1 };
  type Logs = {
    first_logged_on: string | null;
    sessions: { id: string; title: string | null; own: boolean }[];
    workouts: { id: string }[];
    logs: Record<string, unknown>[];
    sets: Record<string, unknown>[];
    exercises: { id: string; hangboard: boolean }[];
  };
  const logs = (userId: string, since: string) => call<Logs>(pg, userId, 'coach_logs', { athlete, since });

  before(async () => {
    const workoutRow = (id: string, day: string, extra: Record<string, unknown> = {}): Row => ({
      t: 'workout',
      r: { ...base, id, athlete_id: 'b-athlete', performed_on: day, notes: '', ...extra },
    });
    const logRow = (id: string, workoutId: string): Row => ({
      t: 'exercise_log',
      r: { ...base, id, workout_id: workoutId, exercise_id: 'ex:max-hang', sort: 0, sets: 5, duration_s: 10, notes: '' },
    });
    const setRow = (id: string, logId: string, extra: Record<string, unknown> = {}): Row => ({
      t: 'set_log',
      r: { ...base, id, exercise_log_id: logId, set_index: 1, load_kg: 20, result: 'success', ...extra },
    });
    await rpc(pg, athlete, 'sync_push', [
      workoutRow('w-old', '2026-01-05'), logRow('l-old', 'w-old'), setRow('s-old', 'l-old'),
      workoutRow('w-plan', '2026-12-22', { scheduled_session_id: 'c-sch', notes: 'Felt good' }),
      logRow('l-plan', 'w-plan'), setRow('s-plan', 'l-plan'), setRow('s-gone', 'l-plan', { set_index: 2, deleted_at: 2 }),
      workoutRow('w-free', '2026-12-23'), logRow('l-free', 'w-free'), setRow('s-free', 'l-free'),
      workoutRow('w-gone', '2026-12-24', { deleted_at: 2 }),
    ]);
    // The coach trains too: their own logs never leak into a client's.
    await rpc(pg, coach, 'sync_push', [
      { t: 'workout', r: { ...base, id: 'w-coach', athlete_id: 'a-athlete', performed_on: '2026-12-22', notes: '' } },
    ]);
  });

  it('gives planned and free workouts since a date, without what was deleted', async () => {
    const found = await logs(coach, '2026-12-01');
    assert.deepEqual(found.workouts.map((row) => row.id), ['w-plan', 'w-free']);
    assert.deepEqual(found.logs.map((row) => row.id).sort(), ['l-free', 'l-plan']);
    assert.equal(found.sets.length, 2);
    assert.deepEqual(found.sessions.map((row) => [row.id, row.own]), [['c-sch', true]]);
    assert.deepEqual(found.exercises.map((row) => [row.id, row.hangboard]), [['ex:max-hang', true]]);
    assert.equal(found.first_logged_on, '2026-01-05');
    assert.equal('account_id' in found.logs[0], false);
  });

  it('refuses anyone but the coach', async () => {
    await assert.rejects(logs(userC, '2026-12-01'), /Not the coach/);
    await assert.rejects(call(pg, null, 'coach_logs', { athlete, since: '2026-12-01' }), /permission denied|Not signed in/);
    await assert.rejects(call(pg, athlete, 'coach_logs', { athlete: coach, since: '2026-12-01' }), /Not the coach/);
  });

  it('respects logs_visible', async () => {
    await pg.query(`update coach_athlete set logs_visible = false where account_id = $1`, [athlete]);
    await assert.rejects(logs(coach, '2026-12-01'), /does not share/);
    await pg.query(`update coach_athlete set logs_visible = true where account_id = $1`, [athlete]);
  });
});

describe('ending a link', () => {
  it('cuts the coach off and marks the link ended for the athlete', async () => {
    await assert.rejects(call(pg, userC, 'end_coach_link', { link_id: linkId }), /No such active link/);
    await call(pg, athlete, 'end_coach_link', { link_id: linkId });
    await assert.rejects(call(pg, coach, 'coach_pull', { athlete }), /Not the coach/);
    await assert.rejects(call(pg, coach, 'coach_logs', { athlete, since: '2026-12-01' }), /Not the coach/);
    const pulled = await rpc<Pull>(pg, athlete, 'sync_pull', 0);
    assert.equal(pulled.rows.find((row) => row.t === 'coach_athlete')?.r.status, 'ended');
    assert.ok(pulled.rows.some((row) => row.t === 'program' && row.r.id === 'c-prog'));
  });

  it('comes back with a new code, with the same coach profile', async () => {
    const code = await call<string>(pg, coach, 'create_coach_invite');
    await call(pg, athlete, 'accept_coach_invite', { code });
    const clients = await call<Client[]>(pg, coach, 'coach_clients');
    assert.deepEqual(
      clients.map((c) => [c.coach_profile_id, c.status]),
      [[coachProfileId, 'active']],
    );
    const { rows } = await call<{ rows: Row[] }>(pg, coach, 'coach_pull', { athlete });
    assert.ok(rows.some((row) => row.r.id === 'c-prog'));
  });
});
