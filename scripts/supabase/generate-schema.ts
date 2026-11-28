// Writes the Postgres schema migration from src/db/schema.ts.
// Run with: npm run supabase:schema
// Only for the initial schema: later changes get their own hand-written
// migration, and tests/sync/server.test.ts checks both schemas still match.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { schemaSql } from './schema-sql';

const file = join(__dirname, '..', '..', 'supabase', 'migrations', '20261128120000_schema.sql');
writeFileSync(file, schemaSql());
console.log(`Written ${file}`);
