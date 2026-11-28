// What Today says above the fold, derived from the sessions already loaded
// for the screen (docs/screens.md S1). Display rules only. Pure.

import type { SessionSummary } from '@/db/queries/schedule';
import { addDays, isoWeekday } from '@/lib/dates';
import { formatDate } from '@/lib/format';

export type DayRing = {
  date: string;
  label: string;
  accessibilityLabel: string;
  done: number;
  planned: number;
  missed: boolean;
  isToday: boolean;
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
    const state = missed
      ? 'missed'
      : planned === 0
        ? 'nothing planned'
        : `${done} of ${planned} ${planned === 1 ? 'session' : 'sessions'} done`;
    return {
      date,
      label,
      accessibilityLabel: `${name}${date === today ? ', today' : ''}, ${state}`,
      done,
      planned,
      missed,
      isToday: date === today,
    };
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

/** The session whose exercises fill the carousel: the first one left to do, else the first. */
export function featuredSession(sessions: SessionSummary[]): SessionSummary | null {
  const withItems = sessions.filter((session) => session.items.length > 0);
  return withItems.find((session) => session.status !== 'done') ?? withItems[0] ?? null;
}
