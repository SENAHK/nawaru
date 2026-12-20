// Dosage form fields per scheme: S6 quick add and the coach's program editor.

import type { DosageScheme } from '@/db/enums';
import type { DosageValues } from '@/features/coaching/program-draft';

export type DosageField = {
  key: keyof DosageValues;
  label: string;
  min: number;
  max: number;
  step?: number;
  duration?: boolean;
};

const sets: DosageField = { key: 'sets', label: 'Sets', min: 1, max: 30 };
const rest: DosageField = { key: 'restBetweenSetsS', label: 'Rest', min: 0, max: 1800, step: 15, duration: true };

/** Quick dosage form per scheme (S10 without test and progression options). */
export const dosageFields: Record<DosageScheme, DosageField[]> = {
  reps: [sets, { key: 'reps', label: 'Reps', min: 1, max: 100 }, rest],
  isometric: [sets, { key: 'durationS', label: 'Hold', min: 1, max: 3600, duration: true }, rest],
  intervals: [
    sets,
    { key: 'reps', label: 'Reps', min: 1, max: 100 },
    { key: 'onS', label: 'On', min: 1, max: 600, duration: true },
    { key: 'offS', label: 'Off', min: 1, max: 600, duration: true },
    rest,
  ],
  circuit: [
    { key: 'rounds', label: 'Rounds', min: 1, max: 20 },
    { key: 'itemsPerRound', label: 'Climbs', min: 1, max: 10 },
    rest,
  ],
  slots: [
    { key: 'sets', label: 'Slots', min: 1, max: 60 },
    { key: 'slotDurationS', label: 'Slot', min: 15, max: 1800, step: 15, duration: true },
  ],
  free_duration: [{ key: 'totalDurationS', label: 'Duration', min: 300, max: 6 * 3600, step: 300, duration: true }],
};

export const LOAD_SCHEMES = new Set<DosageScheme>(['reps', 'isometric', 'intervals']);
