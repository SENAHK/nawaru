// What the Film screens say of an exercise or a session: figures, short
// dosages, groups. Pure (tests/film/figures.test.ts).

import type { Category } from '@/db/enums';
import type { SessionItem } from '@/db/queries/schedule';
import { setCount } from '@/features/timer/build-steps';
import type { TimerDosage } from '@/features/timer/types';
import { formatCountdown, formatDuration } from '@/lib/format';

/** The tiles of the library, the widest category first. */
export const tileCategories: readonly Category[] = ['strength', 'fingers', 'climbing', 'mobility', 'warmup'];

export type Figure = { label: string; value: string; unit?: string };

/** "45" s, "60" min, "2:30". */
export function durationFigure(label: string, seconds: number): Figure {
  if (seconds < 60) return { label, value: String(seconds), unit: 's' };
  if (seconds % 60 === 0) return { label, value: String(seconds / 60), unit: 'min' };
  return { label, value: formatCountdown(seconds * 1000) };
}

/** "+35" kg, "BW", "20" kg. */
export function loadFigure(kg: number, onBodyweight: boolean): Figure {
  if (!onBodyweight) return { label: 'Load', value: String(kg), unit: 'kg' };
  if (kg === 0) return { label: 'Load', value: 'BW' };
  return { label: 'Load', value: `${kg > 0 ? '+' : '−'}${Math.abs(kg)}`, unit: 'kg' };
}

/** "+5 kg" as its number and its unit, set smaller next to it. "6h 20" and "BW" stay whole. */
export function splitUnit(text: string): { value: string; unit?: string } {
  const match = /^(.*\d)\s?(kg|t|min|s|%)$/.exec(text);
  return match ? { value: match[1], unit: match[2] } : { value: text };
}

type FigureItem = Pick<SessionItem, 'dosage' | 'loadKg' | 'loadOnBodyweight'>;

/** Up to three big figures: how many, how much, how heavy. */
export function itemFigures({ dosage, loadKg, loadOnBodyweight }: FigureItem): Figure[] {
  const load = loadKg == null ? [] : [loadFigure(loadKg, loadOnBodyweight)];
  const count = (label: string, value: number | null | undefined): Figure[] =>
    value == null ? [] : [{ label, value: String(value) }];
  switch (dosage.scheme) {
    case 'reps':
      return [...count('Sets', dosage.sets), ...count('Reps', dosage.reps), ...load];
    case 'isometric':
      return [...count('Sets', dosage.sets), durationFigure('Hold', dosage.durationS ?? 0), ...load];
    case 'intervals':
      return [
        ...count('Sets', dosage.sets),
        ...count('Reps', dosage.reps),
        ...(load.length > 0 ? load : [{ label: 'On / off', value: `${dosage.onS ?? 0}/${dosage.offS ?? 0}`, unit: 's' }]),
      ];
    case 'circuit':
      return [
        ...count(dosage.offS ? 'Boulders' : 'Rounds', dosage.rounds),
        ...count('Climbs', dosage.itemsPerRound),
      ];
    case 'slots':
      return [...count('Slots', dosage.sets), durationFigure('Each', dosage.slotDurationS ?? 0)];
    case 'free_duration':
      return [durationFigure('Time', dosage.totalDurationS ?? 0)];
  }
}

/** The dosage in a list row: "4 × 8", "3 × 10s", "60 min". */
export function shortDosage(dosage: TimerDosage): string {
  switch (dosage.scheme) {
    case 'reps':
      return `${dosage.sets ?? 0} × ${dosage.reps ?? 0}`;
    case 'isometric':
      return `${dosage.sets ?? 0} × ${formatDuration(dosage.durationS ?? 0)}`;
    case 'intervals':
      return `${dosage.sets ?? 0} × ${dosage.reps ?? 0} × ${dosage.onS ?? 0}:${dosage.offS ?? 0}`;
    case 'circuit':
      return `${dosage.rounds ?? 0} × ${dosage.itemsPerRound ?? 0}`;
    case 'slots':
      return `${dosage.sets ?? 0} × ${formatDuration(dosage.slotDurationS ?? 0)}`;
    case 'free_duration': {
      const { value, unit } = durationFigure('', dosage.totalDurationS ?? 0);
      return unit ? `${value} ${unit}` : value;
    }
  }
}

type CountedItem = Pick<SessionItem, 'dosage'>;

const isOpenEnded = (item: CountedItem) => item.dosage.scheme === 'free_duration';

/** Sets of a few exercises, and the minutes of those that only have a duration. */
export function volumeOf(items: CountedItem[]): { sets: number; minutes: number } {
  return items.reduce(
    (sum, item) =>
      isOpenEnded(item)
        ? { ...sum, minutes: sum.minutes + Math.round((item.dosage.totalDurationS ?? 0) / 60) }
        : { ...sum, sets: sum.sets + setCount(item.dosage) },
    { sets: 0, minutes: 0 },
  );
}

/** "23 sets + 60 min". */
export function volumeLabel(items: CountedItem[]): string {
  const { sets, minutes } = volumeOf(items);
  return [sets > 0 ? `${sets} ${sets === 1 ? 'set' : 'sets'}` : null, minutes > 0 ? `${minutes} min` : null]
    .filter(Boolean)
    .join(' + ');
}

export type ItemGroup<T> = { category: Category; items: T[] };

/** Exercises by category: the first category met comes first, the order inside is kept. */
export function groupByCategory<T extends { category: Category }>(items: T[]): ItemGroup<T>[] {
  const groups = new Map<Category, T[]>();
  for (const item of items) groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  return [...groups.entries()].map(([category, own]) => ({ category, items: own }));
}

export type RingArc = { from: number; to: number; category: Category; done: boolean };

/** Degrees of an exercise without sets, as wide as a few sets. */
const OPEN_ENDED_DEGREES = 34;
const MAX_GAP = 2.6;

/** Arcs of the session ring, in degrees from the top: one per set, a wide one for a duration. */
export function ringArcs(items: Pick<SessionItem, 'dosage' | 'category' | 'state'>[]): RingArc[] {
  const { sets } = volumeOf(items);
  const open = items.filter(isOpenEnded).length;
  if (sets + open === 0) return [];
  const wide = sets === 0 ? 360 / open : Math.min(OPEN_ENDED_DEGREES, 180 / Math.max(1, open));
  const step = sets === 0 ? 0 : (360 - wide * open) / sets;
  const arcs: RingArc[] = [];
  let at = 0;
  for (const item of items) {
    const units = isOpenEnded(item) ? 1 : setCount(item.dosage);
    const size = isOpenEnded(item) ? wide : step;
    const gap = Math.min(MAX_GAP, size * 0.35);
    for (let unit = 0; unit < units; unit++) {
      arcs.push({ from: at + gap / 2, to: at + size - gap / 2, category: item.category, done: item.state !== 'todo' });
      at += size;
    }
  }
  return arcs;
}
