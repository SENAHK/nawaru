// What Today says above the fold, derived from the sessions already loaded
// for the screen (docs/screens.md S1). Display rules only. Pure.

import type { SessionSummary } from '@/db/queries/schedule';
import { countsAsDone } from '@/features/schedule/schedule';
import { addDays, isoWeekday, mondayOf } from '@/lib/dates';
import { formatDate } from '@/lib/format';

export type DayRing = {
  date: string;
  label: string;
  /** Day of the month, shown inside the ring. */
  dayOfMonth: number;
  accessibilityLabel: string;
  done: number;
  planned: number;
  missed: boolean;
  isToday: boolean;
};

/** What the rings read of a session. */
type RingSession = Pick<SessionSummary, 'scheduledSessionId' | 'scheduledDate' | 'status'>;

const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** One ring per day of the week starting on `monday`. Free sessions count once done. */
export function weekRings(monday: string, today: string, sessions: RingSession[]): DayRing[] {
  return letters.map((label, index) => {
    const date = addDays(monday, index);
    const ofDay = sessions.filter((session) => session.scheduledDate === date);
    const scheduled = ofDay.filter((session) => session.scheduledSessionId != null);
    const done = ofDay.filter((session) => countsAsDone(session, today)).length;
    const planned = Math.max(scheduled.length, done);
    const missed = done === 0 && scheduled.some((session) => session.status === 'missed');
    const name = names[isoWeekday(date) - 1];
    const state = missed
      ? 'missed'
      : planned === 0
        ? 'nothing planned'
        : `${done} of ${planned} ${planned === 1 ? 'session' : 'sessions'} done`;
    return {
      date,
      label,
      dayOfMonth: Number(date.slice(8)),
      accessibilityLabel: `${name} ${Number(date.slice(8))}${date === today ? ', today' : ''}, ${state}`,
      done,
      planned,
      missed,
      isToday: date === today,
    };
  });
}

export type WeekPage = {
  monday: string;
  /** "This week", "Last week", "2 weeks ago", "Next week". */
  title: string;
  /** "1 / 4 sessions", or what replaces it when nothing is planned. */
  count: string;
  isCurrent: boolean;
  days: DayRing[];
};

function weekTitle(offset: number): string {
  if (offset === 0) return 'This week';
  if (offset === -1) return 'Last week';
  if (offset === 1) return 'Next week';
  return offset < 0 ? `${-offset} weeks ago` : `In ${offset} weeks`;
}

/** One page of rings per week, `past` weeks before the current one and `ahead` after it. */
export function weekPages(
  today: string,
  sessions: RingSession[],
  past: number,
  ahead: number,
): WeekPage[] {
  const current = mondayOf(today);
  return Array.from({ length: past + 1 + ahead }, (_, index) => {
    const offset = index - past;
    const monday = addDays(current, offset * 7);
    const days = weekRings(monday, today, sessions);
    const done = days.reduce((sum, day) => sum + day.done, 0);
    const planned = days.reduce((sum, day) => sum + day.planned, 0);
    const count =
      planned > 0 ? `${done} / ${planned} sessions` : done > 0 ? `${done} ${done === 1 ? 'session' : 'sessions'}` : 'Nothing planned';
    return { monday, title: weekTitle(offset), count, isCurrent: offset === 0, days };
  });
}

export type EmptyDay = { title: string; subtitle: string };

/** What Today says when the day has no session. */
export function emptyDay(next: SessionSummary | null, hasActiveProgram: boolean): EmptyDay {
  if (!hasActiveProgram) {
    return { title: 'Start a program', subtitle: 'Create your own or follow one from your coach.' };
  }
  return {
    title: 'Rest day',
    subtitle: next ? `Next: ${formatDate(next.scheduledDate)} · ${next.title}` : 'No session planned',
  };
}
