// What Home says above the fold, derived from the sessions already loaded
// for the screen (docs/screens.md S1). Display rules only. Pure.

import type { SessionSummary } from '@/db/queries/schedule';
import type { ProgramPhase } from '@/db/queries/stats';
import { countsAsDone, currentProgramWeek } from '@/features/schedule/schedule';
import { addDays, diffDays, isoWeekday, mondayOf } from '@/lib/dates';
import { formatDate, formatShortDate } from '@/lib/format';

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

export type ProgramWeek = {
  /** Share of the sessions of the week done, 0 to 1. */
  done: number;
  isCurrent: boolean;
};

export type ProgramProgress = {
  done: number;
  planned: number;
  /** Sessions done out of the whole program; 100 only once all are done. */
  percent: number;
  weeks: ProgramWeek[];
  /** "Week 5 of 8 · Force". */
  position: string;
  /** What comes next: "Deload in 2 wk", "Ends Sun", "Paused". */
  upcoming: string;
};

type ProgressInput = {
  today: string;
  startDate: string;
  paused: boolean;
  totalWeeks: number;
  /** Every session of the enrollment, sorted by date. */
  sessions: { date: string; week: number; done: boolean }[];
  phases: ProgramPhase[];
};

/** Where the athlete stands in a program: one segment per week. */
export function programProgress(input: ProgressInput): ProgramProgress {
  const { today, startDate, totalWeeks, sessions, phases } = input;
  const started = startDate <= today;
  const current = Math.min(currentProgramWeek(sessions, today), totalWeeks);
  // A deload can sit inside a longer phase: it is the one to name.
  const under = phases.filter((item) => item.startWeek <= current && current <= item.endWeek);
  const phase = under.find((item) => item.isDeload) ?? under[0];
  const done = sessions.filter((session) => session.done).length;
  return {
    done,
    planned: sessions.length,
    percent: sessions.length > 0 ? Math.floor((done / sessions.length) * 100) : 0,
    weeks: Array.from({ length: totalWeeks }, (_, index) => {
      const ofWeek = sessions.filter((session) => session.week === index + 1);
      return {
        done: ofWeek.length > 0 ? ofWeek.filter((session) => session.done).length / ofWeek.length : 0,
        isCurrent: started && index + 1 === current,
      };
    }),
    position: started
      ? [`Week ${current} of ${totalWeeks}`, phase?.name].filter(Boolean).join(' · ')
      : `${totalWeeks} ${totalWeeks === 1 ? 'week' : 'weeks'}`,
    upcoming: upcomingLabel(input, current),
  };
}

function upcomingLabel({ today, startDate, paused, sessions, phases }: ProgressInput, current: number): string {
  if (paused) return 'Paused';
  if (startDate > today) return `Starts ${formatDate(startDate)}`;

  const next = phases.find((phase) => phase.startWeek > current);
  // Dated from its sessions: a shift moves the phase with them.
  const nextDate = next && sessions.find((session) => session.week >= next.startWeek)?.date;
  if (next && nextDate) {
    const weeks = Math.round(diffDays(mondayOf(today), mondayOf(nextDate)) / 7);
    if (weeks > 0) return `${next.name} in ${weeks} wk`;
  }

  const end = sessions.at(-1)?.date;
  if (!end) return '';
  if (end < today) return `Ended ${formatShortDate(end)}`;
  if (end === today) return 'Ends today';
  return mondayOf(end) === mondayOf(today)
    ? `Ends ${names[isoWeekday(end) - 1].slice(0, 3)}`
    : `Ends ${formatShortDate(end)}`;
}

export type EmptyDay = { title: string; subtitle: string };

/** What Home says when the day has no session. */
export function emptyDay(next: SessionSummary | null, hasActiveProgram: boolean): EmptyDay {
  if (!hasActiveProgram) {
    return { title: 'Start a program', subtitle: 'Create your own or follow one from your coach.' };
  }
  return {
    title: 'Rest day',
    subtitle: next ? `Next: ${formatDate(next.scheduledDate)} · ${next.title}` : 'No session planned',
  };
}
