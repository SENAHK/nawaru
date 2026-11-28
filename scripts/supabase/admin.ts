// Supabase client for the Mac scripts, with the SECRET key (bypasses row level
// security). Reads SUPABASE_URL and SUPABASE_SECRET_KEY from .env, which git
// ignores. Never import this from the app.

import { webcrypto } from 'node:crypto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { setRandomSource } from '../../src/db/ids';

setRandomSource((count) => webcrypto.getRandomValues(new Uint8Array(count)));

export function adminClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error('Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env (see .env.example).');
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Supabase account id of an email. */
export async function accountIdOf(client: SupabaseClient, email: string): Promise<string> {
  for (let page = 1; ; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const user = data.users.find((candidate) => candidate.email?.toLowerCase() === email.toLowerCase());
    if (user) return user.id;
    if (data.users.length < 200) throw new Error(`No account for ${email}: they must sign in to the app once.`);
  }
}

/** Upserts rows into a table, failing loudly. */
export async function upsert(client: SupabaseClient, table: string, rows: Record<string, unknown>[]): Promise<void> {
  for (let start = 0; start < rows.length; start += 500) {
    // Undefined values become null so every row of a batch sends the same columns.
    const batch = rows
      .slice(start, start + 500)
      .map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value ?? null])));
    const { error } = await client.from(table).upsert(batch, { onConflict: 'id' });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}
