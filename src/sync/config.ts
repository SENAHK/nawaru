// Public Supabase settings of the app (docs/sync.md §5). The publishable key
// is meant to ship in the app: row level security protects the data. The
// EXPO_PUBLIC_SUPABASE_* variables override these, e.g. for a test project.

export const supabaseConfig = {
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://lysjsoloyursvfqmcqek.supabase.co',
  publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_RoxEgq22sbkBMhd7Aprhiw_7_UmV-Ty',
};

// App Store review account (docs/sync.md §5): the only address that signs in
// with a password, because the reviewer cannot read a code sent by email. The
// user is created with a password in the Supabase dashboard.
export const reviewAccountEmail = 'review@nawaru.app';
