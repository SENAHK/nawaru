// Converts Drizzle rows (camelCase keys) to server rows (snake_case columns).
// Shared by the Mac scripts and the tests.

import { getTableConfig, type SQLiteTable } from 'drizzle-orm/sqlite-core';

import { drizzleTables } from './schema-sql';

const tables = drizzleTables();

/** Drizzle table of a SQL table name. */
export function tableOf(name: string): SQLiteTable {
  const table = tables.get(name);
  if (!table) throw new Error(`Unknown table ${name}`);
  return table;
}

/** camelCase Drizzle row → snake_case server row. Undefined values are left out. */
export function toServerRow(name: string, row: Record<string, unknown>): Record<string, unknown> {
  const table = tableOf(name) as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const column of getTableConfig(tableOf(name)).columns) {
    const key = Object.keys(table).find((candidate) => table[candidate] === column);
    if (key && row[key] !== undefined) out[column.name] = row[key];
  }
  return out;
}
