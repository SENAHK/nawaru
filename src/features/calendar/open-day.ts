import { router } from 'expo-router';

import type { SessionSummary } from '@/db/queries/schedule';
import { openSession } from '@/features/session/session-action';

import { hiddenToParam, type Hidden } from './filter';

/** Opens the session of a day, or the list of them when there are several. A rest day opens nothing. */
export function openDay(date: string, sessions: SessionSummary[], hidden: Hidden = new Set()) {
  if (sessions.length === 1) openSession(sessions[0]);
  else if (sessions.length > 1) router.push({ pathname: '/day/[date]', params: { date, hidden: hiddenToParam(hidden) } });
}
