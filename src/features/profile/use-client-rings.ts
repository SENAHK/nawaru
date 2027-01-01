import 'expo-sqlite/localStorage/install';

import { cachedClients, listSince, loadClients, type ClientSummary } from '@/features/coaching/client-data';
import { clientWeek } from '@/features/coaching/history';
import { useRemote } from '@/features/coaching/use-remote';
import { mondayOf } from '@/lib/dates';
import { useToday } from '@/lib/use-today';

import type { ClientRing } from './spaces';

// The last answer stays on the phone: the card is not empty while it loads, or
// without network. Dropped with the account (`clearClientRings`).
const KEY = 'nawaru.client-rings';
// Absent when Expo evaluates the routes in Node at build time.
const storage = (globalThis as { localStorage?: Storage }).localStorage;

type Saved = { monday: string; clients: ClientRing[] };

function readSaved(monday: string): ClientRing[] | null {
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? 'null') as Saved | null;
    if (!saved) return null;
    // Another week: the clients still hold, not what they did.
    return saved.monday === monday ? saved.clients : saved.clients.map((client) => ({ ...client, done: 0, planned: 0 }));
  } catch {
    return null;
  }
}

export const clearClientRings = () => storage?.removeItem(KEY);

function ringsOf(clients: ClientSummary[], today: string): ClientRing[] {
  const monday = mondayOf(today);
  return clients.map(({ link, name, history }) => {
    const week = history ? clientWeek(history, monday, today) : null;
    return { id: link.athlete_account_id, name, done: week?.done ?? 0, planned: week?.planned ?? 0 };
  });
}

/** The active clients and their week; null when they were never loaded. */
export function useClientRings(): ClientRing[] | null {
  const today = useToday();
  const monday = mondayOf(today);
  const since = listSince(monday);
  const { data } = useRemote(
    async () => {
      const clients = await loadClients(since);
      storage?.setItem(KEY, JSON.stringify({ monday, clients: ringsOf(clients, today) } satisfies Saved));
      return clients;
    },
    { key: since, initial: cachedClients },
  );
  return data ? ringsOf(data, today) : readSaved(monday);
}
