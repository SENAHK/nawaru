// SQL that brings the server's exercise library in line with the code
// (docs/sync.md §2): upserts every catalog row, removes link rows the code
// no longer has. Run it with the Supabase connector (execute_sql) or print it:
//   npx tsx scripts/supabase/catalog-sql.ts

import { catalogRows, catalogTables } from '../../src/db/seed/catalog-rows';
import { toServerRow } from './server-rows';

const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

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
    const updates = columns.filter((column) => column !== 'id').map((column) => `"${column}" = excluded."${column}"`);
    statements.push(
      `insert into "${table}" (${columns.map((c) => `"${c}"`).join(', ')}) values\n` +
        rows.map((row) => `  (${columns.map((column) => literal(row[column])).join(', ')})`).join(',\n') +
        `\non conflict (id) do update set ${updates.join(', ')}, "updated_at" = (extract(epoch from now()) * 1000)::bigint;`,
    );
    if (table.startsWith('exercise_')) {
      statements.push(
        `delete from "${table}" where id not in (${rows.map((row) => literal(row.id)).join(', ')});`,
      );
    }
  }
  statements.push('commit;');
  return statements.join('\n\n') + '\n';
}

if (require.main === module) process.stdout.write(catalogSql());
