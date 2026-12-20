import { and, asc, eq, isNull } from 'drizzle-orm';

import { db, schema } from '../client';

const { coachAthlete, userProfile } = schema;

export type MyCoach = { coachProfileId: string; name: string };

/** The coaches of the athlete using the app, from the synced coach_athlete rows. */
export function getMyCoaches(): MyCoach[] {
  return db
    .select({ coachProfileId: userProfile.id, name: userProfile.displayName })
    .from(coachAthlete)
    .innerJoin(userProfile, eq(userProfile.id, coachAthlete.coachId))
    .where(and(eq(coachAthlete.status, 'active'), isNull(coachAthlete.deletedAt), isNull(userProfile.deletedAt)))
    .orderBy(asc(userProfile.displayName))
    .all();
}
