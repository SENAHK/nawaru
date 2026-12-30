// What a session shows on the calendar: its categories as pieces of a bar.
// Pure (tests/calendar/strips.test.ts).

import type { Category } from '@/db/enums';
import type { SessionItem, SessionSummary } from '@/db/queries/schedule';
import { groupByCategory, volumeOf } from '@/features/film/figures';
import { categoryLabels } from '@/lib/labels';

type Item = Pick<SessionItem, 'category' | 'dosage' | 'state'>;
type Session = Pick<SessionSummary, 'status'> & { items: Item[] };

export type SessionPiece = { category: Category; amount: number; look: 'done' | 'todo' | 'missed' };

/** Length of an exercise without sets (an hour of climbing), in sets. */
const OPEN_ENDED_SETS = 4;

const amountOf = (item: Item) =>
  item.dosage.scheme === 'free_duration' ? OPEN_ENDED_SETS : Math.max(1, volumeOf([item]).sets);

/** One piece per category, as long as its sets; two when it is only partly done. */
export function sessionPieces({ status, items }: Session): SessionPiece[] {
  // Nothing is left to do in a session that is over.
  const left = status === 'done' || status === 'missed' ? 'missed' : 'todo';
  return groupByCategory(items).flatMap(({ category, items: own }) =>
    (['done', left] as const).flatMap((look) => {
      const part = own.filter((item) => (item.state !== 'todo') === (look === 'done'));
      return part.length > 0 ? [{ category, look, amount: part.reduce((sum, item) => sum + amountOf(item), 0) }] : [];
    }),
  );
}

/** "Warm-up, conditioning, fingers". */
export function categoryNames(items: Item[]): string {
  const names = [...new Set(groupByCategory(items).map(({ category }) => categoryLabels[category]))];
  return names.map((name, index) => (index === 0 ? name : name.toLowerCase())).join(', ');
}

/** The volume of each category: "17", "60 min", "4 + 60 min". */
export function categoryVolumes(items: Item[]): { category: Category; volume: string }[] {
  return groupByCategory(items).map(({ category, items: own }) => {
    const { sets, minutes } = volumeOf(own);
    return { category, volume: [sets > 0 ? String(sets) : null, minutes > 0 ? `${minutes} min` : null].filter(Boolean).join(' + ') };
  });
}
