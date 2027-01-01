// Coach Simone's second 6-week block, from Monday 2026-11-30 to Sunday
// 2027-01-10. Built from the first block (./program.ts) with these changes:
//   Day 1: static front lunge 3 × 4 RIR 1 instead of deep side lunges
//   Day 2 and Day 4: finger lifts in half crimp instead of pinch, on a 20 mm
//   edge like the 3-finger drag (edge set on 2026-12-14)
//   Day 3: incline dumbbell curl 3 × 8 instead of kettlebell hammer curl;
//          barbell overhead press 3 × 6 RIR 1, 3 min rest, after the Copenhagen adduction
//   Day 4: dumbbell lateral raise 3 × 12 after the wrist extensions
//   Day 1 and Day 3: no finger transfer
//   Day 4: finger transfer in 4 rounds instead of boulder skill practice: a
//   round is one boulder climbed 3 times, with 3 min rest after every climb
//   Every day: wrist curls and wrist extensions in 2 sets; wrist supination
//   2 × 12 after each wrist curl, wrist pronation 2 × 12 after each wrist extension
//   Day 1 and Day 3: no max hangs on slopers (removed from 2026-12-08)
//   Week 6 is a deload (set on 2027-01-01, competition on 2027-01-09): see
//   `deloadSessions`. Flagged on the server by a `program_phase` (is_deload).
//   Weeks 1 to 5 are the same.
//   No load anywhere: the loads of the first block were the athlete's own, not
//   the coach's. Without one, the app proposes the athlete's last load.

import { coach as firstCoach, sessions as firstSessions, type CoachPrescription, type CoachSession } from './program';

export const coach = firstCoach;

export const program = {
  name: 'Finger rehab + S & C Block 2',
  description:
    'Second block: antagonist and prehab strength, light finger work (half crimp finger lifts) and finger transfer on the board on Day 4. Same sessions every week.',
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

const overheadPress: CoachPrescription = {
  exercise: 'barbell-overhead-press',
  sets: 3,
  reps: 6,
  restBetweenSetsS: 3 * MIN,
  targetEffort: 1,
};

const lateralRaise: CoachPrescription = {
  exercise: 'lateral-raise',
  sets: 3,
  reps: 12,
  restBetweenSetsS: MIN,
};

const wristSupination: CoachPrescription = {
  exercise: 'wrist-supination',
  sets: 2,
  reps: 12,
  side: 'alternate',
  restBetweenSetsS: MIN,
};

const wristPronation: CoachPrescription = { ...wristSupination, exercise: 'wrist-pronation' };

/** 4 boulders, each one climbed 3 times, 3 min rest after every climb. */
const fingerTransfer4Rounds = (rx: CoachPrescription): CoachPrescription => ({
  exercise: 'finger-transfer',
  rounds: 4,
  itemsPerRound: 3,
  offS: 3 * MIN,
  restBetweenSetsS: 3 * MIN,
  notes: (rx.notes ?? '')
    .replace('Pick 3 different', 'Pick 4 different')
    .replace('Climb each one 3 times with 3 min rest in between.', 'Climb each one 3 times, with 3 min rest after every climb.'),
});

const firstTransfer = firstSessions[0].prescriptions.find((rx) => rx.exercise === 'finger-transfer')!;

/** Same lift, half crimp instead of pinch. */
const halfCrimp = (rx: CoachPrescription): CoachPrescription => ({
  ...rx,
  gripType: 'half_crimp',
  edgeMm: 20,
  notes: (rx.notes ?? '').replace(/^Pinch grip\./, 'Half crimp.'),
});

/** What replaces one prescription of the first block: one or several prescriptions. */
export function edit(day: string, rx: CoachPrescription): CoachPrescription[] {
  switch (rx.exercise) {
    case 'deep-side-lunges':
      return [staticFrontLunge];
    case 'finger-lifts':
      return [rx.gripType === 'pinch' ? halfCrimp(rx) : rx];
    case 'hammer-curl':
      // Same dosage as the hammer curl it replaces, but 8 reps.
      return [{ ...rx, exercise: 'incline-dumbbell-curl', reps: 8 }];
    case 'copenhagen-adduction':
      return day === 'Day 3' ? [rx, overheadPress] : [rx];
    case 'max-hang':
      return [];
    case 'finger-transfer':
      return day === 'Day 1' || day === 'Day 3' ? [] : [rx];
    case 'boulder-skill-practice':
      return day === 'Day 4' ? [fingerTransfer4Rounds(firstTransfer)] : [rx];
    case 'wrist-curls':
      return [{ ...rx, sets: 2 }, wristSupination];
    case 'wrist-extensions':
      return day === 'Day 4'
        ? [{ ...rx, sets: 2 }, wristPronation, lateralRaise]
        : [{ ...rx, sets: 2 }, wristPronation];
    default:
      return [rx];
  }
}

/** The athlete picks the load: the app then proposes the last one logged. */
const withoutLoad = ({ loadMode: _mode, loadValue: _value, ...rx }: CoachPrescription): CoachPrescription => rx;

export const sessions: CoachSession[] = firstSessions.map((session) => ({
  ...session,
  prescriptions: session.prescriptions.flatMap((rx) => edit(session.name, rx)).map(withoutLoad),
}));

export const deloadWeek = 6;

/** One set (or round) less, 3 reps in reserve, 40 min of boulder skills. */
const deload = (rx: CoachPrescription): CoachPrescription => ({
  ...rx,
  ...(rx.sets != null && { sets: Math.max(1, rx.sets - 1) }),
  ...(rx.rounds != null && { rounds: rx.rounds - 1 }),
  ...(rx.totalDurationS != null && { totalDurationS: 40 * MIN }),
  ...(rx.targetEffort != null && { targetEffort: Math.max(3, rx.targetEffort) }),
  ...(rx.notes != null && { notes: rx.notes.replace('Pick 4 different', 'Pick 3 different') }),
});

/**
 * The sessions of the deload week, a record of what is on the server:
 * `assign-program.ts` does not read them.
 */
export const deloadSessions: CoachSession[] = sessions.map((session) => ({
  ...session,
  prescriptions: session.prescriptions.map(deload),
}));
