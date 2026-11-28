import type { FingerCount, GripType, Side } from '@/db/enums';
import type { TimerDosage } from '@/features/timer/types';

import { formatDuration, formatGrip } from './format';

/** Compact dosage, sets first: "3 × 15", "6 × 5 × 7s:3s" (docs/design-system.md §10). */
export function dosageSummary(dosage: TimerDosage): string {
  switch (dosage.scheme) {
    case 'reps':
      return `${dosage.sets} × ${dosage.reps}`;
    case 'isometric':
      return `${dosage.sets} × ${formatDuration(dosage.durationS ?? 0)}`;
    case 'intervals':
      return `${dosage.sets} × ${dosage.reps} × ${dosage.onS}s:${dosage.offS}s`;
    case 'circuit':
      return `${dosage.rounds} rounds × ${dosage.itemsPerRound}`;
    case 'slots':
      return `${dosage.sets} × ${formatDuration(dosage.slotDurationS ?? 0)}`;
    case 'free_duration':
      return formatDuration(dosage.totalDurationS ?? 0);
  }
}

/** Dosage with edge and grip: "5 × 10s · 20 mm · 4F HC". */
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
