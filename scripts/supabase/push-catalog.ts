// Copies the exercise library from the code to the server, so programs
// written there can point at exercises (docs/sync.md §2). Safe to re-run.
// Run with: npm run supabase:catalog

import { catalogRows, catalogTables } from '../../src/db/seed/catalog-rows';
import { adminClient, upsert } from './admin';
import { toServerRow } from './server-rows';

const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

async function main() {
  const client = adminClient();
  const catalog = catalogRows();
  for (const key of catalogTables) {
    const table = snake(key);
    const rows = (catalog[key] as Record<string, unknown>[]).map((row) => toServerRow(table, row));
    await upsert(client, table, rows);
    console.log(`${table.padEnd(20)} ${rows.length} rows`);
  }
  console.log('Catalog up to date');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
