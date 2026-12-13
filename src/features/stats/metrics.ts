// Training statistics: volume, intensity, load, distribution (docs/screens.md
// §3.5). Pure: the queries in src/db/queries/stats.ts feed it.

import type {
  BodyRegion,
  Category,
  DosageScheme,
  EffortScale,
  FingerCount,
  GripType,
  MuscleRole,
  SetResult,
  Side,
} from '@/db/enums';
import { categories } from '@/db/enums';
import { addDays, diffDays, mondayOf } from '@/lib/dates';
import { boulderGrades, type BoulderGradeSystem } from '@/lib/grades';

// ---------------------------------------------------------------------------
// Input

export type StatSet = {
  setIndex: number;
  roundIndex: number | null;
  repsDone: number | null;
  durationS: number | null;
  loadKg: number | null;
  grade: string | null;
  gradeSystem: string | null;
  result: SetResult;
  effortValue: number | null;
};

export type StatMuscle = { id: string; name: string; region: BodyRegion; role: MuscleRole };

export type StatDosage = {
  sets: number | null;
  reps: number | null;
  durationS: number | null;
  onS: number | null;
  offS: number | null;
  restBetweenSetsS: number | null;
  rounds: number | null;
  itemsPerRound: number | null;
  slotDurationS: number | null;
  totalDurationS: number | null;
};

export type StatLog = {
  id: string;
  exerciseId: string;
  exerciseName: string;
  category: Category;
  scheme: DosageScheme;
  loadOnBodyweight: boolean;
  muscles: StatMuscle[];
  gripType: GripType | null;
  fingerCount: FingerCount | null;
  side: Side | null;
  dosage: StatDosage;
  targetLoadKg: number | null;
  effortScale: EffortScale | null;
  effortValue: number | null;
  sets: StatSet[];
};

export type StatWorkout = {
  id: string;
  /** Day it was performed (YYYY-MM-DD). */
  date: string;
  startedAt: number | null;
  endedAt: number | null;
  /** Planned week of the program session it fulfils, null for a free session. */
  week: number | null;
  logs: StatLog[];
};

// ---------------------------------------------------------------------------
// Effort and session load

/** RPE assumed for a session with no effort at all: "moderate". */
export const DEFAULT_RPE = 6;
const feelAsRpe = [5, 6.5, 8, 9, 10];

/** Any effort value on the RPE scale (1 to 10). */
export function toRpe(scale: EffortScale, value: number): number {
  switch (scale) {
    case 'rpe':
      return value;
    case 'rir':
      return Math.max(1, Math.min(10, 10 - value));
    case 'feel':
      return feelAsRpe[Math.round(value) - 1] ?? DEFAULT_RPE;
  }
}

const mean = (values: number[]): number | null =>
  values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;

/** Effort of an exercise, as RPE: the global effort, or else the mean of its sets. */
export function logRpe(log: StatLog): number | null {
  if (!log.effortScale) return null;
  if (log.effortValue != null) return toRpe(log.effortScale, log.effortValue);
  const scale = log.effortScale;
  return mean(log.sets.flatMap((set) => (set.effortValue == null ? [] : [toRpe(scale, set.effortValue)])));
}

/**
 * Effort of a session, deduced from what was logged: the effort of each
 * exercise (RIR, RPE or feel, as RPE), weighted by its effective sets so a
 * long block weighs more than a short one. Null when no effort was logged.
 */
export function workoutRpe(workout: StatWorkout): number | null {
  let weighted = 0;
  let weight = 0;
  for (const log of workout.logs) {
    const rpe = logRpe(log);
    const sets = effectiveSets(log);
    if (rpe == null || sets === 0) continue;
    weighted += rpe * sets;
    weight += sets;
  }
  return weight === 0 ? null : weighted / weight;
}

/** Seconds of work and rest for the units of a log that were done (an estimate). */
function logSeconds(log: StatLog): number {
  const d = log.dosage;
  const rest = d.restBetweenSetsS ?? 0;
  const units = doneUnits(log);
  switch (log.scheme) {
    case 'reps':
      return units * ((d.reps ?? 5) * 4 + rest);
    case 'isometric':
      return units * ((d.durationS ?? 10) + rest);
    case 'intervals':
      return units * ((d.reps ?? 1) * ((d.onS ?? 7) + (d.offS ?? 3)) + rest);
    case 'circuit':
      return units * ((d.itemsPerRound ?? 4) * (60 + (d.offS ?? 0)) + rest);
    case 'slots':
      return units * (d.slotDurationS ?? 180);
    case 'free_duration':
      return log.sets.reduce((sum, set) => sum + (set.durationS ?? 0), 0) || (log.sets.length > 0 ? (d.totalDurationS ?? 0) : 0);
  }
}

const MIN_CLOCKED_MIN = 5;
const MAX_CLOCKED_MIN = 4 * 60;

/**
 * Length of a session in minutes: start to end when both are known and
 * plausible, or else estimated from what was logged.
 */
export function workoutMinutes(workout: StatWorkout): { minutes: number; estimated: boolean } {
  if (workout.startedAt != null && workout.endedAt != null) {
    const minutes = (workout.endedAt - workout.startedAt) / 60000;
    if (minutes >= MIN_CLOCKED_MIN && minutes <= MAX_CLOCKED_MIN) return { minutes, estimated: false };
  }
  const seconds = workout.logs.reduce((sum, log) => sum + logSeconds(log), 0);
  return { minutes: seconds / 60, estimated: true };
}

/** Session load (Foster): minutes × RPE. `assumedRpe` when no effort was given at all. */
export function workoutLoad(workout: StatWorkout): { load: number; rpe: number | null; assumedRpe: boolean } {
  const rpe = workoutRpe(workout);
  const { minutes } = workoutMinutes(workout);
  return { load: Math.round(minutes * (rpe ?? DEFAULT_RPE)), rpe, assumedRpe: rpe == null };
}

// ---------------------------------------------------------------------------
// Volume

/** Number of units done: sets, rounds (circuit) or slots. Sides of one set count once. */
function doneUnits(log: StatLog): number {
  if (log.scheme === 'circuit') return new Set(log.sets.map((set) => set.roundIndex ?? set.setIndex)).size;
  if (log.scheme === 'free_duration') return log.sets.length > 0 ? 1 : 0;
  return new Set(log.sets.map((set) => set.setIndex)).size;
}

const FREE_DURATION_SET_S = 10 * 60;

/**
 * Effective sets: the common unit of volume across exercises. A set, a round
 * of a circuit or a slot is one; a free duration counts one per 10 minutes.
 */
export function effectiveSets(log: StatLog): number {
  if (log.scheme === 'free_duration') {
    const seconds = log.sets.reduce((sum, set) => sum + (set.durationS ?? log.dosage.totalDurationS ?? 0), 0);
    return Math.round((seconds / FREE_DURATION_SET_S) * 10) / 10;
  }
  return doneUnits(log);
}

/** Seconds under tension of a hang or isometric exercise (all sides). */
export function timeUnderTension(log: StatLog): number {
  if (log.scheme === 'isometric') {
    return log.sets.reduce((sum, set) => sum + (set.durationS ?? log.dosage.durationS ?? 0), 0);
  }
  if (log.scheme === 'intervals') {
    return log.sets.reduce((sum, set) => sum + (set.repsDone ?? log.dosage.reps ?? 0) * (log.dosage.onS ?? 0), 0);
  }
  return 0;
}

const repsOf = (log: StatLog, set: StatSet) => set.repsDone ?? log.dosage.reps ?? 0;

/** Weight moved by one rep: bodyweight plus the load when hung on the body; null if unknown. */
function movedKg(log: StatLog, set: StatSet, bodyweightKg: number | null): number | null {
  if (log.loadOnBodyweight) return bodyweightKg == null ? null : bodyweightKg + (set.loadKg ?? 0);
  return set.loadKg;
}

// ---------------------------------------------------------------------------
// Grades

/** Font grade of each V grade, to compare climbs logged in either system. */
const vToFont: Record<string, string> = {
  VB: '4', V0: '5', V1: '5+', V2: '6A', V3: '6A+', V4: '6B+', V5: '6C', V6: '7A', V7: '7A+',
  V8: '7B+', V9: '7C', V10: '7C+', V11: '8A', V12: '8A+', V13: '8B', V14: '8B+', V15: '8C',
  V16: '8C+', V17: '9A',
};

/** Position of a grade on the Font scale, null if unknown. */
export function gradeLevel(grade: string): number | null {
  const font = boulderGrades('font');
  const index = font.indexOf(vToFont[grade] ?? grade);
  return index < 0 ? null : index;
}

/** Grade label in the athlete's system for a Font level (rounded). */
export function gradeLabel(level: number, system: BoulderGradeSystem): string {
  const font = boulderGrades('font');
  const index = Math.max(0, Math.min(font.length - 1, Math.round(level)));
  if (system === 'font') return font[index];
  // Closest V grade to that Font level.
  let best = 'VB';
  let gap = Infinity;
  for (const [v, f] of Object.entries(vToFont)) {
    const distance = Math.abs(font.indexOf(f) - index);
    if (distance < gap) {
      best = v;
      gap = distance;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Aggregates

export type FamilyTotals = {
  fingers: { hangSeconds: number; sets: number; avgLoadKg: number | null; avgPercentBw: number | null };
  strength: { reps: number; tonnageKg: number | null; sets: number; avgRpe: number | null };
  climbing: { climbs: number; sent: number; avgGrade: number | null; maxGrade: number | null };
  sessions: { count: number; load: number; avgRpe: number | null; minutes: number; assumedRpe: number };
};

export function familyTotals(workouts: StatWorkout[], bodyweightKg: number | null): FamilyTotals {
  const hangLoads: number[] = [];
  const strengthRpes: number[] = [];
  const sentLevels: number[] = [];
  const totals: FamilyTotals = {
    fingers: { hangSeconds: 0, sets: 0, avgLoadKg: null, avgPercentBw: null },
    strength: { reps: 0, tonnageKg: null, sets: 0, avgRpe: null },
    climbing: { climbs: 0, sent: 0, avgGrade: null, maxGrade: null },
    sessions: { count: 0, load: 0, avgRpe: null, minutes: 0, assumedRpe: 0 },
  };
  const sessionRpes: number[] = [];

  for (const workout of workouts) {
    if (workout.logs.every((log) => log.sets.length === 0)) continue;
    const { load, rpe, assumedRpe } = workoutLoad(workout);
    totals.sessions.count += 1;
    totals.sessions.load += load;
    totals.sessions.minutes += workoutMinutes(workout).minutes;
    if (rpe != null) sessionRpes.push(rpe);
    if (assumedRpe) totals.sessions.assumedRpe += 1;

    for (const log of workout.logs) {
      if (log.category === 'fingers') {
        totals.fingers.hangSeconds += timeUnderTension(log);
        totals.fingers.sets += effectiveSets(log);
        if (log.loadOnBodyweight && (log.scheme === 'isometric' || log.scheme === 'intervals')) {
          for (const set of log.sets) if (set.result === 'success' && set.loadKg != null) hangLoads.push(set.loadKg);
        }
      }
      if (log.category === 'strength') {
        totals.strength.sets += effectiveSets(log);
        const rpe = logRpe(log);
        if (rpe != null) strengthRpes.push(rpe);
        if (log.scheme === 'reps') {
          for (const set of log.sets) {
            const reps = repsOf(log, set);
            totals.strength.reps += reps;
            const kg = movedKg(log, set, bodyweightKg);
            if (kg != null && kg > 0) totals.strength.tonnageKg = (totals.strength.tonnageKg ?? 0) + reps * kg;
          }
        }
      }
      if (log.category === 'climbing' && (log.scheme === 'circuit' || log.scheme === 'slots')) {
        for (const set of log.sets) {
          totals.climbing.climbs += 1;
          if (set.result !== 'success') continue;
          totals.climbing.sent += 1;
          const level = set.grade ? gradeLevel(set.grade) : null;
          if (level != null) sentLevels.push(level);
        }
      }
    }
  }

  totals.fingers.avgLoadKg = mean(hangLoads);
  if (bodyweightKg != null && totals.fingers.avgLoadKg != null) {
    totals.fingers.avgPercentBw = Math.round(((bodyweightKg + totals.fingers.avgLoadKg) / bodyweightKg) * 100);
  }
  totals.strength.avgRpe = mean(strengthRpes);
  totals.climbing.avgGrade = mean(sentLevels);
  totals.climbing.maxGrade = sentLevels.length > 0 ? Math.max(...sentLevels) : null;
  totals.sessions.avgRpe = mean(sessionRpes);
  if (totals.strength.tonnageKg != null) totals.strength.tonnageKg = Math.round(totals.strength.tonnageKg);
  return totals;
}

export type Share = { key: string; label: string; value: number };

/** Effective sets per muscle: a primary muscle counts the whole set, a secondary one half. */
export function muscleVolume(workouts: StatWorkout[]): (Share & { region: BodyRegion })[] {
  const byMuscle = new Map<string, Share & { region: BodyRegion }>();
  for (const log of workouts.flatMap((workout) => workout.logs)) {
    const sets = effectiveSets(log);
    if (sets === 0) continue;
    for (const muscle of log.muscles) {
      const entry = byMuscle.get(muscle.id) ?? { key: muscle.id, label: muscle.name, region: muscle.region, value: 0 };
      entry.value += sets * (muscle.role === 'primary' ? 1 : 0.5);
      byMuscle.set(muscle.id, entry);
    }
  }
  return sortShares([...byMuscle.values()]);
}

/** Effective sets per exercise category. */
export function categoryVolume(logs: StatLog[]): Record<Category, number> {
  const volume = Object.fromEntries(categories.map((category) => [category, 0])) as Record<Category, number>;
  for (const log of logs) volume[log.category] += effectiveSets(log);
  return volume;
}

/** Seconds hung per grip type and per finger count (hangboard and finger exercises with a grip). */
export function gripVolume(workouts: StatWorkout[]): { grips: Share[]; fingers: Share[] } {
  const grips = new Map<string, number>();
  const fingers = new Map<string, number>();
  for (const log of workouts.flatMap((workout) => workout.logs)) {
    const seconds = timeUnderTension(log);
    if (seconds === 0) continue;
    if (log.gripType) grips.set(log.gripType, (grips.get(log.gripType) ?? 0) + seconds);
    if (log.fingerCount) fingers.set(log.fingerCount, (fingers.get(log.fingerCount) ?? 0) + seconds);
  }
  const shares = (map: Map<string, number>) =>
    sortShares([...map.entries()].map(([key, value]) => ({ key, label: key, value })));
  return { grips: shares(grips), fingers: shares(fingers) };
}

const sortShares = <T extends Share>(shares: T[]): T[] =>
  shares
    .map((share) => ({ ...share, value: Math.round(share.value * 10) / 10 }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));

export type FailureRow = { exerciseId: string; name: string; fails: number; total: number };

/** Failed sets: the overall rate and the exercises with the most failures. */
export function failures(workouts: StatWorkout[]): { rate: number | null; fails: number; total: number; exercises: FailureRow[] } {
  const byExercise = new Map<string, FailureRow>();
  let fails = 0;
  let total = 0;
  for (const log of workouts.flatMap((workout) => workout.logs)) {
    // A free duration has no attempt to fail.
    if (log.scheme === 'free_duration') continue;
    const row = byExercise.get(log.exerciseId) ?? { exerciseId: log.exerciseId, name: log.exerciseName, fails: 0, total: 0 };
    for (const set of log.sets) {
      row.total += 1;
      total += 1;
      if (set.result === 'fail') {
        row.fails += 1;
        fails += 1;
      }
    }
    byExercise.set(log.exerciseId, row);
  }
  const exercises = [...byExercise.values()]
    .filter((row) => row.fails > 0)
    .sort((a, b) => b.fails / b.total - a.fails / a.total || b.fails - a.fails);
  return { rate: total === 0 ? null : fails / total, fails, total, exercises };
}

// ---------------------------------------------------------------------------
// Weeks

export type WeekStats = {
  key: string;
  /** Short label under the bar: "W3", or the Monday for calendar weeks. */
  label: string;
  sets: Record<Category, number>;
  /** Effective sets prescribed for the week, when there is a plan. */
  plannedSets: number | null;
  load: number;
  rpe: number | null;
  failRate: number | null;
  sessions: number;
  /** Effective sets per muscle in the week (done, or planned for a plan). */
  muscles: (Share & { region: BodyRegion })[];
  /** Seconds hung per grip and per finger count in the week. */
  grips: { grips: Share[]; fingers: Share[] };
};

function weekStats(
  key: string,
  label: string,
  workouts: StatWorkout[],
  plannedSets: number | null,
  /** Workouts the muscles and grips of the week come from: the done ones, or the plan. */
  distributionFrom?: StatWorkout[],
): WeekStats {
  const done = workouts.filter((workout) => workout.logs.some((log) => log.sets.length > 0));
  const source = distributionFrom ?? done;
  const rpes = done.flatMap((workout) => {
    const rpe = workoutRpe(workout);
    return rpe == null ? [] : [rpe];
  });
  return {
    key,
    label,
    sets: categoryVolume(done.flatMap((workout) => workout.logs)),
    plannedSets,
    load: done.reduce((sum, workout) => sum + workoutLoad(workout).load, 0),
    rpe: mean(rpes),
    failRate: failures(done).rate,
    sessions: done.length,
    muscles: muscleVolume(source),
    grips: gripVolume(source),
  };
}

/** Values of shares divided by a number of weeks: the weekly average of a total. */
export function perWeek<T extends Share>(shares: T[], weeks: number): T[] {
  const divisor = Math.max(1, weeks);
  return shares.map((share) => ({ ...share, value: Math.round((share.value / divisor) * 10) / 10 }));
}

/** The last `count` calendar weeks (Monday to Sunday), oldest first. */
export function calendarWeeks(workouts: StatWorkout[], today: string, count = 8): (WeekStats & { monday: string })[] {
  const thisMonday = mondayOf(today);
  return Array.from({ length: count }, (_, index) => {
    const monday = addDays(thisMonday, (index - count + 1) * 7);
    const sunday = addDays(monday, 6);
    const inWeek = workouts.filter((workout) => workout.date >= monday && workout.date <= sunday);
    return { ...weekStats(monday, monday, inWeek, null), monday };
  });
}

/**
 * Weeks 1 to `totalWeeks` of a program, with the sets prescribed for each.
 * `distribution` says where the muscles and grips of each week come from.
 */
export function programWeeks(
  workouts: StatWorkout[],
  planned: StatWorkout[],
  totalWeeks: number,
  distribution: 'done' | 'planned',
): WeekStats[] {
  return Array.from({ length: totalWeeks }, (_, index) => {
    const week = index + 1;
    const plannedInWeek = planned.filter((session) => session.week === week);
    const plannedSets = plannedInWeek
      .flatMap((session) => session.logs)
      .reduce((sum, log) => sum + effectiveSets(log), 0);
    return weekStats(
      `w${week}`,
      `W${week}`,
      workouts.filter((workout) => workout.week === week),
      Math.round(plannedSets * 10) / 10,
      distribution === 'planned' ? plannedInWeek : undefined,
    );
  });
}

export const totalSets = (week: Pick<WeekStats, 'sets'>) =>
  Math.round(Object.values(week.sets).reduce((sum, value) => sum + value, 0) * 10) / 10;

// ---------------------------------------------------------------------------
// Acute : chronic workload ratio

export type LoadZone = 'low' | 'optimal' | 'caution' | 'high';

export type LoadRatio = {
  /** Load of the last 7 days. */
  acute: number;
  /** Weekly average of the last 28 days. */
  chronic: number;
  ratio: number | null;
  zone: LoadZone | null;
};

/** Less than three weeks of history gives no meaningful ratio. */
const MIN_HISTORY_DAYS = 21;

export function loadZone(ratio: number): LoadZone {
  if (ratio < 0.8) return 'low';
  if (ratio <= 1.3) return 'optimal';
  if (ratio <= 1.5) return 'caution';
  return 'high';
}

export function loadRatio(workouts: StatWorkout[], today: string, firstWorkoutDate: string | null): LoadRatio {
  const loadSince = (days: number) =>
    workouts
      .filter((workout) => workout.date > addDays(today, -days) && workout.date <= today)
      .reduce((sum, workout) => sum + workoutLoad(workout).load, 0);
  const acute = loadSince(7);
  const chronic = Math.round(loadSince(28) / 4);
  const enoughHistory = firstWorkoutDate != null && diffDays(firstWorkoutDate, today) >= MIN_HISTORY_DAYS;
  if (!enoughHistory || chronic === 0) return { acute, chronic, ratio: null, zone: null };
  const ratio = Math.round((acute / chronic) * 100) / 100;
  return { acute, chronic, ratio, zone: loadZone(ratio) };
}

// ---------------------------------------------------------------------------
// Plan versus done

export type PlanVsDone = {
  sessions: { done: number; missed: number; upcoming: number; total: number };
  /** Effective sets done / prescribed, for the sessions already due or done. */
  volume: { done: number; planned: number };
  /** Exercises with a target load: how many reached it with a successful set. */
  targets: { hit: number; total: number; avgGapKg: number | null };
};

export function planVsDone(
  sessions: { status: 'planned' | 'in_progress' | 'done' | 'missed'; date: string; workoutId: string | null; plannedSessionId: string }[],
  workouts: StatWorkout[],
  plannedBySession: Map<string, StatLog[]>,
  today: string,
): PlanVsDone {
  const done = sessions.filter((session) => session.status === 'done' || session.status === 'in_progress');
  const missed = sessions.filter((session) => session.status === 'missed');
  const due = sessions.filter((session) => session.workoutId != null || session.date <= today);
  const planned = due
    .flatMap((session) => plannedBySession.get(session.plannedSessionId) ?? [])
    .reduce((sum, log) => sum + effectiveSets(log), 0);
  const logs = workouts.flatMap((workout) => workout.logs);
  const doneSets = logs.reduce((sum, log) => sum + effectiveSets(log), 0);

  const gaps: number[] = [];
  let hit = 0;
  let total = 0;
  for (const log of logs) {
    if (log.targetLoadKg == null || log.sets.length === 0) continue;
    total += 1;
    const loads = log.sets.flatMap((set) => (set.result === 'success' && set.loadKg != null ? [set.loadKg] : []));
    if (loads.length === 0) continue;
    const best = Math.max(...loads);
    gaps.push(best - log.targetLoadKg);
    if (best >= log.targetLoadKg - 0.01) hit += 1;
  }
  const gap = mean(gaps);
  return {
    sessions: {
      done: done.length,
      missed: missed.length,
      upcoming: sessions.length - done.length - missed.length,
      total: sessions.length,
    },
    volume: { done: Math.round(doneSets * 10) / 10, planned: Math.round(planned * 10) / 10 },
    targets: { hit, total, avgGapKg: gap == null ? null : Math.round(gap * 10) / 10 },
  };
}

// ---------------------------------------------------------------------------
// A prescription as the log it plans

export type PlannedPrescription = Omit<StatLog, 'sets' | 'effortValue' | 'targetLoadKg'> & {
  /** Load in kg when the prescription gives one (not a % of a reference). */
  loadKg: number | null;
};

/** The sets a prescription asks for, all successful, so plans and logs add up the same way. */
export function plannedLog(prescription: PlannedPrescription): StatLog {
  const d = prescription.dosage;
  const sides = prescription.side === 'alternate' ? 2 : 1;
  const sets: StatSet[] = [];
  const push = (setIndex: number, roundIndex: number | null, durationS: number | null) =>
    sets.push({
      setIndex,
      roundIndex,
      repsDone: d.reps,
      durationS,
      loadKg: prescription.loadKg,
      grade: null,
      gradeSystem: null,
      result: 'success',
      effortValue: null,
    });
  switch (prescription.scheme) {
    case 'circuit':
      for (let round = 1; round <= (d.rounds ?? 0); round++) {
        for (let item = 1; item <= (d.itemsPerRound ?? 1); item++) push(round, round, null);
      }
      break;
    case 'free_duration':
      push(1, null, d.totalDurationS);
      break;
    case 'slots':
      for (let set = 1; set <= (d.sets ?? 0); set++) push(set, null, d.slotDurationS);
      break;
    default:
      for (let set = 1; set <= (d.sets ?? 0); set++) {
        for (let side = 0; side < sides; side++) push(set, null, d.durationS);
      }
  }
  const { loadKg, ...rest } = prescription;
  return { ...rest, targetLoadKg: loadKg, effortValue: null, sets };
}

// ---------------------------------------------------------------------------
// Test results before and after

export type ReferencePoint = {
  exerciseId: string;
  exerciseName: string;
  key: string;
  label: string;
  measuredOn: string;
  valueKg: number;
};

export type ReferenceChange = {
  key: string;
  exerciseName: string;
  label: string;
  before: { date: string; kg: number };
  after: { date: string; kg: number };
  changeKg: number;
};

/**
 * First and last test result of each combination measured during a period
 * (and up to four weeks before it, for a test done just before the start).
 */
export function referenceChanges(references: ReferencePoint[], from: string, to: string): ReferenceChange[] {
  const inWindow = references
    .filter((ref) => ref.measuredOn >= addDays(from, -28) && ref.measuredOn <= to)
    .sort((a, b) => a.measuredOn.localeCompare(b.measuredOn));
  const groups = new Map<string, ReferencePoint[]>();
  for (const ref of inWindow) groups.set(ref.key, [...(groups.get(ref.key) ?? []), ref]);
  const changes: ReferenceChange[] = [];
  for (const [key, refs] of groups) {
    const first = refs[0];
    const last = refs.at(-1)!;
    if (refs.length < 2 || first.measuredOn === last.measuredOn) continue;
    changes.push({
      key,
      exerciseName: first.exerciseName,
      label: first.label,
      before: { date: first.measuredOn, kg: first.valueKg },
      after: { date: last.measuredOn, kg: last.valueKg },
      changeKg: Math.round((last.valueKg - first.valueKg) * 10) / 10,
    });
  }
  return changes.sort((a, b) => a.exerciseName.localeCompare(b.exerciseName) || a.label.localeCompare(b.label));
}
