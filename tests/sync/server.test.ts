// Server side of the sync (supabase/migrations), on a PGlite stand-in:
// schema parity with SQLite, row level security, push and pull RPCs.

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import type { PGlite } from '@electric-sql/pglite';
import { getTableConfig } from 'drizzle-orm/sqlite-core';

import { catalogTableNames, drizzleTables } from '../../scripts/supabase/schema-sql';
import { catalogTables, syncedTables } from '../../src/sync/tables';
import { asUser, createServer, rpc, userA, userB } from './pg';

type Pull = { rows: { t: string; r: Record<string, unknown> }[]; cursor: number };

const profile = (id: string, updatedAt: number, displayName: string) => ({
  t: 'user_profile',
  r: {
    id,
    created_at: 1,
    updated_at: updatedAt,
    deleted_at: null,
    display_name: displayName,
    is_coach: 0,
    bodyweight_kg: 66,
    weight_unit: 'kg',
    boulder_grade_system: 'font',
    route_grade_system: 'french',
    prep_countdown_s: 10,
    side_switch_rest_s: 10,
    theme: 'dark',
    timer_sounds_enabled: 1,
    timer_volume: 100,
    haptics_enabled: 1,
  },
});

let pg: PGlite;

before(async () => {
  pg = await createServer();
});
after(async () => {
  await pg.close();
});

describe('server schema', () => {
  it('has the same columns as SQLite, plus the owner and cursor on synced tables', async () => {
    const tables = drizzleTables();
    for (const name of [...catalogTableNames, ...syncedTables]) {
      const { rows } = await pg.query<{ column_name: string }>(
        `select column_name from information_schema.columns where table_schema = 'public' and table_name = $1`,
        [name],
      );
      const server = rows.map((row) => row.column_name).sort();
      const local = getTableConfig(tables.get(name)!).columns.map((column) => column.name);
      const extra = (syncedTables as readonly string[]).includes(name) ? ['account_id', 'server_xid'] : ['server_xid'];
      assert.deepEqual(server, [...local, ...extra].sort(), name);
    }
  });

  it('lists the same synced tables as the app', async () => {
    const { rows } = await pg.query<{ tables: string[] }>('select public.sync_tables() as tables');
    assert.deepEqual(rows[0].tables, [...syncedTables]);
  });

  it('lists the same catalog tables as the app', async () => {
    const { rows } = await pg.query<{ tables: string[] }>('select public.catalog_tables() as tables');
    assert.deepEqual(rows[0].tables, [...catalogTables]);
  });

  it('holds the exercise catalog, readable by a signed-in user', async () => {
    const rows = await asUser(pg, userA, (tx) => tx.query(`select id from exercise where id = 'ex:max-hang'`));
    assert.equal(rows.rows.length, 1);
  });
});

describe('sync RPCs', () => {
  let cursor = 0;

  it('refuses a caller without a session', async () => {
    await assert.rejects(rpc(pg, null, 'sync_pull', 0), /Not signed in/);
    await assert.rejects(rpc(pg, null, 'sync_push', []), /Not signed in/);
  });

  it('stores pushed rows under the caller and returns them on pull', async () => {
    const written = await rpc<number>(pg, userA, 'sync_push', [profile('p-a', 100, 'Mike')]);
    assert.equal(written, 1);

    const pulled = await rpc<Pull>(pg, userA, 'sync_pull', 0);
    assert.equal(pulled.rows.length, 1);
    assert.deepEqual(
      [pulled.rows[0].t, pulled.rows[0].r.id, pulled.rows[0].r.is_coach, pulled.rows[0].r.display_name],
      ['user_profile', 'p-a', false, 'Mike'],
    );
    assert.equal('account_id' in pulled.rows[0].r, false);
    assert.ok(pulled.cursor > 0);
    cursor = pulled.cursor;

    const { rows } = await pg.query<{ account_id: string }>(`select account_id from user_profile where id = 'p-a'`);
    assert.equal(rows[0].account_id, userA);
  });

  it('pulls nothing new after the cursor, then only what changed', async () => {
    assert.equal((await rpc<Pull>(pg, userA, 'sync_pull', cursor)).rows.length, 0);
    await rpc(pg, userA, 'sync_push', [profile('p-a', 200, 'Mike R')]);
    const pulled = await rpc<Pull>(pg, userA, 'sync_pull', cursor);
    assert.deepEqual(
      pulled.rows.map((row) => row.r.display_name),
      ['Mike R'],
    );
  });

  it('keeps the newest version: an older write is skipped', async () => {
    const written = await rpc<number>(pg, userA, 'sync_push', [profile('p-a', 150, 'Old name')]);
    assert.equal(written, 0);
    const { rows } = await pg.query<{ display_name: string }>(`select display_name from user_profile where id = 'p-a'`);
    assert.equal(rows[0].display_name, 'Mike R');
  });

  it('keeps accounts apart', async () => {
    const pulled = await rpc<Pull>(pg, userB, 'sync_pull', 0);
    assert.equal(pulled.rows.length, 0);
    // Another account cannot take over a row id.
    await assert.rejects(rpc(pg, userB, 'sync_push', [profile('p-a', 999, 'Hijack')]));
    const { rows } = await pg.query<{ display_name: string }>(`select display_name from user_profile where id = 'p-a'`);
    assert.equal(rows[0].display_name, 'Mike R');
  });

  it('refuses tables that are not synced', async () => {
    await assert.rejects(rpc(pg, userA, 'sync_push', [{ t: 'exercise', r: { id: 'ex:x' } }]), /not synced/);
  });

  it('accepts a batch in any order thanks to deferred foreign keys', async () => {
    const program = {
      t: 'program',
      r: {
        id: 'prog-1',
        created_at: 1,
        updated_at: 1,
        owner_id: 'coach-1',
        athlete_id: 'p-a',
        is_template: 0,
        name: 'Block',
        description: '',
        duration_days: 7,
      },
    };
    const coach = profile('coach-1', 1, 'Simone');
    coach.r.is_coach = 1;
    const written = await rpc<number>(pg, userA, 'sync_push', [program, coach]);
    assert.equal(written, 2);
  });
});

describe('catalog RPC', () => {
  it('refuses a caller without a session', async () => {
    await assert.rejects(rpc(pg, null, 'catalog_pull', 0), /Not signed in/);
  });

  it('gives the whole catalog the first time, the same to every account', async () => {
    const a = await rpc<Pull>(pg, userA, 'catalog_pull', 0);
    const b = await rpc<Pull>(pg, userB, 'catalog_pull', 0);
    const exercises = a.rows.filter((row) => row.t === 'exercise');
    const { rows } = await pg.query<{ n: number }>('select count(*)::int as n from exercise');
    assert.equal(exercises.length, rows[0].n);
    assert.equal(b.rows.length, a.rows.length);
    assert.equal('server_xid' in a.rows[0].r, false);
    assert.ok(a.cursor > 0);
  });

  it('then only the rows written since, a removal included', async () => {
    const { cursor } = await rpc<Pull>(pg, userA, 'catalog_pull', 0);
    assert.equal((await rpc<Pull>(pg, userA, 'catalog_pull', cursor)).rows.length, 0);

    await pg.query(`update exercise set name = 'Max hangs (10s)' where id = 'ex:max-hang'`);
    await pg.query(`update exercise_measure set deleted_at = 1 where id = 'exs:max-hang:edge'`);
    const pulled = await rpc<Pull>(pg, userA, 'catalog_pull', cursor);
    assert.deepEqual(
      pulled.rows.map((row) => [row.t, row.r.id]),
      [
        ['exercise', 'ex:max-hang'],
        ['exercise_measure', 'exs:max-hang:edge'],
      ],
    );
    assert.equal(pulled.rows[1].r.deleted_at, 1);
  });

  it('cannot be written by a signed-in user', async () => {
    await assert.rejects(
      asUser(pg, userA, (tx) => tx.query(`update exercise set name = 'Hijack' where id = 'ex:max-hang'`)),
    );
    await assert.rejects(rpc(pg, userA, 'sync_push', [{ t: 'exercise', r: { id: 'ex:x' } }]), /not synced/);
  });
});
