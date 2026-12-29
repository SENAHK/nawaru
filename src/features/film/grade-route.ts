// How grades are drawn in the Film theme: a hold for each grade, and the
// route they form in the grade picker. Pure.

import { boulderGrades, type BoulderGradeSystem } from '@/lib/grades';

export type HoldShape = 'edge' | 'pinch' | 'pocket' | 'sloper';
type Tint = 'orange' | 'pink' | 'purple' | 'red' | 'teal';
export type GradeHold = `${HoldShape}-${Tint}` | 'pocket-grey' | 'sloper-grey';

/** Height of a hold for a width of 1. */
export const HOLD_RATIO: Record<HoldShape, number> = { edge: 0.405, pinch: 2.2, pocket: 0.74, sloper: 0.97 };

export const shapeOf = (hold: GradeHold) => hold.split('-')[0] as HoldShape;

const FONT_TINTS: Record<string, Tint> = { 4: 'teal', 5: 'orange', 6: 'red', 7: 'purple', 8: 'pink' };
const FONT_SHAPES: Record<string, HoldShape> = { A: 'sloper', B: 'pocket', C: 'pinch' };

/** V grades have no letter: four of them share a colour. */
export const V_BAND = 4;
const V_TINTS: Tint[] = ['teal', 'orange', 'red', 'purple', 'pink'];
const V_SHAPES: HoldShape[] = ['sloper', 'pocket', 'pinch', 'edge'];

/** The hold that stands for a grade: the colour says the level, the shape the grade in it. */
export function gradeHold(system: BoulderGradeSystem, grade: string): GradeHold | null {
  const index = boulderGrades(system).indexOf(grade);
  if (index < 0) return null;
  if (system === 'v_scale') {
    const band = Math.floor(index / V_BAND);
    // Shifted by one from a band to the next, so a column is not all the same shape.
    return `${V_SHAPES[(index + band) % V_SHAPES.length]}-${V_TINTS[band]}`;
  }
  if (grade === '3') return 'pocket-grey';
  if (grade === '9A') return 'sloper-grey';
  const tint = FONT_TINTS[grade[0]];
  if (grade.endsWith('+')) return `edge-${tint}`;
  return `${FONT_SHAPES[grade[1]] ?? (grade === '4' ? 'pocket' : 'sloper')}-${tint}`;
}

/** The next grade up or down the scale, or null at its ends. */
export function gradeBeside(system: BoulderGradeSystem, grade: string, step: 1 | -1): string | null {
  const grades = boulderGrades(system);
  const index = grades.indexOf(grade);
  return index < 0 ? null : (grades[index + step] ?? null);
}

export type RouteHold = {
  /** Place of its grade in the scale. */
  index: number;
  label: string;
  hold: GradeHold;
  /** Middle of the hold, on a wall 390 wide. */
  x: number;
  width: number;
  rotation: number;
};

type RouteSpot = [grade: string, label: string, hold: GradeHold, x: number, width: number, rotation: number];

const routes: Record<BoulderGradeSystem, RouteSpot[]> = {
  font: [
    ['3', '3', 'pocket-grey', 262, 46, -6],
    ['4', '4', 'edge-teal', 338, 62, 8],
    ['5', '5', 'sloper-orange', 248, 56, -5],
    ['6A', '6', 'sloper-red', 330, 66, 4],
    ['7A', '7', 'pocket-purple', 240, 74, -8],
    ['8A', '8', 'edge-pink', 336, 88, 6],
    ['9A', '9', 'sloper-grey', 286, 60, 0],
  ],
  v_scale: [
    ['VB', 'VB', 'sloper-teal', 262, 56, -6],
    ['V3', 'V3', 'pocket-orange', 338, 70, 6],
    ['V7', 'V7', 'pinch-red', 248, 33, -8],
    ['V11', 'V11', 'edge-purple', 330, 86, 5],
    ['V15', 'V15', 'sloper-pink', 240, 64, -7],
    ['V17', 'V17', 'pinch-pink', 336, 30, 8],
  ],
};

/** The holds of the route, from the easiest grade to the hardest. */
export function routeHolds(system: BoulderGradeSystem): RouteHold[] {
  const grades = boulderGrades(system);
  return routes[system].map(([grade, label, hold, x, width, rotation]) => ({
    index: grades.indexOf(grade),
    label,
    hold,
    x,
    width,
    rotation,
  }));
}

/** Horizontal place of a grade on the route: on the line between two holds. */
export function routeX(holds: RouteHold[], index: number): number {
  const next = holds.findIndex((hold) => hold.index >= index);
  if (next <= 0) return holds[next === 0 ? 0 : holds.length - 1].x;
  const [from, to] = [holds[next - 1], holds[next]];
  return from.x + ((to.x - from.x) * (index - from.index)) / (to.index - from.index);
}
