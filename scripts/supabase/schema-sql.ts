// Postgres DDL for the Supabase project, derived from the Drizzle SQLite
// schema so the two never drift (docs/sync.md §4). Pure: returns SQL text.
//
// - Same tables and columns, types mapped to Postgres.
// - Synced tables get `account_id` (owner account), `server_xid` (writing
//   transaction, the pull cursor) and row level security limited to the
//   signed-in account.
// - Catalog tables are readable by any signed-in user, written by scripts only.
// - Foreign keys are deferred to commit, so a batch can arrive in any order.

import { getTableConfig, SQLiteSyncDialect, type SQLiteColumn, type SQLiteTable } from 'drizzle-orm/sqlite-core';

import * as schema from '../../src/db/schema';
import { syncedTables } from '../../src/sync/tables';

export const catalogTableNames = [
  'muscle',
  'equipment',
  'exercise',
  'exercise_muscle',
  'exercise_equipment',
  'exercise_measure',
  'exercise_media',
] as const;

const LOCAL_ONLY = new Set(['active_timer', 'sync_outbox', 'sync_state']);

const dialect = new SQLiteSyncDialect();
const q = (name: string) => `"${name}"`;
const NOW_MS = '(extract(epoch from now()) * 1000)::bigint';

/** Every Drizzle table by SQL name. */
export function drizzleTables(): Map<string, SQLiteTable> {
  const tables = new Map<string, SQLiteTable>();
  for (const value of Object.values(schema)) {
    if (value && typeof value === 'object' && Symbol.for('drizzle:IsDrizzleTable') in value) {
      const table = value as SQLiteTable;
      tables.set(getTableConfig(table).name, table);
    }
  }
  return tables;
}

export function pgType(column: SQLiteColumn): string {
  switch (column.columnType) {
    case 'SQLiteText':
      return 'text';
    case 'SQLiteBoolean':
      return 'boolean';
    case 'SQLiteInteger':
    case 'SQLiteTimestamp':
      return 'bigint';
    case 'SQLiteReal':
      return 'double precision';
    default:
      throw new Error(`No Postgres type for ${column.name} (${column.columnType})`);
  }
}

function pgDefault(column: SQLiteColumn): string | null {
  if (column.name === 'created_at' || column.name === 'updated_at') return NOW_MS;
  if (!column.hasDefault || column.default === undefined) return null;
  const value = column.default;
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return `'${value.replace(/'/g, "''")}'`;
  throw new Error(`Unsupported default on ${column.name}`);
}

function checkSql(table: string, value: Parameters<SQLiteSyncDialect['sqlToQuery']>[0]): string {
  const { sql, params } = dialect.sqlToQuery(value);
  if (params.length > 0) throw new Error(`CHECK with parameters on ${table}`);
  // Drizzle qualifies columns with the table name; Postgres CHECKs do not need it.
  return sql.replaceAll(`"${table}".`, '');
}

function tableSql(table: SQLiteTable, synced: boolean): string {
  const config = getTableConfig(table);
  const name = config.name;
  const lines: string[] = [];

  for (const column of config.columns) {
    const parts = [q(column.name), pgType(column)];
    if (column.primary) parts.push('primary key');
    if (column.notNull && !column.primary) parts.push('not null');
    const fallback = pgDefault(column);
    if (fallback) parts.push(`default ${fallback}`);
    if (column.isUnique) parts.push('unique');
    lines.push(parts.join(' '));
  }
  if (synced) {
    lines.push('"account_id" uuid not null default auth.uid() references auth.users (id) on delete cascade');
    lines.push(`"server_xid" xid8 not null default pg_current_xact_id()`);
  }
  for (const fk of config.foreignKeys) {
    const ref = fk.reference();
    const target = getTableConfig(ref.foreignTable).name;
    lines.push(
      `foreign key (${ref.columns.map((c) => q(c.name)).join(', ')}) references ${q(target)} (${ref.foreignColumns
        .map((c) => q(c.name))
        .join(', ')}) deferrable initially deferred`,
    );
  }
  for (const check of config.checks) {
    lines.push(`constraint ${q(check.name)} check (${checkSql(name, check.value)})`);
  }

  const statements = [`create table ${q(name)} (\n  ${lines.join(',\n  ')}\n);`];
  for (const index of config.indexes) {
    const { name: indexName, columns, unique } = index.config;
    const cols = columns.map((c) => q((c as SQLiteColumn).name)).join(', ');
    statements.push(`create ${unique ? 'unique ' : ''}index ${q(indexName)} on ${q(name)} (${cols});`);
  }

  statements.push(`alter table ${q(name)} enable row level security;`);
  if (synced) {
    statements.push(
      `create index ${q(`${name}_sync_idx`)} on ${q(name)} ("account_id", "server_xid");`,
      `create trigger ${q(`${name}_server_xid`)} before update on ${q(name)} for each row execute function public.stamp_server_xid();`,
      `create policy ${q(`${name}_own`)} on ${q(name)} for all to authenticated using ("account_id" = (select auth.uid())) with check ("account_id" = (select auth.uid()));`,
      `grant select, insert, update on ${q(name)} to authenticated;`,
    );
  } else {
    statements.push(
      `create policy ${q(`${name}_read`)} on ${q(name)} for select to authenticated using (true);`,
      `grant select on ${q(name)} to authenticated;`,
    );
  }
  return statements.join('\n');
}

/** The full schema migration. */
export function schemaSql(): string {
  const tables = drizzleTables();
  const expected = new Set<string>([...catalogTableNames, ...syncedTables, ...LOCAL_ONLY]);
  for (const name of tables.keys()) {
    if (!expected.has(name)) throw new Error(`Table ${name} is neither catalog, synced nor local: classify it`);
  }

  const parts = [
    '-- Generated by scripts/supabase/generate-schema.ts from src/db/schema.ts. Do not edit by hand.',
    '',
    `-- Every write records its transaction. A pull returns the rows written at or
-- after the snapshot xmin of the previous pull, so a row committed late is
-- never skipped (docs/sync.md §4).`,
    `create function public.stamp_server_xid() returns trigger language plpgsql set search_path = '' as $$
begin
  new.server_xid := pg_current_xact_id();
  return new;
end;
$$;`,
  ];
  for (const name of catalogTableNames) parts.push('', tableSql(tables.get(name)!, false));
  for (const name of syncedTables) parts.push('', tableSql(tables.get(name)!, true));
  return parts.join('\n') + '\n';
}
