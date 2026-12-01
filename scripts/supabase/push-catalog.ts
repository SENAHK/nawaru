// Copies the exercise library from the code to the server, so devices pull it
// and programs written there can point at its exercises (docs/sync.md §2).
// Same rules as catalog-sql.ts: only rows that differ are written, and link
// rows the code no longer has get a deleted_at instead of being removed.
// Safe to re-run. Run with: npm run supabase:catalog

import { catalogRows, catalogTables } from '../../src/db/seed/catalog-rows';
import { adminClient, upsert } from './admin';
import { toServerRow } from './server-rows';

const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

type Row = Record<string, unknown>;

/** Same values on every column the code sets, and not removed. */
const same = (server: Row | undefined, wanted: Row) =>
  server != null && server.deleted_at == null && Object.keys(wanted).every((key) => server[key] === wanted[key]);

async function main() {
  const client = adminClient();
  const catalog = catalogRows();
  for (const key of catalogTables) {
    const table = snake(key);
    const wanted = (catalog[key] as Row[]).map((row) => toServerRow(table, row));
    const { data, error } = await client.from(table).select('*');
    if (error) throw new Error(`${table}: ${error.message}`);
    const server = new Map((data as Row[]).map((row) => [row.id as string, row]));
    const now = Date.now();

    const changed = wanted
      .filter((row) => !same(server.get(row.id as string), row))
      .map((row) => ({ ...row, deleted_at: null, updated_at: now }));
    if (changed.length > 0) await upsert(client, table, changed);

    let removed = 0;
    if (table.startsWith('exercise_')) {
      const keep = new Set(wanted.map((row) => row.id));
      const stale = [...server.values()].filter((row) => !keep.has(row.id) && row.deleted_at == null);
      for (const row of stale) {
        const { error: updateError } = await client
          .from(table)
          .update({ deleted_at: now, updated_at: now })
          .eq('id', row.id as string);
        if (updateError) throw new Error(`${table}: ${updateError.message}`);
      }
      removed = stale.length;
    }
    console.log(`${table.padEnd(20)} ${changed.length} written, ${removed} removed`);
  }
  console.log('Catalog up to date');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
