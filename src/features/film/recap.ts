import { getProgramsProgress, type ProgramProgressRow } from '@/db/queries/enrollment';
import { getExerciseHistory } from '@/db/queries/progress';
import { getSessionOfWorkout, nextSessionDate, type SessionSummary } from '@/db/queries/schedule';
import { getStatWorkout } from '@/db/queries/stats';
import { isLogged } from '@/features/schedule/schedule';
import { effectiveSets, workoutLoad } from '@/features/stats/metrics';
import { formatLoad } from '@/lib/format';

export type SessionRecap = {
  session: SessionSummary;
  sets: number;
  /** Minutes on the wall, from the exercises that only have a duration. */
  climbingMinutes: number;
  /** Effort of the session as RPE, null when none was given. */
  rpe: number | null;
  records: { exerciseId: string; name: string; load: string }[];
  program: (ProgramProgressRow & { nextDate: string | null }) | null;
};

/** What the end of a session says: volume, effort, records, and where the program stands. */
export function getSessionRecap(workoutId: string, date: string): SessionRecap | null {
  const session = getSessionOfWorkout(workoutId);
  const workout = getStatWorkout(workoutId);
  if (!session || !workout) return null;

  const timed = workout.logs.filter((log) => log.scheme === 'free_duration');
  const records = session.items.flatMap((item) => {
    if (!isLogged(item)) return [];
    const history = getExerciseHistory(item.exerciseId);
    const own = history.find((entry) => entry.id === item.exerciseLogId);
    // A first time is not a record: there must be something to beat.
    const before = own && history.some((entry) => entry.id !== own.id && entry.gripKey === own.gripKey && entry.bestKg != null);
    if (!own?.pr || !before || own.bestKg == null) return [];
    return [{ exerciseId: item.exerciseId, name: item.name, load: formatLoad(own.bestKg, own.loadOnBodyweight) }];
  });
  const program = session.program && getProgramsProgress(date).find((row) => row.programId === session.program?.id);

  return {
    session,
    sets: Math.round(workout.logs.filter((log) => log.scheme !== 'free_duration').reduce((sum, log) => sum + effectiveSets(log), 0)),
    climbingMinutes: Math.round(
      timed.reduce((sum, log) => sum + log.sets.reduce((total, set) => total + (set.durationS ?? 0), 0), 0) / 60,
    ),
    rpe: workoutLoad(workout).rpe,
    records,
    program: program ? { ...program, nextDate: nextSessionDate(program.programId, date) } : null,
  };
}
