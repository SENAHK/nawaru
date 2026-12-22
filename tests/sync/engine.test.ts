// End to end sync: two devices (SQLite) and the server (PGlite stand-in).
// Device A is the app's own database, driven by the real queries; device B
// starts empty, like a second phone signing into the same account.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';

import type { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import { db as deviceA, schema, type Database } from '../../src/db/client';
import { loadLogSession, saveLog } from '../../src/db/queries/log';
import { completeOnboarding } from '../../src/db/queries/profile';
import { ensureWorkout, findExerciseLog, getScheduledSessions } from '../../src/db/queries/schedule';
import { seedDatabase, syncCatalog } from '../../src/db/seed';
import { adoptAccount, readSyncState, syncOnce, type SyncTransport } from '../../src/sync/engine';
import { buildPlannedRows } from '../../src/features/timer/rows';
import { mondayOf, today } from '../../src/lib/dates';
import { enrollInDemoProgram } from '../fixtures/demo-program';
import { createServer, rpc, userA, userB } from './pg';

function prepare(database: Database) {
  const dir = join(__dirname, '..', '..', 'drizzle');
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.sql')).sort()) {
    for (const statement of readFileSync(join(dir, file), 'utf8').split('--> statement-breakpoint')) {
      if (statement.trim()) database.run(statement);
    }
  }
  database.run('PRAGMA foreign_keys = ON');
  seedDatabase(database);
  syncCatalog(database);
}

const count = (database: Database, table: string) =>
  database.all<{ n: number }>(sql`select count(*) as n from ${sql.identifier(table)}`)[0].n;

let pg: PGlite;
let deviceB: Database;
const transport = (userId: string): SyncTransport => ({
  push: (changes) => rpc(pg, userId, 'sync_push', changes),
  pull: (since) => rpc(pg, userId, 'sync_pull', since),
  pullCatalog: (since) => rpc(pg, userId, 'catalog_pull', since),
});

before(async () => {
  pg = await createServer();
  prepare(deviceA);
  deviceB = drizzle(openDatabaseSync('device-b'), { schema });
  prepare(deviceB);
});
after(async () => {
  await pg.close();
});

describe('sync between two devices', () => {
  it('uploads the data of a device whose account is new on the server', async () => {
    completeOnboarding({ displayName: 'Mike', weightUnit: 'kg', boulderGradeSystem: 'font', routeGradeSystem: 'french', bodyweightKg: 66 });
    enrollInDemoProgram(mondayOf(today()));
    const [session] = getScheduledSessions({ from: mondayOf(today()), to: mondayOf(today()) });
    const workoutId = ensureWorkout(session.scheduledSessionId!, true);
    const logId = findExerciseLog(workoutId, session.items[1].key)!;
    const log = loadLogSession(logId)!;
    saveLog(logId, buildPlannedRows(log.dosage, 20).map((row) => ({ ...row, done: true })), log.details, 'font');
    assert.ok(readSyncState(deviceA).pending > 0);

    assert.equal(await adoptAccount(deviceA, transport(userA), userA), 'uploaded');
    assert.equal(readSyncState(deviceA).pending, 0);
    const { rows } = await pg.query<{ n: number }>(`select count(*)::int as n from set_log`);
    assert.equal(rows[0].n, count(deviceA, 'set_log'));
  });

  it('downloads the account on a second device, replacing its local data', async () => {
    assert.equal(await adoptAccount(deviceB, transport(userA), userA), 'downloaded');
    for (const table of ['user_profile', 'program', 'scheduled_session', 'workout', 'exercise_log', 'set_log', 'reference']) {
      assert.equal(count(deviceB, table), count(deviceA, table), table);
    }
    assert.equal(readSyncState(deviceB).pending, 0, 'pulled rows are not queued again');
    assert.deepEqual(deviceB.all(sql`PRAGMA foreign_key_check`), []);
    assert.equal(await adoptAccount(deviceB, transport(userA), userA), 'same-account');
  });

  it('carries an edit from one device to the other', async () => {
    deviceB.run(sql`update set_log set load_kg = 22, updated_at = ${Date.now() + 1000} where set_index = 1`);
    assert.ok(readSyncState(deviceB).pending > 0);
    await syncOnce(deviceB, transport(userA));
    await syncOnce(deviceA, transport(userA));
    const [row] = deviceA.all<{ load_kg: number }>(sql`select load_kg from set_log where set_index = 1`);
    assert.equal(row.load_kg, 22);
    assert.equal(readSyncState(deviceA).pending, 0);
  });

  it('keeps the most recent edit when both devices change the same row', async () => {
    const t = Date.now() + 5000;
    deviceA.run(sql`update user_profile set bodyweight_kg = 65, updated_at = ${t} where is_coach = 0`);
    deviceB.run(sql`update user_profile set bodyweight_kg = 67, updated_at = ${t + 10} where is_coach = 0`);
    await syncOnce(deviceA, transport(userA));
    await syncOnce(deviceB, transport(userA));
    await syncOnce(deviceA, transport(userA));
    for (const device of [deviceA, deviceB]) {
      const [row] = device.all<{ bodyweight_kg: number }>(sql`select bodyweight_kg from user_profile where is_coach = 0`);
      assert.equal(row.bodyweight_kg, 67);
    }
  });

  it('brings a program written on the server by a script to the device', async () => {
    const [athlete] = deviceA.all<{ id: string }>(sql`select id from user_profile where is_coach = 0`);
    await pg.query(
      `insert into program (id, owner_id, athlete_id, name, duration_days, account_id)
       values ('script-program', $1, $1, 'From the Mac', 7, $2)`,
      [athlete.id, userA],
    );
    await syncOnce(deviceA, transport(userA));
    const rows = deviceA.all<{ name: string }>(sql`select name from program where id = 'script-program'`);
    assert.deepEqual(rows.map((row) => row.name), ['From the Mac']);
  });

  it('receives the catalog from the server, which wins over the code from then on', async () => {
    assert.ok(readSyncState(deviceA).catalogCursor > 0, 'the catalog came with the first sync');

    // An exercise added and another one renamed on the server, without an app update.
    await pg.query(
      `insert into exercise (id, slug, name, category, dosage_scheme, default_effort_scale)
       values ('ex:server-only', 'server-only', 'Server-only exercise', 'strength', 'reps', 'rir')`,
    );
    await pg.query(
      `insert into exercise_measure (id, exercise_id, measure) values ('exs:server-only:load', 'ex:server-only', 'load')`,
    );
    await pg.query(`update exercise set name = 'Renamed on the server' where id = 'ex:max-hang'`);
    // A program pointing at the new exercise, in the same sync.
    const [athlete] = deviceA.all<{ id: string }>(sql`select id from user_profile where is_coach = 0`);
    await pg.exec(
      `insert into program (id, owner_id, athlete_id, name, duration_days, account_id)
         values ('catalog-program', $1, $1, 'Uses a new exercise', 7, $2);
       insert into planned_session (id, program_id, week_index, day_of_week, name, account_id)
         values ('catalog-session', 'catalog-program', 1, 1, 'Day 1', $2);
       insert into prescription (id, planned_session_id, exercise_id, effort_scale, sets, reps, load_mode, account_id)
         values ('catalog-rx', 'catalog-session', 'ex:server-only', 'rir', 3, 5, 'none', $2);`.replace(/\$1/g, `'${athlete.id}'`).replace(/\$2/g, `'${userA}'`),
    );

    await syncOnce(deviceA, transport(userA));
    const names = (id: string) => deviceA.all<{ name: string }>(sql`select name from exercise where id = ${id}`).map((r) => r.name);
    assert.deepEqual(names('ex:server-only'), ['Server-only exercise']);
    assert.deepEqual(names('ex:max-hang'), ['Renamed on the server']);
    assert.equal(deviceA.all(sql`select 1 from prescription where id = 'catalog-rx'`).length, 1);
    assert.deepEqual(deviceA.all(sql`PRAGMA foreign_key_check`), []);

    // The next launch aligns the catalog with the code: the server's version stays.
    syncCatalog(deviceA);
    assert.deepEqual(names('ex:max-hang'), ['Renamed on the server']);
    assert.equal(deviceA.all(sql`select 1 from exercise_measure where id = 'exs:server-only:load'`).length, 1);
  });

  it('wipes local data when another account signs in on the device', async () => {
    assert.equal(await adoptAccount(deviceB, transport(userB), userB), 'uploaded');
    assert.equal(count(deviceB, 'workout'), 0);
    assert.equal(deviceB.all(sql`select 1 from user_profile where is_coach = 0`).length, 0);
    assert.equal(readSyncState(deviceB).userId, userB);
    // Account A's data on the server is untouched.
    const { rows } = await pg.query<{ n: number }>(`select count(*)::int as n from workout where account_id = $1`, [userA]);
    assert.ok(rows[0].n > 0);
  });
});
