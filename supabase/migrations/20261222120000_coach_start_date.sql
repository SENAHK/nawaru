-- A coach may move the start of a program until the client logs a session of it
-- (docs/sync.md §6). coach_pull says which enrollments are already logged, and
-- coach_push refuses a new start date for those. Both functions are otherwise
-- the ones of 20261220120000_coaching.sql.

-- Same rule as a session shown as in progress or done in the app: a workout
-- only opened, with nothing logged, does not count.
create function public.enrollment_logged(enrollment_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.scheduled_session s
      join public.workout w on w.scheduled_session_id = s.id and w.deleted_at is null
     where s.enrollment_id = enrollment_logged.enrollment_id
       and (
         w.started_at is not null
         or w.ended_at is not null
         or exists (
           select 1 from public.exercise_log l
             join public.set_log x on x.exercise_log_id = l.id and x.deleted_at is null
            where l.workout_id = w.id and l.deleted_at is null
         )
       )
  )
$$;
revoke execute on function public.enrollment_logged(text) from public, anon, authenticated;

create or replace function public.coach_push(athlete uuid, changes jsonb) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare
  link public.coach_link := public.coach_active_link(athlete);
  change jsonb;
  tbl text;
  assignments text;
  written integer := 0;
  n integer;
begin
  for change in select value from jsonb_array_elements(changes) loop
    tbl := change->>'t';
    if tbl is null or not tbl = any(public.coach_tables()) then
      raise exception 'Table % is not written by coaches', tbl using errcode = '22023';
    end if;
    if public.coach_owns_row(tbl, change->'r'->>'id', link) is false then
      raise exception 'Row %.% is not yours', tbl, change->'r'->>'id' using errcode = '42501';
    end if;
    if tbl = 'enrollment' and exists (
      select 1 from public.enrollment e
       where e.id = change->'r'->>'id'
         and e.start_date is distinct from change->'r'->>'start_date'
         and public.enrollment_logged(e.id)
    ) then
      raise exception 'Your client already logged a session: the start date can no longer change'
        using errcode = '22023';
    end if;
    select string_agg(format('%I = excluded.%I', column_name, column_name), ', ')
      into assignments
      from information_schema.columns
      where table_schema = 'public' and table_name = tbl
        and column_name not in ('id', 'account_id', 'server_xid');
    execute format(
      'insert into public.%1$I as t
         select * from jsonb_populate_record(null::public.%1$I, $1)
       on conflict (id) do update set %2$s
         where t.updated_at <= excluded.updated_at',
      tbl, assignments)
      using (change->'r') - 'server_xid'
        || jsonb_build_object('account_id', athlete, 'server_xid', pg_current_xact_id()::text);
    get diagnostics n = row_count;
    written := written + n;
  end loop;
  -- Checked once every row is in: a batch may come in any order.
  for change in select value from jsonb_array_elements(changes) loop
    if public.coach_owns_row(change->>'t', change->'r'->>'id', link) is not true then
      raise exception 'Row %.% is not yours', change->>'t', change->'r'->>'id' using errcode = '42501';
    end if;
  end loop;
  return written;
end;
$$;

create or replace function public.coach_pull(athlete uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  link public.coach_link := public.coach_active_link(athlete);
  found jsonb;
begin
  with
    p as (select * from public.program x
           where x.account_id = athlete and x.owner_id = link.coach_profile_id),
    s as (select x.* from public.planned_session x join p on p.id = x.program_id
           where x.account_id = athlete),
    e as (select x.* from public.enrollment x join p on p.id = x.program_id
           where x.account_id = athlete),
    all_rows as (
      select 'user_profile' t, to_jsonb(x) r, 0 o from public.user_profile x
       where x.account_id = athlete and x.id in (link.coach_profile_id, link.athlete_profile_id)
      union all select 'program', to_jsonb(p), 1 from p
      union all select 'program_phase', to_jsonb(x), 2 from public.program_phase x
       join p on p.id = x.program_id where x.account_id = athlete
      union all select 'planned_session', to_jsonb(s), 3 from s
      union all select 'progression_rule', to_jsonb(x), 4 from public.progression_rule x
       join p on p.id = x.program_id where x.account_id = athlete
      union all select 'prescription', to_jsonb(x), 5 from public.prescription x
       join s on s.id = x.planned_session_id where x.account_id = athlete
      union all select 'enrollment', to_jsonb(e), 6 from e
      union all select 'scheduled_session', to_jsonb(x), 7 from public.scheduled_session x
       join e on e.id = x.enrollment_id where x.account_id = athlete
    )
  select coalesce(jsonb_agg(jsonb_build_object('t', t, 'r', r - 'account_id' - 'server_xid') order by o), '[]'::jsonb)
    into found from all_rows;
  return jsonb_build_object('rows', found, 'logged_enrollments', coalesce((
    select jsonb_agg(e.id)
      from public.enrollment e
      join public.program p on p.id = e.program_id and p.account_id = athlete
     where e.account_id = athlete and p.owner_id = link.coach_profile_id
       and public.enrollment_logged(e.id)
  ), '[]'::jsonb));
end;
$$;
