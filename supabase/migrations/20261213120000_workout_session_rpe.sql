-- Effort of the whole session (RPE 1 to 10), asked when a session is finished.
-- Nullable: older apps push workouts without it.
alter table "workout" add column "session_rpe" double precision;
