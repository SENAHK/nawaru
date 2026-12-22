// How a program is described in code (scripts/simone, test fixtures).

import type { FingerCount, GripType, LoadMode, Side } from '../src/db/enums';

export type PrescriptionSeed = {
  exercise: string; // exercise slug
  sets?: number;
  reps?: number;
  durationS?: number;
  onS?: number;
  offS?: number;
  restBetweenSetsS?: number;
  rounds?: number;
  itemsPerRound?: number;
  slotDurationS?: number;
  totalDurationS?: number;
  loadMode?: LoadMode;
  loadValue?: number;
  gripType?: GripType;
  fingerCount?: FingerCount;
  side?: Side;
  edgeMm?: number;
  targetEffort?: number;
  isTest?: boolean;
  notes?: string;
};

export type SessionSeed = {
  week: number;
  day: number; // 1 = Monday
  name: string;
  isTest?: boolean;
  prescriptions: PrescriptionSeed[];
};
