// What Today says above the fold, derived from the sessions already loaded
// for the screen (docs/screens.md S1). Display rules only. Pure.

import type { SessionSummary } from '@/db/queries/schedule';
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
  /** Program colour of each session of the day (null: free session), at most three. */
  dots: (string | null)[];
};

const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** One ring per day of the week starting on `monday`. Free sessions count once done. */
export function weekRings(monday: string, today: string, sessions: SessionSummary[]): DayRing[] {
  return letters.map((label, index) => {
    const date = addDays(monday, index);
    const ofDay = sessions.filter((session) => session.scheduledDate === date);
    const scheduled = ofDay.filter((session) => session.scheduledSessionId != null);
    const done = ofDay.filter((session) => session.status === 'done').length;
    const planned = Math.max(scheduled.length, done);
    const missed = done === 0 && scheduled.some((session) => session.status === 'missed');
    const name = names[isoWeekday(date) - 1];
    const counted = ofDay.filter((session) => session.scheduledSessionId != null || session.status === 'done');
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
      dots: counted.slice(0, MAX_DOTS).map((session) => session.program?.color ?? null),
    };
  });
}

const MAX_DOTS = 3;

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
  sessions: SessionSummary[],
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

export type Hero = { title: string; subtitle: string | null };

type HeroInput = {
  /** Planned and free sessions of the day. */
  sessions: SessionSummary[];
  next: SessionSummary | null;
  hasActiveProgram: boolean;
  week: { done: number; planned: number };
};

/** The short sentence at the top of Today. */
export function todayHero({ sessions, next, hasActiveProgram, week }: HeroInput): Hero {
  const weekLine = hasActiveProgram && week.planned > 0 ? `${week.done} / ${week.planned} sessions this week` : null;
  if (sessions.length === 0) {
    if (!hasActiveProgram) {
      return { title: 'Start a program', subtitle: 'Create your own or follow one from your coach.' };
    }
    return {
      title: 'Rest day',
      subtitle: next ? `Next: ${formatDate(next.scheduledDate)} · ${next.title}` : 'No session planned',
    };
  }
  if (sessions.some((session) => session.status === 'in_progress')) {
    return { title: 'Session in progress', subtitle: weekLine };
  }
  if (sessions.every((session) => session.status === 'done')) {
    return { title: 'Done for today', subtitle: weekLine };
  }
  const todo = sessions.filter((session) => session.status !== 'done');
  return {
    title: todo.length === 1 ? todo[0].title : `${todo.length} sessions today`,
    subtitle: weekLine,
  };
}

