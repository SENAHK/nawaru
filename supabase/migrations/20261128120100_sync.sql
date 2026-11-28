-- Sync RPCs called by the app with the signed-in user's session
-- (docs/sync.md §4). Security invoker: row level security still applies.

-- Synced tables, in foreign key order. Keep in line with src/sync/tables.ts
-- (checked by tests/sync/server.test.ts).
create function public.sync_tables() returns text[]
language sql immutable set search_path = '' as $$
  select array[
    'user_profile', 'exercise_favorite', 'coach_athlete', 'program', 'program_phase',
    'planned_session', 'progression_rule', 'prescription', 'enrollment',
    'scheduled_session', 'workout', 'exercise_log', 'set_log', 'reference'
  ]
$$;

-- Upserts rows sent by the device: [{ "t": table, "r": row }, ...].
-- Last write wins on updated_at; the owner is always the caller.
-- Returns the number of rows written (older rows are skipped).
create function public.sync_push(changes jsonb) returns integer
language plpgsql security invoker set search_path = public as $$
declare
  uid uuid := auth.uid();
  change jsonb;
  tbl text;
  assignments text;
  written integer := 0;
  n integer;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  for change in select value from jsonb_array_elements(changes) loop
    tbl := change->>'t';
    if tbl is null or not tbl = any(public.sync_tables()) then
      raise exception 'Table % is not synced', tbl using errcode = '22023';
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
        || jsonb_build_object('account_id', uid, 'server_xid', pg_current_xact_id()::text);
    get diagnostics n = row_count;
    written := written + n;
  end loop;
  return written;
end;
$$;

-- Rows of the caller written by transactions at or after `since` (a cursor
-- returned by the previous pull; 0 for everything), and the next cursor: the
-- xmin of this snapshot, so rows of transactions still running now come next
-- time. A row may come twice; applying it again changes nothing.
create function public.sync_pull(since bigint) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare
  uid uuid := auth.uid();
  tbl text;
  part jsonb;
  found jsonb := '[]'::jsonb;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  foreach tbl in array public.sync_tables() loop
    execute format(
      'select coalesce(jsonb_agg(jsonb_build_object(''t'', %1$L, ''r'', to_jsonb(x) - ''account_id'' - ''server_xid'')), ''[]''::jsonb)
         from public.%1$I x
        where x.account_id = $1 and x.server_xid >= $2::text::xid8',
      tbl)
      into part using uid, since;
    found := found || part;
  end loop;
  return jsonb_build_object(
    'rows', found,
    'cursor', pg_snapshot_xmin(pg_current_snapshot())::text::bigint
  );
end;
$$;

revoke execute on function public.sync_push(jsonb) from public, anon;
revoke execute on function public.sync_pull(bigint) from public, anon;
grant execute on function public.sync_push(jsonb) to authenticated;
grant execute on function public.sync_pull(bigint) to authenticated;
