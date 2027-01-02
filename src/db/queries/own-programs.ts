// The athlete's programs as the program editor and its comparison read them:
// server-format rows, like coach_pull and coach_logs, but from this phone.

import { sql, type SQL } from 'drizzle-orm';

import type { CoachRow } from '@/features/coaching/api';
import type { ClientLogsPayload } from '@/features/coaching/history';
import { saveLocalRows } from '@/sync/engine';

import { db } from '../client';
import { requireAthlete } from './profile';

type Row = Record<string, unknown>;

/** SQLite keeps booleans as 0 or 1, the server sends true or false. */
const withBooleans = (row: Row): Row =>
  Object.fromEntries(Object.entries(row).map(([key, value]) => [key, key.startsWith('is_') ? value === 1 : value]));

const read = (query: SQL): Row[] => db.all<Row>(query).map(withBooleans);

export type OwnPrograms = {
  /** Programs followed, by a coach or not, each with its current or latest enrollment only. */
  rows: CoachRow[];
  /** Scheduled sessions already started or logged. */
  logged: Set<string>;
  loggedEnrollments: string[];
};

export function getOwnPrograms(): OwnPrograms {
  const athlete = requireAthlete();
  // A program can be followed again: the enrollment under way counts, or else the latest.
  const enrollments = new Map<string, Row>();
  for (const row of read(sql`
    select * from enrollment where athlete_id = ${athlete.id} and deleted_at is null
     order by status in ('active', 'paused') desc, start_date desc, created_at desc`)) {
    if (!enrollments.has(String(row.program_id))) enrollments.set(String(row.program_id), row);
  }
  const programs = read(sql`select * from program where deleted_at is null and is_template = 0`).filter((row) =>
    enrollments.has(String(row.id)),
  );
  const programIds = new Set(programs.map((row) => row.id));
  const followed = [...enrollments.values()].filter((row) => programIds.has(row.program_id));
  const enrollmentIds = new Set(followed.map((row) => row.id));
  const phases = read(sql`select * from program_phase where deleted_at is null`).filter((row) => programIds.has(row.program_id));
  const sessions = read(sql`select * from planned_session where deleted_at is null`).filter((row) => programIds.has(row.program_id));
  const sessionIds = new Set(sessions.map((row) => row.id));
  const prescriptions = read(sql`select * from prescription where deleted_at is null`).filter((row) =>
    sessionIds.has(row.planned_session_id),
  );
  const scheduled = read(sql`select * from scheduled_session where deleted_at is null`).filter((row) =>
    enrollmentIds.has(row.enrollment_id),
  );
  const logged = new Set(
    read(sql`
      select w.scheduled_session_id as id from workout w
       where w.scheduled_session_id is not null and w.deleted_at is null
         and (w.started_at is not null or w.ended_at is not null or exists (
           select 1 from exercise_log l join set_log s on s.exercise_log_id = l.id and s.deleted_at is null
            where l.workout_id = w.id and l.deleted_at is null))`).map((row) => String(row.id)),
  );
  const tagged = (t: string, rows: Row[]) => rows.map((r): CoachRow => ({ t, r }));
  return {
    rows: [
      ...tagged('program', programs),
      ...tagged('program_phase', phases),
      ...tagged('planned_session', sessions),
      ...tagged('prescription', prescriptions),
      ...tagged('enrollment', followed),
      ...tagged('scheduled_session', scheduled),
    ],
    logged,
    loggedEnrollments: [
      ...new Set(scheduled.filter((row) => logged.has(String(row.id))).map((row) => String(row.enrollment_id))),
    ],
  };
}

/** Everything logged since a date, and the sessions planned from then on, in the format of coach_logs. */
export function getOwnLogs(since: string): ClientLogsPayload {
  const athlete = requireAthlete();
  const ownWorkouts = sql`select id from workout where athlete_id = ${athlete.id} and deleted_at is null and performed_on >= ${since}`;
  const ownLogs = sql`select id from exercise_log where deleted_at is null and workout_id in (${ownWorkouts})`;
  return {
    athlete: { bodyweight_kg: athlete.bodyweightKg, boulder_grade_system: athlete.boulderGradeSystem },
    first_logged_on: null,
    sessions: read(sql`
      select s.id, s.scheduled_date, s.enrollment_id, s.planned_session_id,
             n.name as title, n.is_test, n.week_index, n.day_of_week,
             e.status as enrollment_status, e.paused_at, e.color,
             p.id as program_id, p.name as program_name, p.duration_days
        from scheduled_session s
        join enrollment e on e.id = s.enrollment_id
        join planned_session n on n.id = s.planned_session_id
        join program p on p.id = e.program_id
       where e.athlete_id = ${athlete.id}
         and (s.id in (select scheduled_session_id from workout where id in (${ownWorkouts}))
              or (s.scheduled_date >= ${since} and s.deleted_at is null and e.deleted_at is null))
       order by s.scheduled_date, s.id`).map((row) => ({ ...row, own: true })) as ClientLogsPayload['sessions'],
    workouts: read(sql`
      select id, scheduled_session_id, performed_on, started_at, ended_at, notes
        from workout where id in (${ownWorkouts}) order by performed_on, created_at`) as ClientLogsPayload['workouts'],
    logs: read(sql`select * from exercise_log where id in (${ownLogs}) order by sort, created_at`) as ClientLogsPayload['logs'],
    sets: read(sql`
      select * from set_log where deleted_at is null and exercise_log_id in (${ownLogs})
       order by set_index, round_index, item_index, created_at`) as ClientLogsPayload['sets'],
    exercises: read(sql`select id, name, category, dosage_scheme, load_on_bodyweight from exercise`).map((row) => ({
      ...row,
      load_on_bodyweight: row.load_on_bodyweight === 1,
      // Only the max hangs chart needs it, and it is not built from here.
      hangboard: false,
    })) as ClientLogsPayload['exercises'],
    // Tests are not compared.
    references: [],
  };
}

/** Saves a program the athlete writes for themselves: works offline, sent at the next sync. */
export function saveOwnProgram(rows: CoachRow[]): void {
  saveLocalRows(db, rows);
}

/** Removes a program of the athlete that is not followed any more. What was logged stays. */
export function deleteOwnProgram(programId: string): void {
  const athlete = requireAthlete();
  const now = Date.now();
  db.run(sql`
    update program set deleted_at = ${now}, updated_at = ${now}
     where id = ${programId} and owner_id = ${athlete.id}
       and not exists (select 1 from enrollment e where e.program_id = program.id and e.deleted_at is null and e.status in ('active', 'paused'))`);
}
