// Coach Simone's second 6-week block, from Monday 2026-11-30 to Sunday
// 2027-01-10. Same four sessions as the first block (./program.ts), except:
//   Day 1: static front lunge 3 × 4 RIR 1 instead of deep side lunges
//   Day 2 and Day 4: finger lifts in half crimp instead of pinch
//   Day 3: incline dumbbell curl instead of kettlebell hammer curl

import { coach as firstCoach, sessions as firstSessions, type CoachPrescription, type CoachSession } from './program';

export const coach = firstCoach;

export const program = {
  name: '6-week strength & finger transfer · block 2',
  description:
    'Second block: antagonist and prehab strength, light finger work (slopers, half crimp finger lifts) and finger transfer on the board. Same sessions and loads every week.',
  weeks: 6,
  startDate: '2026-11-30',
};

const MIN = 60;

const staticFrontLunge: CoachPrescription = {
  exercise: 'static-front-lunge',
  sets: 3,
  reps: 4,
  side: 'alternate',
  restBetweenSetsS: MIN,
  targetEffort: 1,
};

/** Same lift, half crimp instead of pinch. */
function halfCrimp(prescription: CoachPrescription): CoachPrescription {
  return {
    ...prescription,
    gripType: 'half_crimp',
    notes: (prescription.notes ?? '').replace(/^Pinch grip\./, 'Half crimp.'),
  };
}

/** Same dosage and load as the hammer curl it replaces. */
function inclineCurl(prescription: CoachPrescription): CoachPrescription {
  return { ...prescription, exercise: 'incline-dumbbell-curl' };
}

const replacements: Record<string, Partial<Record<string, (rx: CoachPrescription) => CoachPrescription>>> = {
  'Day 1': { 'deep-side-lunges': () => staticFrontLunge },
  'Day 2': { 'finger-lifts:pinch': halfCrimp },
  'Day 3': { 'hammer-curl': inclineCurl },
  'Day 4': { 'finger-lifts:pinch': halfCrimp },
};

const keyOf = (rx: CoachPrescription) => (rx.gripType === 'pinch' ? `${rx.exercise}:pinch` : rx.exercise);

export const sessions: CoachSession[] = firstSessions.map((session) => ({
  ...session,
  prescriptions: session.prescriptions.map((rx) => replacements[session.name]?.[keyOf(rx)]?.(rx) ?? rx),
}));
