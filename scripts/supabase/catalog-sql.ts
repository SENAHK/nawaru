// SQL that brings the server's exercise library in line with the code
// (docs/sync.md §2). Devices pull every catalog row the server changes, so:
// - a row is written only when it differs from the server's (or was removed);
// - a row the code no longer has is not deleted but gets a deleted_at, which
//   reaches the devices like any change. Exercises are never removed: logs
//   may point at them.
// Run it with the Supabase connector (execute_sql) or print it:
//   npx tsx scripts/supabase/catalog-sql.ts

import { catalogRows, catalogTables } from '../../src/db/seed/catalog-rows';
import { toServerRow } from './server-rows';

const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const now = '(extract(epoch from now()) * 1000)::bigint';

function literal(value: unknown): string {
  if (value == null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  return `'${String(value).replace(/'/g, "''")}'`;
}

export function catalogSql(): string {
  const catalog = catalogRows();
  const statements = ['begin;'];
  for (const key of catalogTables) {
    const table = snake(key);
    const rows = (catalog[key] as Record<string, unknown>[]).map((row) => toServerRow(table, row));
    const columns = Object.keys(rows[0]);
    const values = columns.filter((column) => column !== 'id');
    const quoted = (prefix: string) => values.map((column) => `${prefix}"${column}"`).join(', ');
    statements.push(
      `insert into "${table}" as t (${columns.map((c) => `"${c}"`).join(', ')}) values\n` +
        rows.map((row) => `  (${columns.map((column) => literal(row[column])).join(', ')})`).join(',\n') +
        `\non conflict (id) do update set ${values.map((c) => `"${c}" = excluded."${c}"`).join(', ')}, ` +
        `"deleted_at" = null, "updated_at" = ${now}\n` +
        `where (${quoted('t.')}) is distinct from (${quoted('excluded.')}) or t."deleted_at" is not null;`,
    );
    if (table.startsWith('exercise_')) {
      statements.push(
        `update "${table}" set "deleted_at" = ${now}, "updated_at" = ${now}\n` +
          `where "deleted_at" is null and id not in (${rows.map((row) => literal(row.id)).join(', ')});`,
      );
    }
  }
  statements.push('commit;');
  return statements.join('\n\n') + '\n';
}

if (require.main === module) process.stdout.write(catalogSql());
