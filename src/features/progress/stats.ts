// Progress calculations (docs/screens.md S12). Pure.

import type { Category, FingerCount, GripType } from '@/db/enums';
import { countsAsDone, type SessionStatus } from '@/features/schedule/schedule';
import { addDays, mondayOf } from '@/lib/dates';
import { formatGrip } from '@/lib/format';

/** A max hang combination: grip × edge × hold duration. */
export type HangCombo = {
  gripType: GripType | null;
  fingerCount: FingerCount | null;
  edgeMm: number | null;
  durationS: number | null;
};

export const comboKey = (combo: HangCombo) =>
  [combo.gripType, combo.fingerCount, combo.edgeMm, combo.durationS].map((value) => value ?? '-').join('|');

/** "20 mm · 4F HC · 10s". */
export function formatCombo(combo: HangCombo): string {
  return [
    combo.edgeMm != null ? `${combo.edgeMm} mm` : null,
    formatGrip(combo) || null,
    combo.durationS != null ? `${combo.durationS}s` : null,
  ]
    .filter(Boolean)
    .join(' · ') || 'Any grip';
}

export type Point = { date: string; kg: number };

/** Heaviest successful load per day, oldest first. */
export function bestPerDay(sets: Point[]): Point[] {
  const best = new Map<string, number>();
  for (const set of sets) best.set(set.date, Math.max(best.get(set.date) ?? -Infinity, set.kg));
  return [...best.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, kg]) => ({ date, kg }));
}

const WINDOW_DAYS = 8 * 7;

export type HangSummary = {
  best: Point | null;
  /** Change over the last 8 weeks: latest point minus the first one in the window. */
  change: number | null;
};

export function summarize(points: Point[], today: string): HangSummary {
  const best = points.reduce<Point | null>((top, point) => (!top || point.kg > top.kg ? point : top), null);
  const recent = points.filter((point) => point.date > addDays(today, -WINDOW_DAYS) && point.date <= today);
  const change = recent.length >= 2 ? Math.round((recent.at(-1)!.kg - recent[0].kg) * 10) / 10 : null;
  return { best, change };
}

/** Total load hung as a % of bodyweight: (bodyweight + added) / bodyweight. */
export function percentOfBodyweight(addedKg: number, bodyweightKg: number): number {
  return Math.round(((bodyweightKg + addedKg) / bodyweightKg) * 100);
}

export type WeekConsistency = { monday: string; done: number; planned: number };

/** Sessions done / planned for each of the last `weeks` weeks, oldest first. */
export function weeklyConsistency(
  sessions: { scheduledDate: string; status: SessionStatus }[],
  today: string,
  weeks = 8,
): WeekConsistency[] {
  const thisMonday = mondayOf(today);
  return Array.from({ length: weeks }, (_, index) => {
    const monday = addDays(thisMonday, (index - weeks + 1) * 7);
    const inWeek = sessions.filter(
      (session) => session.scheduledDate >= monday && session.scheduledDate <= addDays(monday, 6),
    );
    return {
      monday,
      done: inWeek.filter((session) => countsAsDone(session, today)).length,
      planned: inWeek.length,
    };
  });
}

/** Id of the record: the heaviest best load, the first time it was reached. */
export function personalRecordId(entries: { id: string; date: string; bestKg: number | null }[]): string | null {
  let record: { id: string; date: string; bestKg: number } | null = null;
  for (const entry of entries) {
    if (entry.bestKg == null) continue;
    if (!record || entry.bestKg > record.bestKg || (entry.bestKg === record.bestKg && entry.date < record.date)) {
      record = { id: entry.id, date: entry.date, bestKg: entry.bestKg };
    }
  }
  return record?.id ?? null;
}

/** The grip setup of a log: loads on different grips or edges are not comparable. */
export type GripSetup = { gripType: GripType | null; fingerCount: FingerCount | null; edgeMm: number | null };

export const gripSetupKey = (setup: GripSetup) =>
  [setup.gripType, setup.fingerCount, setup.edgeMm].map((value) => value ?? '-').join('|');

/** "4F HC · 20 mm", or null for a log without a grip. */
export function formatGripSetup(setup: GripSetup): string | null {
  return (
    [formatGrip(setup) || null, setup.edgeMm != null ? `${setup.edgeMm} mm` : null].filter(Boolean).join(' · ') ||
    null
  );
}

// ---------------------------------------------------------------------------
// Shared by the athlete's screens (SQLite) and the coach's (server rows)

export type HangSet = HangCombo & { date: string; kg: number };

export type HangOverview = {
  /** Combinations logged, most used first. */
  combos: (HangCombo & { key: string; sets: number })[];
  bodyweightKg: number | null;
};

export type HangSeries = { points: Point[]; references: Point[] };

export function hangCombos(sets: HangCombo[]): HangOverview['combos'] {
  const counts = new Map<string, HangCombo & { key: string; sets: number }>();
  for (const { gripType, fingerCount, edgeMm, durationS } of sets) {
    const combo = { gripType, fingerCount, edgeMm, durationS };
    const key = comboKey(combo);
    const current = counts.get(key);
    if (current) current.sets += 1;
    else counts.set(key, { key, sets: 1, ...combo });
  }
  return [...counts.values()].sort((a, b) => b.sets - a.sets);
}

export type LoggedExercise = {
  id: string;
  name: string;
  category: Category;
  lastDate: string;
  logs: number;
  /** Heaviest successful load ever, null for unloaded exercises. */
  bestKg: number | null;
  loadOnBodyweight: boolean;
  /** Grip of the last log ("4F HC · 20 mm"), which the best load and the trend are about. */
  gripLabel: string | null;
  /** Distinct grips logged. */
  grips: number;
  /** Best load of each of the last logs on that grip, oldest first. */
  trend: (number | null)[];
};

export type ExerciseLogRow = GripSetup & {
  exerciseId: string;
  name: string;
  category: Category;
  loadOnBodyweight: boolean;
  date: string;
  bestKg: number | null;
};

const TREND_LOGS = 12;

/** Logs with at least one set, oldest first, as one line per exercise: the last logged first. */
export function loggedExercises(rows: ExerciseLogRow[]): LoggedExercise[] {
  // Rows come oldest first: an exercise's last row gives its date, its grip and its place in the list.
  const byExercise = new Map<string, { rows: ExerciseLogRow[]; last: number }>();
  for (const [index, row] of rows.entries()) {
    const group = byExercise.get(row.exerciseId);
    if (group) {
      group.rows.push(row);
      group.last = index;
    } else byExercise.set(row.exerciseId, { rows: [row], last: index });
  }

  return [...byExercise.values()]
    .sort((a, b) => b.last - a.last)
    .map(({ rows: logs }) => {
      const last = logs[logs.length - 1];
      const key = gripSetupKey(last);
      const sameGrip = logs.filter((row) => gripSetupKey(row) === key);
      const loads = sameGrip.map((row) => row.bestKg).filter((kg): kg is number => kg != null);
      return {
        id: last.exerciseId,
        name: last.name,
        category: last.category,
        lastDate: last.date,
        logs: logs.length,
        bestKg: loads.length > 0 ? Math.max(...loads) : null,
        loadOnBodyweight: last.loadOnBodyweight,
        gripLabel: formatGripSetup(last),
        grips: new Set(logs.map(gripSetupKey)).size,
        trend: sameGrip.map((row) => row.bestKg).slice(-TREND_LOGS),
      };
    });
}
