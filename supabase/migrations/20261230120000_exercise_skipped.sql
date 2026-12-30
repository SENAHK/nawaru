-- An exercise the athlete skipped is no longer to do in its session.
alter table "exercise_log" add column "skipped_at" bigint;
