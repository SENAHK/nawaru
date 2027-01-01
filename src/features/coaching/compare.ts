// A draft next to what the client follows or followed (docs/screens.md S17c):
// weekly averages of sets per muscle, minutes per grip and effort, counted
// like the client's own stats (src/features/stats/metrics.ts). Pure.

import type { Category, DosageScheme, GripType } from '@/db/enums';
import {
  effectiveSets,
  logRpe,
  plannedLog,
  timeUnderTension,
  type StatLog,
  type StatMuscle,
} from '@/features/stats/metrics';
import { addDays, mondayOf } from '@/lib/dates';

import type { CoachRow } from './api';
import type { ClientHistory, ClientSession } from './history';
import { draftFromRows, type ProgramDraft } from './program-draft';

/** What counting a program needs to know about an exercise. */
export type CountedExercise = {
  name: string;
  category: Category;
  scheme: DosageScheme;
  loadOnBodyweight: boolean;
  unilateral: boolean;
  muscles: StatMuscle[];
};
type Exercises = ReadonlyMap<string, CountedExercise>;

/** Everything trained in one week of a program. */
export type WorkWeek = StatLog[];

// ---------------------------------------------------------------------------
// The client's programs

export type ProgramPhase = 'now' | 'next' | 'paused' | 'ended';

export type SentProgram = {
  id: string;
  name: string;
  phase: ProgramPhase;
  start: string;
  /** Last planned day. */
  end: string;
  weeks: number;
  /** Planned week under way; null unless `now`. */
  week: number | null;
  sessionsPerWeek: number;
  content: ProgramDraft;
};

/** The programs this coach sent to a client (coach_pull rows), last started first. */
export function sentPrograms(rows: CoachRow[], today: string): SentProgram[] {
  const live = (table: string) => rows.filter((row) => row.t === table && row.r.deleted_at == null).map((row) => row.r);
  const enrollments = live('enrollment');
  const scheduled = live('scheduled_session');
  const sunday = addDays(mondayOf(today), 6);
  return live('program')
    .flatMap((program): SentProgram[] => {
      const enrollment = enrollments.find((row) => row.program_id === program.id);
      if (!enrollment) return [];
      const content = draftFromRows(String(program.id), rows);
      const weekOf = new Map(content.sessions.map((session) => [session.id, session.week]));
      const dates = scheduled
        .filter((row) => row.enrollment_id === enrollment.id && weekOf.has(String(row.planned_session_id)))
        .map((row) => ({ date: String(row.scheduled_date), week: weekOf.get(String(row.planned_session_id))! }))
        .sort((a, b) => a.date.localeCompare(b.date));
      const end = dates.at(-1)?.date ?? addDays(content.startDate, content.weeks * 7 - 1);
      const phase: ProgramPhase =
        enrollment.status === 'paused'
          ? 'paused'
          : enrollment.status !== 'active' || end < mondayOf(today)
            ? 'ended'
            : content.startDate > today
              ? 'next'
              : 'now';
      return [
        {
          id: content.id,
          name: content.name,
          phase,
          start: content.startDate,
          end,
          weeks: content.weeks,
          // From the calendar, so right even after the client shifted their program.
          week: phase === 'now' ? (dates.filter(({ date }) => date <= sunday).at(-1)?.week ?? 1) : null,
          sessionsPerWeek: Math.round(content.sessions.length / content.weeks),
          content,
        },
      ];
    })
    .sort((a, b) => b.start.localeCompare(a.start));
}

/** The Monday a new program can follow on from, among the ones offered. */
export function followingMonday(programs: SentProgram[], mondays: string[], fallback: string): string {
  const ends = programs.filter(({ phase }) => phase === 'now' || phase === 'next').map(({ end }) => end);
  if (ends.length === 0) return fallback;
  const next = addDays(mondayOf(ends.sort().at(-1)!), 7);
  return mondays.includes(next) ? next : fallback;
}

// ---------------------------------------------------------------------------
// Weeks

/** The weeks of a program as written, every set counted as done. */
export function plannedWeeks(draft: ProgramDraft, exercises: Exercises): WorkWeek[] {
  const weeks: WorkWeek[] = Array.from({ length: draft.weeks }, () => []);
  for (const session of draft.sessions) {
    for (const item of session.items) {
      const exercise = exercises.get(item.exerciseId);
      if (!exercise) continue;
      const { unilateral, name, ...known } = exercise;
      const { dosage: d } = item;
      const log = plannedLog({
        ...known,
        id: item.id,
        exerciseId: item.exerciseId,
        exerciseName: name,
        gripType: item.gripType ?? null,
        fingerCount: null,
        side: unilateral ? 'alternate' : 'both',
        dosage: {
          sets: d.sets ?? null,
          reps: d.reps ?? null,
          durationS: d.durationS ?? null,
          onS: d.onS ?? null,
          offS: d.offS ?? null,
          restBetweenSetsS: d.restBetweenSetsS ?? null,
          rounds: d.rounds ?? null,
          itemsPerRound: d.itemsPerRound ?? null,
          slotDurationS: d.slotDurationS ?? null,
          totalDurationS: d.totalDurationS ?? null,
        },
        effortScale: item.effortScale,
        loadKg: item.loadKg,
      });
      weeks[session.week - 1]?.push({ ...log, effortValue: item.targetEffort });
    }
  }
  return weeks;
}

/**
 * What the client logged in each week of a program. Null for a week not over
 * yet, or hidden by a pause: counting it would read as a drop in training.
 */
export function doneWeeks(
  sessions: ClientSession[],
  totalWeeks: number,
  exercises: Exercises,
  today: string,
  planned: WorkWeek[] | null,
): (WorkWeek | null)[] {
  const weeks = Array.from({ length: totalWeeks }, (_, index): WorkWeek | null => {
    const inWeek = sessions.filter((session) => session.program?.week === index + 1);
    const over = inWeek.every((session) => session.status === 'done' || session.scheduledDate < today);
    if (inWeek.length === 0 || !over) return null;
    return inWeek.flatMap((session) =>
      session.logs
        .filter((log) => log.sets.length > 0)
        .map((log) => ({ ...log, muscles: exercises.get(log.exerciseId)?.muscles ?? [] })),
    );
  });
  // A week the program leaves empty is a week of rest, once it is behind.
  const last = weeks.findLastIndex((week) => week != null);
  return weeks.map((week, index) => (week == null && index < last && planned?.[index]?.length === 0 ? [] : week));
}

// ---------------------------------------------------------------------------
// References

export type Basis = 'done' | 'planned';

/** A program the draft can be compared with. */
export type Reference = {
  id: string;
  name: string;
  phase: ProgramPhase | 'draft';
  start: string;
  end: string;
  /** Null for a program this coach did not write: only its logs are visible. */
  planned: WorkWeek[] | null;
  done: (WorkWeek | null)[];
};

/** Every program of the client and the coach's other drafts for them, the one to compare with first. */
export function references(
  rows: CoachRow[],
  history: ClientHistory | null,
  drafts: ProgramDraft[],
  exercises: Exercises,
  today: string,
): Reference[] {
  const sessionsOf = (programId: string) => (history?.sessions ?? []).filter((session) => session.program?.id === programId);
  const sent = sentPrograms(rows, today).map(({ id, name, phase, start, end, weeks, content }): Reference => {
    const planned = plannedWeeks(content, exercises);
    return { id, name, phase, start, end, planned, done: doneWeeks(sessionsOf(id), weeks, exercises, today, planned) };
  });
  const known = new Set(sent.map(({ id }) => id));
  const others = [...new Map((history?.sessions ?? []).flatMap(({ program }) => (program ? [[program.id, program]] : []))).values()]
    .filter((program) => !program.own && !known.has(program.id))
    .map((program): Reference => {
      const sessions = sessionsOf(program.id);
      const dates = sessions.map(({ scheduledDate }) => scheduledDate).sort();
      const end = dates.at(-1)!;
      return {
        id: program.id,
        name: program.name,
        phase: end < mondayOf(today) ? 'ended' : dates[0] > today ? 'next' : 'now',
        start: dates[0],
        end,
        planned: null,
        done: doneWeeks(sessions, program.totalWeeks, exercises, today, null),
      };
    })
    // Nothing logged and no plan to read: nothing to compare with.
    .filter(({ done }) => done.some((week) => week != null && week.length > 0));
  const rank: Record<Reference['phase'], number> = { now: 0, paused: 1, ended: 2, next: 3, draft: 4 };
  return [
    ...sent,
    ...others,
    ...drafts.map((draft): Reference => ({
      id: draft.id,
      name: draft.name.trim() || 'Untitled draft',
      phase: 'draft',
      start: draft.startDate,
      end: addDays(draft.startDate, draft.weeks * 7 - 1),
      planned: plannedWeeks(draft, exercises),
      done: [],
    })),
  ].sort((a, b) => rank[a.phase] - rank[b.phase] || b.start.localeCompare(a.start));
}

const settled = (reference: Reference) => reference.done.flatMap((week, index) => (week ? [index + 1] : []));

/** What can be counted: nothing done before the first week is over, no plan for someone else's program. */
export function basesOf(reference: Reference): Basis[] {
  const bases: Basis[] = [];
  if (settled(reference).length > 0) bases.push('done');
  if (reference.planned) bases.push('planned');
  return bases;
}

export const basisFor = (reference: Reference, wanted: Basis): Basis => {
  const bases = basesOf(reference);
  return bases.includes(wanted) ? wanted : (bases[0] ?? 'planned');
};

export const weeksFor = (reference: Reference, basis: Basis): WorkWeek[] =>
  basis === 'planned' ? (reference.planned ?? []) : reference.done.filter((week) => week != null);

/** "What Léa did, weeks 1 to 4", "As planned". No name: the reader is the athlete. */
export function basisText(reference: Reference, basis: Basis, clientName: string | null): string {
  if (reference.phase === 'draft') return 'Another draft, as planned';
  if (basis === 'planned') return 'As planned';
  const weeks = settled(reference);
  const all = weeks.length === reference.done.length;
  const range =
    weeks.length === 1
      ? `week ${weeks[0]}`
      : all || weeks.at(-1)! - weeks[0] + 1 !== weeks.length
        ? `${weeks.length} weeks`
        : `weeks ${weeks[0]} to ${weeks.at(-1)}`;
  return `What ${clientName ?? 'you'} did, ${range}`;
}

// ---------------------------------------------------------------------------
// Weekly averages

export type Amount = {
  label: string;
  value: number;
  /** Mean effort of its sets; null when none was given. */
  rpe: number | null;
  /** Share of each exercise, by name. */
  from: Map<string, number>;
};

export type WeeklyAverage = {
  sets: number;
  hangSeconds: number;
  rpe: number | null;
  /** Sets per muscle, by muscle id. */
  muscles: Map<string, Amount>;
  /** Seconds per grip; `none` for finger work without one. */
  grips: Map<string, Amount>;
};

export const NO_GRIP = 'none';
export type GripKey = GripType | typeof NO_GRIP;

type Tally = { label: string; value: number; weight: number; effort: number; from: Map<string, number> };

export function weeklyAverage(weeks: WorkWeek[]): WeeklyAverage {
  const count = Math.max(1, weeks.length);
  const total = { sets: 0, hang: 0, weight: 0, effort: 0 };
  const muscles = new Map<string, Tally>();
  const grips = new Map<string, Tally>();

  const add = (box: Map<string, Tally>, key: string, label: string, value: number, sets: number, rpe: number | null, name: string) => {
    const tally = box.get(key) ?? { label, value: 0, weight: 0, effort: 0, from: new Map<string, number>() };
    tally.value += value;
    if (rpe != null) {
      tally.weight += sets;
      tally.effort += sets * rpe;
    }
    tally.from.set(name, (tally.from.get(name) ?? 0) + value);
    box.set(key, tally);
  };

  for (const log of weeks.flat()) {
    const sets = effectiveSets(log);
    if (sets === 0) continue;
    const rpe = logRpe(log);
    total.sets += sets;
    if (rpe != null) {
      total.weight += sets;
      total.effort += sets * rpe;
    }
    for (const muscle of log.muscles) {
      const part = sets * (muscle.role === 'primary' ? 1 : 0.5);
      add(muscles, muscle.id, muscle.name, part, part, rpe, log.exerciseName);
    }
    if (log.category !== 'fingers' && !log.gripType) continue;
    const seconds = timeUnderTension(log);
    if (seconds === 0) continue;
    total.hang += seconds;
    const grip = log.gripType ?? NO_GRIP;
    add(grips, grip, grip, seconds, sets, rpe, log.exerciseName);
  }

  const average = (box: Map<string, Tally>) =>
    new Map(
      [...box].map(([key, { label, value, weight, effort, from }]): [string, Amount] => [
        key,
        {
          label,
          value: value / count,
          rpe: weight === 0 ? null : effort / weight,
          from: new Map([...from].map(([name, part]) => [name, part / count])),
        },
      ]),
    );
  return {
    sets: total.sets / count,
    hangSeconds: total.hang / count,
    rpe: total.weight === 0 ? null : total.effort / total.weight,
    muscles: average(muscles),
    grips: average(grips),
  };
}

// ---------------------------------------------------------------------------
// Differences

/** Smaller changes read as "Same". */
export const SAME = { sets: 0.25, seconds: 3, rpe: 0.05 } as const;
export type Unit = keyof typeof SAME;

export type Change = {
  key: string;
  label: string;
  was: number;
  now: number;
  /** Zero when the change is too small to matter. */
  delta: number;
  rpe: { was: number | null; now: number | null };
};

const deltaOf = (was: number, now: number, unit: Unit) => (Math.abs(now - was) < SAME[unit] ? 0 : now - was);

const byChange = (a: { delta: number; now: number; label: string }, b: { delta: number; now: number; label: string }) =>
  Math.abs(b.delta) - Math.abs(a.delta) || b.now - a.now || a.label.localeCompare(b.label);

/** Every muscle or grip of either side, the biggest change first. */
export function changes(was: Map<string, Amount>, now: Map<string, Amount>, unit: Unit): Change[] {
  return [...new Set([...was.keys(), ...now.keys()])]
    .map((key): Change => {
      const [before, after] = [was.get(key), now.get(key)];
      const values = { was: before?.value ?? 0, now: after?.value ?? 0 };
      return {
        key,
        label: (after ?? before)!.label,
        ...values,
        delta: deltaOf(values.was, values.now, unit),
        rpe: { was: before?.rpe ?? null, now: after?.rpe ?? null },
      };
    })
    .sort(byChange);
}

/** What each exercise adds or takes away from one muscle or grip. */
export function exerciseChanges(was: Amount | undefined, now: Amount | undefined, unit: Unit): Omit<Change, 'rpe'>[] {
  return [...new Set([...(was?.from.keys() ?? []), ...(now?.from.keys() ?? [])])]
    .map((name) => {
      const values = { was: was?.from.get(name) ?? 0, now: now?.from.get(name) ?? 0 };
      return { key: name, label: name, ...values, delta: deltaOf(values.was, values.now, unit) };
    })
    .sort(byChange);
}

export const figureChange = (was: number | null, now: number | null, unit: Unit): number | null =>
  was == null || now == null ? null : deltaOf(was, now, unit);

function list(labels: string[]): string {
  const shown = labels.length > 2 ? [...labels.slice(0, 2), `${labels.length - 2} more`] : labels;
  const text = shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : shown[0];
  return text.toLowerCase();
}

/** The comparison in two short sentences: what goes up, then what is left out or goes down. */
export function headline(muscles: Change[]): string[] {
  const up = muscles.filter(({ delta }) => delta > 0).slice(0, 2);
  const gone = muscles.filter(({ delta, now }) => delta < 0 && now === 0);
  const down = muscles.filter(({ delta }) => delta < 0).slice(0, 2);
  const say = (start: string, items: Change[]) => `${start} ${list(items.map(({ label }) => label))}.`;
  const lines: string[] = [];
  if (up.length > 0) lines.push(say('More sets for', up));
  if (gone.length > 0) lines.push(say('No more sets for', gone));
  else if (down.length > 0) lines.push(say('Fewer sets for', down));
  return lines.length > 0 ? lines : ['Same sets for every muscle.'];
}

// ---------------------------------------------------------------------------
// Week by week

export type WeekMetric = 'sets' | 'hang' | 'rpe';

export type WeekValue = {
  value: number;
  /** Not done yet: what the program plans. */
  ahead: boolean;
};

export function weekValue(week: WorkWeek, metric: WeekMetric): number {
  const { sets, hangSeconds, rpe } = weeklyAverage([week]);
  return metric === 'sets' ? sets : metric === 'hang' ? hangSeconds : (rpe ?? 0);
}

/** One value per week of a program: done where the week is over, planned after. */
export function weekValues(reference: Reference, basis: Basis, metric: WeekMetric): WeekValue[] {
  const length = Math.max(reference.done.length, reference.planned?.length ?? 0);
  return Array.from({ length }, (_, index): WeekValue => {
    const done = basis === 'done' ? reference.done[index] : null;
    const week = done ?? reference.planned?.[index];
    return { value: week ? weekValue(week, metric) : 0, ahead: basis === 'done' && done == null };
  });
}

// ---------------------------------------------------------------------------
// Texts

/** "2:48" minutes, from seconds. */
export function formatClock(seconds: number): string {
  const rounded = Math.round(seconds);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`;
}

export const formatAmount = (value: number, unit: Unit): string =>
  unit === 'seconds' ? formatClock(value) : String(Math.round(value * 10) / 10);

/** "+6.3", "−0:23", "Same". */
export const formatDelta = (delta: number, unit: Unit): string =>
  delta === 0 ? 'Same' : `${delta > 0 ? '+' : '−'}${formatAmount(Math.abs(delta), unit)}`;
