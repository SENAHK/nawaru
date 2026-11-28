// Supabase client for the app (docs/sync.md §5). Only the publishable key
// ships in the app; row level security limits it to the signed-in account.
// Settings in ./config; with an empty URL the app runs local only.

import 'react-native-url-polyfill/auto';
import 'expo-sqlite/localStorage/install';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { supabaseConfig } from './config';
import type { PullResult, SyncChange, SyncTransport } from './engine';

const { url, publishableKey } = supabaseConfig;

export const supabase: SupabaseClient | null =
  url && publishableKey
    ? createClient(url, publishableKey, {
        auth: {
          storage: localStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;

/** Sync RPCs over the network, with the current session. */
export function supabaseTransport(client: SupabaseClient): SyncTransport {
  return {
    async push(changes: SyncChange[]) {
      const { data, error } = await client.rpc('sync_push', { changes });
      if (error) throw new Error(error.message);
      return data as number;
    },
    async pull(since: number) {
      const { data, error } = await client.rpc('sync_pull', { since });
      if (error) throw new Error(error.message);
      return data as PullResult;
    },
  };
}
