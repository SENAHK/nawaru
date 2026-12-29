// How grades are drawn in the Film theme: a hold for each grade, and the
// route they form in the grade picker. Pure.

import { boulderGrades, type BoulderGradeSystem } from '@/lib/grades';

import { HOLD_RATIOS, type HoldShape } from './pile';

type Tint = 'orange' | 'pink' | 'purple' | 'red' | 'teal';
export type GradeHold = `${HoldShape}-${Tint}` | 'pocket-grey' | 'sloper-grey';

/** Height of a hold for a width of 1. */
export const holdRatio = (hold: GradeHold) => HOLD_RATIOS[hold.split('-')[0] as HoldShape];

/** One colour per level, from the easiest. */
const TINTS: Tint[] = ['teal', 'orange', 'red', 'purple', 'pink'];
/** The shapes take turns all along the scale. The order keeps the levels of the Font route apart. */
const SHAPES: HoldShape[] = ['pocket', 'edge', 'pyramid', 'stump', 'plank', 'crescent', 'sloper', 'pinch', 'ridge'];

/** V grades have no letter: four of them share a colour. */
const V_BAND = 4;

/** The hold that stands for a grade, different for each: the colour says the level, the shape tells close grades apart. */
export function gradeHold(system: BoulderGradeSystem, grade: string): GradeHold | null {
  const grades = boulderGrades(system);
  const index = grades.indexOf(grade);
  if (index < 0) return null;
  if (grade === '3') return 'pocket-grey';
  if (grade === '9A') return 'sloper-grey';
  const level = system === 'font' ? Number(grade[0]) - 4 : Math.floor(index / V_BAND);
  // The last grade skips a shape: its turn falls on one the route already shows.
  const turn = index === grades.length - 1 ? index + 1 : index;
  return `${SHAPES[turn % SHAPES.length]}-${TINTS[level]}`;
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

type RouteSpot = [grade: string, label: string, x: number, width: number, rotation: number];

const routes: Record<BoulderGradeSystem, RouteSpot[]> = {
  font: [
    ['3', '3', 262, 46, -6],
    ['4', '4', 338, 62, 8],
    ['5', '5', 248, 62, -5],
    ['6A', '6', 330, 56, 4],
    ['7A', '7', 240, 74, -4],
    ['8A', '8', 334, 94, -4],
    ['9A', '9', 286, 60, 0],
  ],
  v_scale: [
    ['VB', 'VB', 262, 56, -6],
    ['V3', 'V3', 334, 76, 6],
    ['V7', 'V7', 248, 84, -4],
    ['V11', 'V11', 330, 74, 5],
    ['V15', 'V15', 240, 34, -8],
    ['V17', 'V17', 330, 86, 5],
  ],
};

/** The holds of the route, from the easiest grade to the hardest. */
export function routeHolds(system: BoulderGradeSystem): RouteHold[] {
  const grades = boulderGrades(system);
  return routes[system].flatMap(([grade, label, x, width, rotation]) => {
    const hold = gradeHold(system, grade);
    return hold ? [{ index: grades.indexOf(grade), label, hold, x, width, rotation }] : [];
  });
}

/** Horizontal place of a grade on the route: on the line between two holds. */
export function routeX(holds: RouteHold[], index: number): number {
  const next = holds.findIndex((hold) => hold.index >= index);
  if (next <= 0) return holds[next === 0 ? 0 : holds.length - 1].x;
  const [from, to] = [holds[next - 1], holds[next]];
  return from.x + ((to.x - from.x) * (index - from.index)) / (to.index - from.index);
}
