// Coaching RPCs between two accounts (docs/sync.md §6). Online only: a phone
// holds one account, so coach screens read and write the server directly.

import type { SupabaseClient } from '@supabase/supabase-js';

import { supabase } from '@/sync/supabase';

import type { ClientLogsPayload } from './history';

export type CoachClient = {
  link_id: string;
  athlete_account_id: string;
  athlete_profile_id: string;
  coach_profile_id: string;
  athlete_name: string | null;
  status: 'active' | 'ended';
  created_at: string;
};

export type CoachRow = { t: string; r: Record<string, unknown> };

export class CoachingError extends Error {}

function client(): SupabaseClient {
  if (!supabase) throw new CoachingError('Coaching needs an account: this app runs without a server.');
  return supabase;
}

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().rpc(name, args);
  if (error) throw new CoachingError(error.message);
  return data as T;
}

/** A one-time code for a new client, valid 7 days. */
export const createCoachInvite = () => call<string>('create_coach_invite');

/** Links this account to the coach who made the code. */
export const acceptCoachInvite = (code: string) =>
  call<{ link_id: string; coach_name: string }>('accept_coach_invite', { code });

/** Ends a link, as the coach or as the athlete. */
export const endCoachLink = (linkId: string) => call<null>('end_coach_link', { link_id: linkId });

/** This account's clients, newest first. */
export const listCoachClients = () => call<CoachClient[]>('coach_clients');

export type ClientData = {
  rows: CoachRow[];
  /** Enrollments with a session already logged: their start date is fixed. */
  logged_enrollments: string[];
};

/** The coach's programs for a client and everything under them. */
export const pullClient = (athleteAccountId: string) =>
  call<ClientData>('coach_pull', { athlete: athleteAccountId });

/** Everything a client logged since a date, and their sessions planned from then on. */
export const pullClientLogs = (athleteAccountId: string, since: string) =>
  call<ClientLogsPayload>('coach_logs', { athlete: athleteAccountId, since });

/** Writes rows into a client's account, in the sync row format. */
export const pushToClient = (athleteAccountId: string, changes: CoachRow[]) =>
  call<number>('coach_push', { athlete: athleteAccountId, changes });

/** The active link of this account, as the athlete, with one of its coaches. */
export async function findAthleteLink(coachProfileId: string): Promise<string | null> {
  const { data, error } = await client()
    .from('coach_link')
    .select('id')
    .eq('coach_profile_id', coachProfileId)
    .eq('status', 'active')
    .maybeSingle();
  if (error) throw new CoachingError(error.message);
  return (data as { id: string } | null)?.id ?? null;
}

/** Invite codes are shown as XXXX-XXXX. */
export const formatInviteCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** Keeps the characters of a code typed or pasted by the athlete. */
export const normalizeInviteCode = (text: string) =>
  text
    .toUpperCase()
    .replace(/[^0-9A-F]/g, '')
    .slice(0, 8);
