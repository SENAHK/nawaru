-- A coach reads the logs of their clients (docs/sync.md §6), online only and
-- read only: every workout since a date, free sessions and other programs
-- included, since the training load only makes sense on all of them.
-- Nothing is returned once the link ends, or when the athlete's coach_athlete
-- row says logs_visible = false.

create function public.coach_logs(athlete uuid, since text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  link public.coach_link := public.coach_active_link(athlete);
  result jsonb;
begin
  if exists (
    select 1 from public.coach_athlete c
     where c.account_id = athlete and c.coach_id = link.coach_profile_id
       and c.athlete_id = link.athlete_profile_id and c.deleted_at is null
       and not c.logs_visible
  ) then
    raise exception 'This client does not share their logs' using errcode = '42501';
  end if;

  with
    w as (
      select x.* from public.workout x
       where x.account_id = athlete and x.athlete_id = link.athlete_profile_id
         and x.deleted_at is null and x.performed_on >= since
    ),
    -- A session removed from the plan stays when it was done: its log has a name.
    s as (
      select s.id, s.scheduled_date, s.enrollment_id, s.planned_session_id,
             n.name title, n.is_test, n.week_index, n.day_of_week,
             e.status enrollment_status, e.paused_at, e.color,
             p.id program_id, p.name program_name, p.duration_days,
             p.owner_id = link.coach_profile_id own
        from public.scheduled_session s
        join public.enrollment e on e.id = s.enrollment_id and e.account_id = athlete
        join public.planned_session n on n.id = s.planned_session_id and n.account_id = athlete
        join public.program p on p.id = e.program_id and p.account_id = athlete
       where s.account_id = athlete and e.athlete_id = link.athlete_profile_id
         and (exists (select 1 from w where w.scheduled_session_id = s.id)
              or (s.scheduled_date >= since and s.deleted_at is null and e.deleted_at is null))
    ),
    l as (
      select x.* from public.exercise_log x join w on w.id = x.workout_id
       where x.account_id = athlete and x.deleted_at is null
    ),
    x as (
      select x.* from public.set_log x join l on l.id = x.exercise_log_id
       where x.account_id = athlete and x.deleted_at is null
    ),
    -- Exercises logged, or prescribed by this coach.
    ex as (
      select e.id, e.name, e.category, e.dosage_scheme, e.load_on_bodyweight,
             exists (
               select 1 from public.exercise_equipment ee join public.equipment q on q.id = ee.equipment_id
                where ee.exercise_id = e.id and ee.deleted_at is null and q.slug = 'hangboard'
             ) hangboard
        from public.exercise e
       where e.id in (select l.exercise_id from l)
          or e.id in (
            select r.exercise_id from public.prescription r
              join public.planned_session n on n.id = r.planned_session_id and n.account_id = athlete
              join public.program p on p.id = n.program_id and p.account_id = athlete
             where r.account_id = athlete and p.owner_id = link.coach_profile_id
          )
    )
  select jsonb_build_object(
    'athlete', (
      select jsonb_build_object('bodyweight_kg', u.bodyweight_kg, 'boulder_grade_system', u.boulder_grade_system)
        from public.user_profile u where u.id = link.athlete_profile_id and u.account_id = athlete
    ),
    -- Over the whole history: the load ratio needs three weeks behind it.
    'first_logged_on', (
      select min(y.performed_on) from public.workout y
        join public.exercise_log a on a.workout_id = y.id and a.deleted_at is null
        join public.set_log b on b.exercise_log_id = a.id and b.deleted_at is null
       where y.account_id = athlete and y.athlete_id = link.athlete_profile_id and y.deleted_at is null
    ),
    'sessions', coalesce((select jsonb_agg(to_jsonb(s) order by s.scheduled_date, s.id) from s), '[]'::jsonb),
    'workouts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w.id, 'scheduled_session_id', w.scheduled_session_id, 'performed_on', w.performed_on,
        'started_at', w.started_at, 'ended_at', w.ended_at, 'notes', w.notes
      ) order by w.performed_on, w.created_at) from w), '[]'::jsonb),
    'logs', coalesce((
      select jsonb_agg(jsonb_strip_nulls(
        to_jsonb(l) - 'account_id' - 'server_xid' - 'created_at' - 'updated_at' - 'deleted_at'
      ) order by l.sort, l.created_at) from l), '[]'::jsonb),
    'sets', coalesce((
      select jsonb_agg(jsonb_strip_nulls(
        to_jsonb(x) - 'id' - 'account_id' - 'server_xid' - 'created_at' - 'updated_at' - 'deleted_at'
      ) order by x.set_index, x.round_index, x.item_index, x.created_at) from x), '[]'::jsonb),
    'exercises', coalesce((select jsonb_agg(to_jsonb(ex)) from ex), '[]'::jsonb),
    'references', coalesce((
      select jsonb_agg(jsonb_build_object(
        'grip_type', r.grip_type, 'finger_count', r.finger_count, 'edge_mm', r.edge_mm,
        'duration_s', r.duration_s, 'value_kg', r.value_kg, 'measured_on', r.measured_on
      ) order by r.measured_on) from public.reference r
       where r.account_id = athlete and r.athlete_id = link.athlete_profile_id
         and r.deleted_at is null and r.measured_on >= since), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

revoke execute on function public.coach_logs(uuid, text) from public, anon;
grant execute on function public.coach_logs(uuid, text) to authenticated;
