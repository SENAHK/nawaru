// Boulder pyramid: sends per grade under the max, against the doubling rule
// (docs/screens.md S12, "Pyramid"). Pure.

import type { DosageScheme, SetResult } from '@/db/enums';
import { boulderGrades, type BoulderGradeSystem } from '@/lib/grades';

import { gradeLabel, gradeLevel } from './metrics';

/** One boulder of a log: its grade and whether it was sent. */
export type Climb = { grade: string; sent: boolean };

export type PyramidSet = {
  setIndex: number;
  roundIndex: number | null;
  itemIndex: number | null;
  grade: string | null;
  result: SetResult;
};

/**
 * The distinct boulders of a log. A circuit repeats boulders: with a rest
 * between climbs (finger transfer) a round is one boulder done several times;
 * otherwise (4x4) every round repeats the same boulders. A repeated boulder
 * counts once: sent if one of its climbs was, at the highest grade logged.
 */
export function climbsOfLog(scheme: DosageScheme, offS: number | null, sets: PyramidSet[]): Climb[] {
  const graded = sets.filter((set): set is PyramidSet & { grade: string } => set.grade != null);
  if (scheme !== 'circuit') return graded.map((set) => ({ grade: set.grade, sent: set.result === 'success' }));

  const oneBoulderPerRound = (offS ?? 0) > 0;
  const groups = new Map<number, (PyramidSet & { grade: string })[]>();
  for (const set of graded) {
    const key = oneBoulderPerRound ? (set.roundIndex ?? set.setIndex) : (set.itemIndex ?? set.setIndex);
    groups.set(key, [...(groups.get(key) ?? []), set]);
  }
  return [...groups.values()].map((climbs) => {
    const sent = climbs.filter((set) => set.result === 'success');
    const pool = sent.length > 0 ? sent : climbs;
    const hardest = pool.reduce((top, set) => ((gradeLevel(set.grade) ?? -1) > (gradeLevel(top.grade) ?? -1) ? set : top));
    return { grade: hardest.grade, sent: sent.length > 0 };
  });
}

/** Step of a grade on the athlete's scale: half grades in Font, whole grades in V. Null if unknown. */
export function pyramidLevel(grade: string, system: BoulderGradeSystem): number | null {
  const font = gradeLevel(grade);
  if (font == null) return null;
  if (system === 'font') return font;
  return boulderGrades('v_scale').indexOf(gradeLabel(font, 'v_scale'));
}

const labelOf = (level: number, system: BoulderGradeSystem) => boulderGrades(system)[level];

export const PYRAMID_TIERS = 4;
/** Attempts above the max that show the athlete is trying harder boulders. */
const ENOUGH_ATTEMPTS = 3;

export type PyramidTier = { level: number; label: string; sent: number; target: number; missing: number };

export type PyramidProfile = 'balanced' | 'peak' | 'plateau' | 'building';

export type Pyramid = {
  /** Top first: the max, then each step below. */
  tiers: PyramidTier[];
  /** The pyramid to fill to aim for the next grade, top first; empty at the top of the scale. */
  next: PyramidTier[];
  profile: PyramidProfile;
  /** Boulders tried above the max and not sent. */
  attemptsAbove: number;
  sends: number;
};

function tiersFrom(top: number, counts: Map<number, number>, system: BoulderGradeSystem): PyramidTier[] {
  const tiers: PyramidTier[] = [];
  for (let step = 0; step < PYRAMID_TIERS; step++) {
    const level = top - step;
    if (level < 0) break;
    const target = 2 ** step;
    const sent = counts.get(level) ?? 0;
    tiers.push({ level, label: labelOf(level, system), sent, target, missing: Math.max(0, target - sent) });
  }
  return tiers;
}

/** The pyramid of the boulders sent, its profile and the next one. Null without any graded send. */
export function buildPyramid(climbs: Climb[], system: BoulderGradeSystem): Pyramid | null {
  const counts = new Map<number, number>();
  const failedLevels: number[] = [];
  for (const climb of climbs) {
    const level = pyramidLevel(climb.grade, system);
    if (level == null) continue;
    if (climb.sent) counts.set(level, (counts.get(level) ?? 0) + 1);
    else failedLevels.push(level);
  }
  if (counts.size === 0) return null;

  const max = Math.max(...counts.keys());
  const tiers = tiersFrom(max, counts, system);
  const top = boulderGrades(system).length - 1;
  const next = max < top ? tiersFrom(max + 1, counts, system) : [];
  const attemptsAbove = failedLevels.filter((level) => level > max).length;

  const lower = tiers.slice(1);
  const full = lower.every((tier) => tier.sent >= tier.target);
  const wide = lower.length > 0 && lower.every((tier) => tier.sent >= tier.target * 2);
  const profile: PyramidProfile = lower.some((tier) => tier.sent < tier.target / 2)
    ? 'peak'
    : full && wide && attemptsAbove < ENOUGH_ATTEMPTS
      ? 'plateau'
      : full
        ? 'balanced'
        : 'building';

  return { tiers, next, profile, attemptsAbove, sends: [...counts.values()].reduce((sum, n) => sum + n, 0) };
}
