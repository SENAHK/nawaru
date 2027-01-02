import type { Category, DosageScheme } from '@/db/enums';

/**
 * Whether a set can be failed: a climb not sent, a hang let go too early.
 * Anything else was done, with the reps or the time it got, or was not done.
 */
export function canFail(scheme: DosageScheme, category: Category): boolean {
  if (scheme === 'circuit' || scheme === 'slots' || scheme === 'free_duration') return true;
  return scheme !== 'reps' && (category === 'fingers' || category === 'climbing');
}
