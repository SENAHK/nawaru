// A Supabase stand-in on PGlite: roles, auth.uid(), the project migrations and
// the exercise catalog. Lets the server SQL be tested without a network.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PGlite, type Transaction } from '@electric-sql/pglite';

import { toServerRow } from '../../scripts/supabase/server-rows';
import { catalogRows, catalogTables } from '../../src/db/seed/catalog-rows';

const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

export const userA = '00000000-0000-4000-8000-00000000000a';
export const userB = '00000000-0000-4000-8000-00000000000b';

const BOOTSTRAP = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  grant usage on schema auth to authenticated;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
  grant usage on schema public to authenticated;
`;

export async function createServer(): Promise<PGlite> {
  const pg = new PGlite();
  await pg.exec(BOOTSTRAP);
  await pg.query('insert into auth.users values ($1), ($2)', [userA, userB]);
  const dir = join(__dirname, '..', '..', 'supabase', 'migrations');
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.sql')).sort()) {
    await pg.exec(readFileSync(join(dir, file), 'utf8'));
  }
  const catalog = catalogRows();
  for (const key of catalogTables) {
    const table = snake(key);
    for (const row of catalog[key] as Record<string, unknown>[]) {
      const values = toServerRow(table, row);
      const columns = Object.keys(values);
      await pg.query(
        `insert into "${table}" (${columns.map((c) => `"${c}"`).join(', ')}) values (${columns
          .map((_, i) => `$${i + 1}`)
          .join(', ')})`,
        Object.values(values),
      );
    }
  }
  return pg;
}

/** Runs queries as a signed-in user, like a request carrying their JWT. */
export async function asUser<T>(
  pg: PGlite,
  userId: string | null,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return pg.transaction(async (tx) => {
    await tx.exec('set local role authenticated');
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? '']);
    return fn(tx);
  });
}

/** Calls an RPC as a user, like supabase.rpc(). */
export async function rpc<T>(pg: PGlite, userId: string | null, name: string, args: unknown): Promise<T> {
  return asUser(pg, userId, async (tx) => {
    const { rows } = await tx.query<{ result: T }>(`select public.${name}($1) as result`, [args]);
    return rows[0].result;
  });
}
