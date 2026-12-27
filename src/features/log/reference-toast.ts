import type { SavedReference } from '@/db/queries/log';
import { formatAddedLoad, formatGrip } from '@/lib/format';

export function referenceToast(reference: SavedReference): string {
  return [
    `New reference: ${formatAddedLoad(reference.valueKg)}`,
    reference.edgeMm != null ? `${reference.edgeMm} mm` : null,
    formatGrip(reference) || null,
  ]
    .filter(Boolean)
    .join(' · ');
}
