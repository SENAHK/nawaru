import { and, eq, isNull } from 'drizzle-orm';

import { scheduledDate } from '@/features/schedule/schedule';
import { DEFAULT_THEME, DEFAULT_THEME_NAME } from '@/theme/tokens';

import { db, schema } from '../client';

const { enrollment, plannedSession, scheduledSession, userProfile } = schema;

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type Athlete = typeof userProfile.$inferSelect;

/** The athlete using the app, or null before onboarding. */
export function getAthlete(): Athlete | null {
  return db.select().from(userProfile).where(eq(userProfile.isCoach, false)).limit(1).all()[0] ?? null;
}

export function requireAthlete(): Athlete {
  const athlete = getAthlete();
  if (!athlete) throw new Error('No athlete profile: onboarding has not run');
  return athlete;
}

/** Rest between the two sides of a unilateral set, for a new profile. */
export const DEFAULT_SIDE_SWITCH_REST_S = 8;

export type OnboardingValues = Pick<
  typeof userProfile.$inferInsert,
  'displayName' | 'weightUnit' | 'boulderGradeSystem' | 'routeGradeSystem' | 'bodyweightKg'
>;

/** Enrolls an athlete in a program and materialises its sessions on the calendar. */
export function enroll(tx: Transaction, athleteId: string, programId: string, startDate: string, color: string) {
  const [created] = tx
    .insert(enrollment)
    .values({ athleteId, programId, startDate, color })
    .returning({ id: enrollment.id })
    .all();
  const sessions = tx
    .select()
    .from(plannedSession)
    .where(and(eq(plannedSession.programId, programId), isNull(plannedSession.deletedAt)))
    .all();
  if (sessions.length > 0) {
    tx.insert(scheduledSession)
      .values(
        sessions.map((session) => ({
          enrollmentId: created.id,
          plannedSessionId: session.id,
          scheduledDate: scheduledDate(startDate, session.weekIndex, session.dayOfWeek),
        })),
      )
      .run();
  }
  return created.id;
}

/** Creates the athlete profile. Programs come later: from a coach, or the athlete's own. */
export function completeOnboarding(values: OnboardingValues): void {
  db.insert(userProfile)
    // The look of the screens before the profile, so nothing changes on the way in.
    .values({ ...values, sideSwitchRestS: DEFAULT_SIDE_SWITCH_REST_S, theme: DEFAULT_THEME, palette: DEFAULT_THEME_NAME })
    .run();
}

export type ProfileSettings = Pick<
  typeof userProfile.$inferInsert,
  | 'displayName'
  | 'bodyweightKg'
  | 'weightUnit'
  | 'boulderGradeSystem'
  | 'routeGradeSystem'
  | 'theme'
  | 'palette'
  | 'prepCountdownS'
  | 'sideSwitchRestS'
  | 'timerVolume'
  | 'timerSoundsEnabled'
  | 'hapticsEnabled'
>;

/** Saves settings of the athlete (docs/screens.md S13). */
export function updateProfile(values: Partial<ProfileSettings>): void {
  const athlete = requireAthlete();
  db.update(userProfile).set(values).where(eq(userProfile.id, athlete.id)).run();
}
