// A coach and a four-week program for the tests. The app itself ships none.

import { eq } from 'drizzle-orm';

import type { PrescriptionSeed, SessionSeed } from '../../scripts/program-seed';
import { db, schema } from '../../src/db/client';
import { assertValidDosage } from '../../src/db/dosage';
import { enroll, requireAthlete } from '../../src/db/queries/profile';
import { programColors } from '../../src/theme/tokens';

export const demoCoach = { displayName: 'Coach Alex' };

const HALF_CRIMP_20 = { gripType: 'half_crimp', fingerCount: 'four', side: 'both', edgeMm: 20 } as const;

const warmUp: PrescriptionSeed = {
  exercise: 'finger-warm-up',
  sets: 5,
  durationS: 10,
  restBetweenSetsS: 60,
  ...HALF_CRIMP_20,
  notes: 'Add a little load on each hang.',
};

const maxHangs = (sets: number, percent: number): PrescriptionSeed => ({
  exercise: 'max-hang',
  sets,
  durationS: 10,
  restBetweenSetsS: 180,
  loadMode: 'percent_reference',
  loadValue: percent,
  ...HALF_CRIMP_20,
});

const pullUps: PrescriptionSeed = {
  exercise: 'weighted-pull-ups',
  sets: 4,
  reps: 5,
  restBetweenSetsS: 180,
  targetEffort: 2,
};

const repeaters: PrescriptionSeed = {
  exercise: 'repeaters',
  sets: 4,
  reps: 6,
  onS: 7,
  offS: 3,
  restBetweenSetsS: 180,
  ...HALF_CRIMP_20,
  notes: 'Bodyweight. If the last set feels easy, add 2 kg next week.',
};

const plank: PrescriptionSeed = { exercise: 'plank', sets: 3, durationS: 45, restBetweenSetsS: 60 };

const fourByFour: PrescriptionSeed = {
  exercise: 'four-by-four',
  rounds: 4,
  itemsPerRound: 4,
  restBetweenSetsS: 240,
};

const baseWeek = (week: number, percent: number): SessionSeed[] => [
  {
    week,
    day: 1,
    name: 'Finger strength',
    prescriptions: [warmUp, maxHangs(5, percent), pullUps],
  },
  { week, day: 3, name: 'Strength endurance', prescriptions: [warmUp, repeaters, plank] },
  { week, day: 6, name: 'Power endurance', prescriptions: [fourByFour] },
];

export const demoProgram = {
  name: 'Finger strength block',
  description:
    'Four weeks to build finger strength: one test week, two loading weeks based on your max hang, then a lighter week.',
  weeks: 4,
  phases: [
    { name: 'Test', startWeek: 1, endWeek: 1, isTest: true },
    { name: 'Base', startWeek: 2, endWeek: 3, isTest: false },
    { name: 'Deload', startWeek: 4, endWeek: 4, isTest: false, isDeload: true },
  ],
  sessions: [
    {
      week: 1,
      day: 1,
      name: 'Max hang test',
      isTest: true,
      prescriptions: [
        warmUp,
        {
          exercise: 'max-hang-test',
          sets: 3,
          durationS: 10,
          restBetweenSetsS: 180,
          ...HALF_CRIMP_20,
          isTest: true,
          notes: 'Build up over three attempts. Your best successful hang becomes your reference.',
        },
      ],
    },
    {
      week: 1,
      day: 4,
      name: 'Volume',
      prescriptions: [{ exercise: 'boulder-volume', sets: 10, slotDurationS: 180 }, pullUps],
    },
    ...baseWeek(2, 85),
    ...baseWeek(3, 90),
    { week: 4, day: 1, name: 'Finger strength', prescriptions: [warmUp, maxHangs(3, 75)] },
    {
      week: 4,
      day: 4,
      name: 'Volume',
      prescriptions: [{ exercise: 'boulder-volume', sets: 8, slotDurationS: 180 }],
    },
  ] satisfies SessionSeed[],
};

/** Writes the program for the athlete of the app's database and enrolls them from `startDate`. */
export function enrollInDemoProgram(startDate: string): void {
  const athlete = requireAthlete();
  db.transaction((tx) => {
    const [coach] = tx.insert(schema.userProfile).values({ ...demoCoach, isCoach: true }).returning().all();
    tx.insert(schema.coachAthlete).values({ coachId: coach.id, athleteId: athlete.id }).run();
    const { name, description, weeks, phases, sessions } = demoProgram;
    const [program] = tx
      .insert(schema.program)
      .values({ ownerId: coach.id, athleteId: athlete.id, name, description, durationDays: weeks * 7 })
      .returning()
      .all();
    phases.forEach((phase, sort) => tx.insert(schema.programPhase).values({ programId: program.id, ...phase, sort }).run());
    for (const session of sessions as SessionSeed[]) {
      const [planned] = tx
        .insert(schema.plannedSession)
        .values({
          programId: program.id,
          weekIndex: session.week,
          dayOfWeek: session.day,
          name: session.name,
          isTest: session.isTest ?? false,
        })
        .returning()
        .all();
      session.prescriptions.forEach(({ exercise: slug, ...values }, sort) => {
        const [exercise] = tx.select().from(schema.exercise).where(eq(schema.exercise.slug, slug)).all();
        assertValidDosage(exercise.dosageScheme, values);
        tx.insert(schema.prescription)
          .values({
            plannedSessionId: planned.id,
            exerciseId: exercise.id,
            sort,
            effortScale: exercise.defaultEffortScale,
            ...values,
          })
          .run();
      });
    }
    enroll(tx, athlete.id, program.id, startDate, programColors[0]);
  });
}
