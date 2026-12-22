import { addDays, diffDays, endOfMonth, mondayOf, startOfMonth } from '@/lib/dates';

export type CalendarMode = 'week' | 'month';

export type Period = {
  /** A day of the period: its Monday, or the first of the month. */
  start: string;
  /** Monday and Sunday bounding what is shown. */
  from: string;
  to: string;
};

const FIRST_MONDAY = '1970-01-05';
const FIRST_MONTH = '1970-01-01';

/** Numbers weeks and months, so that the next period is always `index + 1`. */
export function periodIndex(mode: CalendarMode, date: string): number {
  if (mode === 'week') return diffDays(FIRST_MONDAY, mondayOf(date)) / 7;
  const [year, month] = date.split('-').map(Number);
  return (year - 1970) * 12 + month - 1;
}

export function periodAt(mode: CalendarMode, index: number): Period {
  if (mode === 'week') {
    const monday = addDays(FIRST_MONDAY, index * 7);
    return { start: monday, from: monday, to: addDays(monday, 6) };
  }
  const start = startOfMonth(FIRST_MONTH, index);
  return { start, from: mondayOf(start), to: addDays(mondayOf(endOfMonth(start)), 6) };
}

// Momentum: how far ahead of the finger the release is judged, in seconds.
const PROJECTION = 0.2;

/**
 * Page to settle on when the finger lifts: -1, 0 (cancelled) or 1. `travel` is
 * the distance dragged towards the next page and `velocity` its speed, in pages.
 */
export function releaseStep(travel: number, velocity: number): -1 | 0 | 1 {
  'worklet';
  const projected = travel + velocity * PROJECTION;
  // A page only turns to the side it was dragged to.
  if (projected > 0.5 && travel > 0) return 1;
  if (projected < -0.5 && travel < 0) return -1;
  return 0;
}
