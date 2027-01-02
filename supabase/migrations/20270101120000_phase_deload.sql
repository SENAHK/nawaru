-- Deload flag of a program phase, set by the coach week by week. It changes
-- nothing in the plan: it tells the athlete that the lighter week is meant.
-- Nullable on purpose: an app older than this column pushes phases without it,
-- and null reads as false.
alter table "program_phase" add column "is_deload" boolean default false;
