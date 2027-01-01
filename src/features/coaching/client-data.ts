import { addDays, mondayOf, today } from '@/lib/dates';

import { listCoachClients, pullClient, pullClientLogs, type CoachClient, type CoachRow } from './api';
import { buildHistory, type ClientHistory } from './history';
import { setHasClients } from './space';

/** Days before a week that its load ratio looks at. */
const RATIO_DAYS = 28;
/** Weeks loaded for the lists, and by how many they grow when going further back. */
const LIST_WEEKS = 8;
const YEAR_DAYS = 365;

export type ClientSummary = {
  link: CoachClient;
  name: string;
  /** Null when the logs could not be read: `error` says why. */
  history: ClientHistory | null;
  error: string | null;
};

export type ClientDetail = ClientSummary & { rows: CoachRow[] };

// Last answers, so that a screen opened from a list shows at once while it
// reloads. In memory only, and dropped with the account.
let summaries: ClientSummary[] | null = null;
const details = new Map<string, ClientDetail>();

export function clearClientData() {
  summaries = null;
  details.clear();
}

export const cachedClients = () => summaries;
export const cachedClient = (athleteId: string) => details.get(athleteId) ?? null;

/** First day to load for the lists to show the week of `monday`, in steps of 8 weeks. */
export function listSince(monday: string): string {
  const current = mondayOf(today());
  let since = addDays(current, -(LIST_WEEKS - 1) * 7);
  // One week more: the previous page is already mounted.
  while (since > addDays(monday, -7)) since = addDays(since, -LIST_WEEKS * 7);
  return addDays(since, -RATIO_DAYS);
}

/** Whether a history goes back far enough to show a week and its load ratio. */
export const coversWeek = (history: ClientHistory, monday: string) => history.since <= addDays(monday, -RATIO_DAYS + 6);

async function readHistory(link: CoachClient, since: string): Promise<Omit<ClientSummary, 'link'>> {
  const name = link.athlete_name ?? 'Client';
  try {
    const payload = await pullClientLogs(link.athlete_account_id, since);
    return { name, history: buildHistory(payload, since, today()), error: null };
  } catch (failure) {
    return { name, history: null, error: failure instanceof Error ? failure.message : String(failure) };
  }
}

/** Every active client with their logs since a date. One client that fails does not hide the others. */
export async function loadClients(since: string): Promise<ClientSummary[]> {
  const active = (await listCoachClients()).filter((client) => client.status === 'active');
  setHasClients(active.length > 0);
  const loaded = await Promise.all(active.map(async (link) => ({ link, ...(await readHistory(link, since)) })));
  loaded.sort((a, b) => a.name.localeCompare(b.name));
  summaries = loaded;
  return loaded;
}

/** What a client follows and did, to compare a draft with. Their logs can be missing: `error` says why. */
export async function loadTraining(
  athleteId: string,
): Promise<{ rows: CoachRow[]; history: ClientHistory | null; error: string | null }> {
  const since = addDays(today(), -YEAR_DAYS);
  const logs = pullClientLogs(athleteId, since).then(
    (payload) => ({ history: buildHistory(payload, since, today()), error: null }),
    (failure: unknown) => ({ history: null, error: failure instanceof Error ? failure.message : String(failure) }),
  );
  const [{ rows }, read] = await Promise.all([pullClient(athleteId), logs]);
  return { rows, ...read };
}

/** One client over the last 12 months, with the programs this coach wrote for them. */
export async function loadClient(athleteId: string): Promise<ClientDetail> {
  const link = (await listCoachClients()).find(
    (client) => client.athlete_account_id === athleteId && client.status === 'active',
  );
  if (!link) throw new Error('You no longer coach this client.');
  const since = addDays(today(), -YEAR_DAYS);
  const [{ rows }, history] = await Promise.all([pullClient(athleteId), readHistory(link, since)]);
  const detail = { link, rows, ...history };
  details.set(athleteId, detail);
  return detail;
}
