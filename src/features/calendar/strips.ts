// What a session shows on the calendar: its categories as pieces of a bar.
// Pure (tests/calendar/strips.test.ts).

import type { Category } from '@/db/enums';
import type { SessionItem, SessionSummary } from '@/db/queries/schedule';
import { groupByCategory, volumeOf } from '@/features/film/figures';
import { isLogged } from '@/features/schedule/schedule';
import { categoryLabels } from '@/lib/labels';

type Item = Pick<SessionItem, 'category' | 'dosage' | 'state'>;
type Session = Pick<SessionSummary, 'status'> & { items: Item[] };

export type SessionPiece = { category: Category; amount: number; look: 'done' | 'todo' | 'missed' };

/** Length of an exercise without sets (an hour of climbing), in sets. */
const OPEN_ENDED_SETS = 4;

const amountOf = (item: Item) =>
  item.dosage.scheme === 'free_duration' ? OPEN_ENDED_SETS : Math.max(1, volumeOf([item]).sets);

/** One piece per category, as long as its sets; several when only part of it is done or skipped. */
export function sessionPieces({ status, items }: Session): SessionPiece[] {
  // Nothing is left to do in a session that is over, nor in a skipped exercise.
  const over = status === 'done' || status === 'missed';
  const lookOf = (item: Item) => (isLogged(item) ? 'done' : over || item.state === 'skipped' ? 'missed' : 'todo');
  return groupByCategory(items).flatMap(({ category, items: own }) =>
    (['done', 'todo', 'missed'] as const).flatMap((look) => {
      const part = own.filter((item) => lookOf(item) === look);
      return part.length > 0 ? [{ category, look, amount: part.reduce((sum, item) => sum + amountOf(item), 0) }] : [];
    }),
  );
}

/** "Warm-up, conditioning, fingers". */
export function categoryNames(items: Item[]): string {
  const names = [...new Set(groupByCategory(items).map(({ category }) => categoryLabels[category]))];
  return names.map((name, index) => (index === 0 ? name : name.toLowerCase())).join(', ');
}
