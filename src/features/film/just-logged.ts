import type { SessionItem, SessionSummary } from '@/db/queries/schedule';
import { isLogged } from '@/features/schedule/schedule';

type Logged = Pick<SessionSummary, 'status'> & { items: Pick<SessionItem, 'key' | 'state'>[] };

/**
 * The exercise logged between two readings of a session, while another one is
 * left to do. Null for an edit, a cleared log, or the last exercise: there is
 * nothing to move on to.
 */
export function justLogged<T extends Logged>(before: T, after: T): T['items'][number] | null {
  if (after.status === 'done' || after.items.every((item) => item.state !== 'todo')) return null;
  const logged = new Set(after.items.filter(isLogged).map((item) => item.key));
  return before.items.find((item) => item.state === 'todo' && logged.has(item.key)) ?? null;
}
