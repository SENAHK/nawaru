// What the two space cards of the profile say (docs/screens.md S13a). Pure.

import type { SessionSummary } from '@/db/queries/schedule';
import { sessionPieces, type SessionPiece } from '@/features/calendar/strips';
import { addDays } from '@/lib/dates';

export type DayColumn = {
  date: string;
  look: 'done' | 'todo' | 'rest';
  /** Sets of the day, done or planned. */
  amount: number;
  /** Category with the most sets; null on a rest day. */
  category: SessionPiece['category'] | null;
};

type DaySession = Pick<SessionSummary, 'scheduledDate' | 'status' | 'items' | 'title'>;

/** One column per day from `monday`. A missed day reads as a rest day: nothing was done. */
export function weekColumns(monday: string, sessions: DaySession[]): DayColumn[] {
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(monday, index);
    const pieces = sessions.filter((session) => session.scheduledDate === date).flatMap(sessionPieces);
    const done = pieces.filter((piece) => piece.look === 'done');
    const shown = done.length > 0 ? done : pieces.filter((piece) => piece.look === 'todo');
    const byCategory = new Map<SessionPiece['category'], number>();
    for (const { category, amount } of shown) byCategory.set(category, (byCategory.get(category) ?? 0) + amount);
    const [main] = [...byCategory].sort((a, b) => b[1] - a[1]);
    return {
      date,
      look: shown.length === 0 ? 'rest' : done.length > 0 ? 'done' : 'todo',
      amount: shown.reduce((sum, { amount }) => sum + amount, 0),
      category: main?.[0] ?? null,
    };
  });
}

/** "Max strength today", "2 sessions today", "Rest day". */
export function todayText(today: string, sessions: DaySession[]): string {
  const due = sessions.filter((session) => session.scheduledDate === today);
  if (due.length === 0) return 'Rest day';
  return due.length === 1 ? `${due[0].title} today` : `${due.length} sessions today`;
}

/** A client this week; nothing planned, or not known, is 0 of 0. */
export type ClientRing = { id: string; name: string; done: number; planned: number };

/** "Training 3 clients"; null when the clients were never loaded on this phone. */
export function trainingText(clients: ClientRing[] | null): string {
  if (!clients) return 'My clients';
  if (clients.length === 0) return 'No clients yet';
  return `Training ${clients.length} ${clients.length === 1 ? 'client' : 'clients'}`;
}

const MAX_RINGS = 3;

/** The clients that fit in the card, and how many are left out. */
export function shownRings(clients: ClientRing[]): { rings: ClientRing[]; more: number } {
  if (clients.length <= MAX_RINGS) return { rings: clients, more: 0 };
  const rings = clients.slice(0, MAX_RINGS - 1);
  return { rings, more: clients.length - rings.length };
}
