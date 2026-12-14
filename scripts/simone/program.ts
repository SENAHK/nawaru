// Coach Simone's 6-week program, followed from Monday 2026-10-19 to Sunday
// 2026-11-29. The same four sessions every week, with the same loads.
// Loads in kg: `absolute` for dumbbells/barbell, `added` on top of bodyweight,
// `none` for bodyweight. Effort is RIR unless stated otherwise.
// Finger lifts in 3-finger drag on a 20 mm edge (set on 2026-12-14; pinch has no edge).

import type { PrescriptionSeed } from '../../src/db/seed/demo-program';

export type CoachPrescription = PrescriptionSeed & { tempo?: string };
export type CoachSession = { day: number; name: string; prescriptions: CoachPrescription[] };

export const coach = { displayName: 'Simone' };

export const program = {
  name: 'Finger rehab + S & C Block 1',
  description:
    'Antagonist and prehab strength, light finger work (slopers, finger lifts) and finger transfer on the board. Same sessions and loads every week.',
  weeks: 6,
  startDate: '2026-10-19',
  /** Weeks logged as done by the import; later weeks are logged in the app. */
  loggedWeeks: 5,
};

const MIN = 60;
const perSide = { side: 'alternate' } as const;

const hold4 = 'At each rep, hold the position of max tension for 4 s.';
const straightArmRow =
  'From a completely straight arm, row slowly and control the movement starting from the shoulder blade.';

const suspensionRow: CoachPrescription = {
  exercise: 'one-arm-suspension-row',
  sets: 4,
  reps: 6,
  ...perSide,
  restBetweenSetsS: 2 * MIN,
  targetEffort: 1,
  notes: straightArmRow,
};

const wristCurls: CoachPrescription = {
  exercise: 'wrist-curls',
  sets: 4,
  reps: 15,
  ...perSide,
  restBetweenSetsS: MIN,
  loadMode: 'absolute',
  loadValue: 10,
  targetEffort: 1,
};

const fingerCurls: CoachPrescription = {
  exercise: 'band-finger-curls',
  sets: 4,
  reps: 10,
  ...perSide,
  restBetweenSetsS: MIN,
  targetEffort: 5,
  notes: 'With rubber bands, very gentle resistance to actively explore the range of motion.',
};

const maxHangs: CoachPrescription = {
  exercise: 'max-hang',
  sets: 4,
  durationS: 10,
  restBetweenSetsS: 2 * MIN,
  loadMode: 'added',
  loadValue: 0,
  gripType: 'sloper',
  fingerCount: 'four',
  side: 'both',
  targetEffort: 3,
  notes: 'Two hands on slopers, bodyweight.',
};

const fingerTransfer: CoachPrescription = {
  exercise: 'finger-transfer',
  rounds: 3,
  itemsPerRound: 3,
  restBetweenSetsS: 3 * MIN,
  notes:
    'Pick 3 different 6B problems on the Kilter Board, 6-8 moves each, with consistent intensity (no big jumps or awkward moves). Climb each one 3 times with 3 min rest in between. Focus on footwork, body tension, flow and efficiency. Avoid full and half crimps, dynamic moves and any foot cut.',
};

const wristExtensions: CoachPrescription = {
  exercise: 'wrist-extensions',
  sets: 4,
  reps: 15,
  ...perSide,
  restBetweenSetsS: MIN,
  loadMode: 'absolute',
  loadValue: 8,
  targetEffort: 1,
};

const fingerLiftNote = 'Lift the weight off the floor with one hand and hold: no hanging.';

const fingerLiftPinch: CoachPrescription = {
  exercise: 'finger-lifts',
  sets: 3,
  durationS: 10,
  ...perSide,
  restBetweenSetsS: 2 * MIN,
  loadMode: 'absolute',
  loadValue: 12,
  gripType: 'pinch',
  targetEffort: 2,
  notes: `Pinch grip. ${fingerLiftNote}`,
};

const fingerLift3FD: CoachPrescription = {
  exercise: 'finger-lifts',
  sets: 3,
  durationS: 10,
  ...perSide,
  restBetweenSetsS: 2 * MIN,
  loadMode: 'absolute',
  loadValue: 20,
  gripType: 'open_drag',
  fingerCount: 'three_front',
  edgeMm: 20,
  targetEffort: 2,
  notes: `3-finger drag. ${fingerLiftNote}`,
};

const boulderSkills: CoachPrescription = {
  exercise: 'boulder-skill-practice',
  totalDurationS: 60 * MIN,
  notes: 'Set boulders prioritising slopers, coordination and slabs. Avoid crimps or any move that stresses the fingers.',
};

export const sessions: CoachSession[] = [
  {
    day: 2, // Tuesday
    name: 'Day 1',
    prescriptions: [
      {
        exercise: 'one-arm-scapular-shrugs',
        sets: 3,
        reps: 4,
        ...perSide,
        restBetweenSetsS: MIN,
        targetEffort: 1,
        notes: hold4,
      },
      {
        exercise: 'deep-side-lunges',
        sets: 3,
        reps: 4,
        ...perSide,
        restBetweenSetsS: MIN,
        loadMode: 'absolute',
        loadValue: 5,
        targetEffort: 1,
        notes: 'Aim to increase your range of motion.',
      },
      suspensionRow,
      {
        exercise: 'bench-press',
        sets: 3,
        reps: 3,
        restBetweenSetsS: 2.5 * MIN,
        loadMode: 'absolute',
        loadValue: 70,
        targetEffort: 1,
      },
      wristCurls,
      fingerCurls,
      maxHangs,
      fingerTransfer,
    ],
  },
  {
    day: 3, // Wednesday
    name: 'Day 2',
    prescriptions: [
      { exercise: 'hyperextensions', sets: 3, reps: 8, restBetweenSetsS: 2 * MIN, targetEffort: 1 },
      {
        exercise: 'single-leg-hamstring-bridge',
        sets: 3,
        reps: 4,
        ...perSide,
        restBetweenSetsS: MIN,
        targetEffort: 1,
        notes: 'At each rep, hold the position of max height and tension for 4 s.',
      },
      {
        exercise: 'weighted-pull-ups',
        sets: 4,
        reps: 4,
        restBetweenSetsS: 2.5 * MIN,
        loadMode: 'added',
        loadValue: 35,
        targetEffort: 1,
        tempo: '3-0-3',
        notes: 'Reverse grip (palms facing you). 3 s up, 3 s down.',
      },
      {
        exercise: 'rear-lateral-raise',
        sets: 3,
        reps: 6,
        restBetweenSetsS: 2 * MIN,
        loadMode: 'absolute',
        loadValue: 8,
        targetEffort: 1,
      },
      wristExtensions,
      fingerLiftPinch,
      fingerLift3FD,
      boulderSkills,
    ],
  },
  {
    day: 5, // Friday
    name: 'Day 3',
    prescriptions: [
      {
        exercise: 'external-rotation',
        sets: 3,
        reps: 6,
        ...perSide,
        restBetweenSetsS: MIN,
        loadMode: 'absolute',
        loadValue: 6,
        targetEffort: 1,
      },
      { exercise: 'copenhagen-adduction', sets: 3, reps: 8, ...perSide, restBetweenSetsS: MIN, targetEffort: 1 },
      suspensionRow,
      {
        exercise: 'hammer-curl',
        sets: 3,
        reps: 6,
        side: 'both',
        restBetweenSetsS: 2 * MIN,
        loadMode: 'absolute',
        loadValue: 6,
        targetEffort: 1,
      },
      wristCurls,
      fingerCurls,
      maxHangs,
      fingerTransfer,
    ],
  },
  {
    day: 7, // Sunday
    name: 'Day 4',
    prescriptions: [wristExtensions, fingerLiftPinch, fingerLift3FD, boulderSkills],
  },
];
