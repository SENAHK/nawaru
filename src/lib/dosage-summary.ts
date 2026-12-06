import type { FingerCount, GripType, Side } from '@/db/enums';
import type { TimerDosage } from '@/features/timer/types';

import { formatDuration, formatGrip } from './format';

const count = (value: number | null | undefined, unit: string) =>
  `${value ?? 0} ${unit}${value === 1 ? '' : 's'}`;
const sets = (value: number | null | undefined) => count(value, 'set');
const reps = (value: number | null | undefined) => count(value, 'rep');

/**
 * Dosage, sets first: "3 sets × 15 reps", "6 sets × 5 reps × 7s:3s"
 * (docs/design-system.md §10).
 */
export function dosageSummary(dosage: TimerDosage): string {
  switch (dosage.scheme) {
    case 'reps':
      return `${sets(dosage.sets)} × ${reps(dosage.reps)}`;
    case 'isometric':
      return `${sets(dosage.sets)} × ${formatDuration(dosage.durationS ?? 0)}`;
    case 'intervals':
      return `${sets(dosage.sets)} × ${reps(dosage.reps)} × ${dosage.onS}s:${dosage.offS}s`;
    case 'circuit':
      // A rest between climbs: each round is one boulder climbed several times.
      return dosage.offS
        ? `${count(dosage.rounds, 'boulder')} × ${count(dosage.itemsPerRound, 'climb')}`
        : `${count(dosage.rounds, 'round')} × ${dosage.itemsPerRound}`;
    case 'slots':
      return `${sets(dosage.sets)} × ${formatDuration(dosage.slotDurationS ?? 0)}`;
    case 'free_duration':
      return formatDuration(dosage.totalDurationS ?? 0);
  }
}

/** Dosage with edge and grip: "5 sets × 10s · 20 mm · 4F HC". */
export function fullDosageSummary(
  dosage: TimerDosage,
  details: { edgeMm: number | null; gripType: GripType | null; fingerCount: FingerCount | null; side: Side | null },
): string {
  return [
    dosageSummary(dosage),
    details.edgeMm != null ? `${details.edgeMm} mm` : null,
    formatGrip(details) || null,
    details.side === 'alternate' ? 'each side' : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
