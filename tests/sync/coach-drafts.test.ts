// Program drafts of a coach (supabase/migrations/*_coach_drafts.sql) on PGlite.

import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';

import type { PGlite } from '@electric-sql/pglite';

import { asUser, createServer, userA, userB } from './pg';

let pg: PGlite;
before(async () => {
  pg = await createServer();
});

// What PostgREST runs for an upsert.
const write = (user: string, id: string, name: string, updatedAt: number, deletedAt: number | null = null) =>
  asUser(pg, user, (tx) =>
    tx.query(
      `insert into coach_program_draft (id, athlete_account_id, content, updated_at, deleted_at)
       values ($1, null, $2, $3, $4)
       on conflict (id) do update set athlete_account_id = excluded.athlete_account_id, content = excluded.content,
         updated_at = excluded.updated_at, deleted_at = excluded.deleted_at`,
      [id, { name }, updatedAt, deletedAt],
    ),
  );
const names = (user: string | null) =>
  asUser(pg, user, async (tx) => {
    const { rows } = await tx.query<{ name: string }>(
      `select content->>'name' as name from coach_program_draft where deleted_at is null order by id`,
    );
    return rows.map((row) => row.name);
  });

describe('coach drafts', () => {
  it('holds several drafts, seen by their coach only', async () => {
    await write(userA, 'd1', 'Fingers', 10);
    await write(userA, 'd2', 'Power', 10);
    assert.deepEqual(await names(userA), ['Fingers', 'Power']);
    assert.deepEqual(await names(userB), []);
    assert.deepEqual(await names(null), []);
  });

  it('refuses a write on the draft of someone else', async () => {
    await assert.rejects(write(userB, 'd1', 'Stolen', 99), /row-level security/);
    await assert.rejects(
      asUser(pg, userB, (tx) =>
        tx.query(`insert into coach_program_draft (id, coach_account_id, content, updated_at) values ('d3', $1, '{}', 1)`, [userA]),
      ),
      /row-level security/,
    );
    await assert.rejects(asUser(pg, userA, (tx) => tx.query('delete from coach_program_draft')), /permission denied/);
  });

  it('ignores an older copy, and does not bring back a deleted draft', async () => {
    await write(userA, 'd1', 'Fingers v2', 20);
    await write(userA, 'd1', 'Old', 15);
    assert.deepEqual(await names(userA), ['Fingers v2', 'Power']);
    await write(userA, 'd1', 'Fingers v2', 30, 30);
    await write(userA, 'd1', 'Old', 25);
    assert.deepEqual(await names(userA), ['Power']);
  });
});
