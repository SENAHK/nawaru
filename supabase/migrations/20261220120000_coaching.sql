-- Coaching between two real accounts (docs/sync.md §6).
--
-- A coach invites an athlete with a one-time code. Accepting it links the two
-- accounts and writes, in the athlete's account, a coach profile (is_coach)
-- and a coach_athlete row, like the scripted coaches of V1. The coach then
-- writes programs straight into the athlete's account through coach_push:
-- the athlete's phone gets them with its usual sync_pull, unchanged. The
-- coach reads them back with coach_pull, online only (a phone holds one
-- account). Rows a coach did not write stay out of reach.
--
-- The tables below are server only (not synced). Clients read them, and only
-- the security definer functions write them.

create table public.coach_invite (
  code text primary key,
  coach_account_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz
);
create index coach_invite_coach_idx on public.coach_invite (coach_account_id);
create index coach_invite_accepted_by_idx on public.coach_invite (accepted_by);
alter table public.coach_invite enable row level security;
create policy coach_invite_own on public.coach_invite for select to authenticated
  using (coach_account_id = (select auth.uid()));
grant select on public.coach_invite to authenticated;

create table public.coach_link (
  id uuid primary key default gen_random_uuid(),
  coach_account_id uuid not null references auth.users (id) on delete cascade,
  athlete_account_id uuid not null references auth.users (id) on delete cascade,
  -- Both profiles live in the athlete's account.
  coach_profile_id text not null,
  athlete_profile_id text not null,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  constraint coach_link_status_check check (status in ('active', 'ended')),
  constraint coach_link_not_self check (coach_account_id <> athlete_account_id),
  constraint coach_link_unique unique (coach_account_id, athlete_account_id)
);
create index coach_link_athlete_idx on public.coach_link (athlete_account_id);
alter table public.coach_link enable row level security;
create policy coach_link_party on public.coach_link for select to authenticated
  using (coach_account_id = (select auth.uid()) or athlete_account_id = (select auth.uid()));
grant select on public.coach_link to authenticated;

-- Internal helpers -----------------------------------------------------------

-- The athlete profile of an account (the app ignores is_coach profiles).
create function public.coach_athlete_profile(account uuid) returns public.user_profile
language sql stable security definer set search_path = '' as $$
  select p.* from public.user_profile p
   where p.account_id = account and not p.is_coach and p.deleted_at is null
   order by p.created_at, p.id
   limit 1
$$;

-- The caller's active link to an athlete account, or an error.
create function public.coach_active_link(athlete uuid) returns public.coach_link
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  link public.coach_link;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  select * into link from public.coach_link l
   where l.coach_account_id = uid and l.athlete_account_id = athlete and l.status = 'active';
  if not found then
    raise exception 'Not the coach of this athlete' using errcode = '42501';
  end if;
  return link;
end;
$$;

create function public.coach_owns_program(program_id text, link public.coach_link) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.program p
     where p.id = program_id and p.account_id = link.athlete_account_id
       and p.owner_id = link.coach_profile_id
  )
$$;

-- Whether a stored row of a coach table belongs to the coach of `link`:
-- null when no row has this id, in any account.
create function public.coach_owns_row(tbl text, row_id text, link public.coach_link) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  ok boolean;
  athlete uuid := link.athlete_account_id;
begin
  case tbl
    when 'program' then
      select x.account_id = athlete and x.owner_id = link.coach_profile_id
             and x.athlete_id is not distinct from link.athlete_profile_id
        into ok from public.program x where x.id = row_id;
    when 'program_phase' then
      select x.account_id = athlete and public.coach_owns_program(x.program_id, link)
        into ok from public.program_phase x where x.id = row_id;
    when 'planned_session' then
      select x.account_id = athlete and public.coach_owns_program(x.program_id, link)
        into ok from public.planned_session x where x.id = row_id;
    when 'progression_rule' then
      select x.account_id = athlete and public.coach_owns_program(x.program_id, link)
        into ok from public.progression_rule x where x.id = row_id;
    when 'prescription' then
      select x.account_id = athlete and coalesce(public.coach_owns_program(s.program_id, link), false)
        into ok from public.prescription x
        left join public.planned_session s on s.id = x.planned_session_id and s.account_id = athlete
       where x.id = row_id;
    when 'enrollment' then
      select x.account_id = athlete and public.coach_owns_program(x.program_id, link)
             and x.athlete_id = link.athlete_profile_id
        into ok from public.enrollment x where x.id = row_id;
    when 'scheduled_session' then
      select x.account_id = athlete
             and coalesce(public.coach_owns_program(e.program_id, link), false)
             and coalesce(public.coach_owns_program(s.program_id, link), false)
        into ok from public.scheduled_session x
        left join public.enrollment e on e.id = x.enrollment_id and e.account_id = athlete
        left join public.planned_session s on s.id = x.planned_session_id and s.account_id = athlete
       where x.id = row_id;
    else
      raise exception 'Table % is not written by coaches', tbl using errcode = '22023';
  end case;
  return ok;
end;
$$;

create function public.coach_tables() returns text[]
language sql immutable set search_path = '' as $$
  select array[
    'program', 'program_phase', 'planned_session', 'progression_rule',
    'prescription', 'enrollment', 'scheduled_session'
  ]
$$;

-- Invitations ----------------------------------------------------------------

-- A new one-time code for the caller, valid 7 days.
create function public.create_coach_invite() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  new_code text;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if (public.coach_athlete_profile(uid)).id is null then
    raise exception 'Finish onboarding first' using errcode = '22023';
  end if;
  loop
    new_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    begin
      insert into public.coach_invite (code, coach_account_id) values (new_code, uid);
      return new_code;
    exception when unique_violation then
      -- Taken: draw another.
    end;
  end loop;
end;
$$;

-- Accepts a code as the athlete: links the accounts and writes the coach
-- profile and coach_athlete row in the athlete's account. Accepting a coach
-- again after an ended link reactivates it.
create function public.accept_coach_invite(code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
  invite public.coach_invite;
  athlete public.user_profile;
  coach public.user_profile;
  link public.coach_link;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  select * into invite from public.coach_invite i
   where i.code = upper(replace(trim(accept_coach_invite.code), '-', ''))
   for update;
  if not found or invite.accepted_at is not null or invite.expires_at < now() then
    raise exception 'Invalid or expired code' using errcode = '22023';
  end if;
  if invite.coach_account_id = uid then
    raise exception 'You cannot coach yourself' using errcode = '22023';
  end if;
  athlete := public.coach_athlete_profile(uid);
  if athlete.id is null then
    raise exception 'Finish onboarding first' using errcode = '22023';
  end if;
  coach := public.coach_athlete_profile(invite.coach_account_id);
  if coach.id is null then
    raise exception 'Invalid or expired code' using errcode = '22023';
  end if;

  select * into link from public.coach_link l
   where l.coach_account_id = invite.coach_account_id and l.athlete_account_id = uid
   for update;
  if not found then
    insert into public.coach_link (coach_account_id, athlete_account_id, coach_profile_id, athlete_profile_id)
    values (invite.coach_account_id, uid, gen_random_uuid()::text, athlete.id)
    returning * into link;
  else
    update public.coach_link l set status = 'active', ended_at = null, athlete_profile_id = athlete.id
     where l.id = link.id
    returning * into link;
  end if;

  insert into public.user_profile (id, created_at, updated_at, display_name, is_coach, account_id)
  values (link.coach_profile_id, now_ms, now_ms, coach.display_name, true, uid)
  on conflict (id) do update
    set display_name = excluded.display_name, deleted_at = null, updated_at = excluded.updated_at
    where public.user_profile.account_id = uid;

  insert into public.coach_athlete (id, created_at, updated_at, coach_id, athlete_id, status, account_id)
  values (gen_random_uuid()::text, now_ms, now_ms, link.coach_profile_id, athlete.id, 'active', uid)
  on conflict (coach_id, athlete_id) do update
    set status = 'active', deleted_at = null, updated_at = excluded.updated_at;

  update public.coach_invite i set accepted_by = uid, accepted_at = now() where i.code = invite.code;

  return jsonb_build_object('link_id', link.id, 'coach_name', coach.display_name);
end;
$$;

-- Ends a link, from either side. Programs already written stay with the
-- athlete; the coach can no longer read or write them.
create function public.end_coach_link(link_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  link public.coach_link;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  update public.coach_link l set status = 'ended', ended_at = now()
   where l.id = link_id and l.status = 'active'
     and (l.coach_account_id = uid or l.athlete_account_id = uid)
  returning * into link;
  if not found then
    raise exception 'No such active link' using errcode = '22023';
  end if;
  update public.coach_athlete c
     set status = 'ended', updated_at = (extract(epoch from now()) * 1000)::bigint
   where c.account_id = link.athlete_account_id
     and c.coach_id = link.coach_profile_id and c.athlete_id = link.athlete_profile_id;
end;
$$;

-- Coach side -----------------------------------------------------------------

-- The caller's athletes, newest link first.
create function public.coach_clients() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'link_id', l.id,
             'athlete_account_id', l.athlete_account_id,
             'athlete_profile_id', l.athlete_profile_id,
             'coach_profile_id', l.coach_profile_id,
             'athlete_name', p.display_name,
             'status', l.status,
             'created_at', l.created_at
           ) order by l.created_at desc)
      from public.coach_link l
      left join public.user_profile p
        on p.id = l.athlete_profile_id and p.account_id = l.athlete_account_id
     where l.coach_account_id = uid
  ), '[]'::jsonb);
end;
$$;

-- Upserts coach rows into an athlete's account, in the sync_push format:
-- [{ "t": table, "r": row }, ...]. Last write wins on updated_at. Each row
-- must belong, before and after the write, to a program of this coach for
-- this athlete; one refused row cancels the whole batch.
create function public.coach_push(athlete uuid, changes jsonb) returns integer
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

-- The coach's programs for an athlete with everything under them, and the
-- two profiles, in the sync_pull row format. Always complete (no cursor).
create function public.coach_pull(athlete uuid) returns jsonb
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
  return jsonb_build_object('rows', found);
end;
$$;

-- Supabase grants execute on new functions to anon and authenticated: keep
-- the helpers private and open the RPCs to signed-in users only.
revoke execute on function public.coach_athlete_profile(uuid) from public, anon, authenticated;
revoke execute on function public.coach_active_link(uuid) from public, anon, authenticated;
revoke execute on function public.coach_owns_program(text, public.coach_link) from public, anon, authenticated;
revoke execute on function public.coach_owns_row(text, text, public.coach_link) from public, anon, authenticated;
revoke execute on function public.coach_tables() from public, anon, authenticated;
revoke execute on function public.create_coach_invite() from public, anon;
revoke execute on function public.accept_coach_invite(text) from public, anon;
revoke execute on function public.end_coach_link(uuid) from public, anon;
revoke execute on function public.coach_clients() from public, anon;
revoke execute on function public.coach_push(uuid, jsonb) from public, anon;
revoke execute on function public.coach_pull(uuid) from public, anon;
grant execute on function public.create_coach_invite() to authenticated;
grant execute on function public.accept_coach_invite(text) to authenticated;
grant execute on function public.end_coach_link(uuid) to authenticated;
grant execute on function public.coach_clients() to authenticated;
grant execute on function public.coach_push(uuid, jsonb) to authenticated;
grant execute on function public.coach_pull(uuid) to authenticated;
