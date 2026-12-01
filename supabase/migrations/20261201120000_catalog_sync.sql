-- The exercise catalog comes from the server (docs/sync.md §2): every catalog
-- row records the transaction that wrote it, and catalog_pull hands devices
-- what changed since their catalog cursor. Catalog rows have no owner: every
-- signed-in user reads the same library. Only the secret key writes it.
-- Adding the column stamps every existing row with this transaction, so
-- each device receives the whole catalog once.

alter table "muscle" add column "server_xid" xid8 not null default pg_current_xact_id();
alter table "equipment" add column "server_xid" xid8 not null default pg_current_xact_id();
alter table "exercise" add column "server_xid" xid8 not null default pg_current_xact_id();
alter table "exercise_muscle" add column "server_xid" xid8 not null default pg_current_xact_id();
alter table "exercise_equipment" add column "server_xid" xid8 not null default pg_current_xact_id();
alter table "exercise_measure" add column "server_xid" xid8 not null default pg_current_xact_id();
alter table "exercise_media" add column "server_xid" xid8 not null default pg_current_xact_id();

create index "muscle_sync_idx" on "muscle" ("server_xid");
create index "equipment_sync_idx" on "equipment" ("server_xid");
create index "exercise_sync_idx" on "exercise" ("server_xid");
create index "exercise_muscle_sync_idx" on "exercise_muscle" ("server_xid");
create index "exercise_equipment_sync_idx" on "exercise_equipment" ("server_xid");
create index "exercise_measure_sync_idx" on "exercise_measure" ("server_xid");
create index "exercise_media_sync_idx" on "exercise_media" ("server_xid");

create trigger "muscle_server_xid" before update on "muscle" for each row execute function public.stamp_server_xid();
create trigger "equipment_server_xid" before update on "equipment" for each row execute function public.stamp_server_xid();
create trigger "exercise_server_xid" before update on "exercise" for each row execute function public.stamp_server_xid();
create trigger "exercise_muscle_server_xid" before update on "exercise_muscle" for each row execute function public.stamp_server_xid();
create trigger "exercise_equipment_server_xid" before update on "exercise_equipment" for each row execute function public.stamp_server_xid();
create trigger "exercise_measure_server_xid" before update on "exercise_measure" for each row execute function public.stamp_server_xid();
create trigger "exercise_media_server_xid" before update on "exercise_media" for each row execute function public.stamp_server_xid();

-- Catalog tables, in foreign key order. Keep in line with src/sync/tables.ts
-- (checked by tests/sync/server.test.ts).
create function public.catalog_tables() returns text[]
language sql immutable set search_path = '' as $$
  select array[
    'muscle', 'equipment', 'exercise', 'exercise_muscle', 'exercise_equipment',
    'exercise_measure', 'exercise_media'
  ]
$$;

-- Catalog rows written by transactions at or after `since` (0 for
-- everything), and the next cursor. Same cursor rules as sync_pull. A removed
-- row is not deleted: it gets a deleted_at, which travels like any change.
create function public.catalog_pull(since bigint) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare
  tbl text;
  part jsonb;
  found jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  foreach tbl in array public.catalog_tables() loop
    execute format(
      'select coalesce(jsonb_agg(jsonb_build_object(''t'', %1$L, ''r'', to_jsonb(x) - ''server_xid'')), ''[]''::jsonb)
         from public.%1$I x
        where x.server_xid >= $1::text::xid8',
      tbl)
      into part using since;
    found := found || part;
  end loop;
  return jsonb_build_object(
    'rows', found,
    'cursor', pg_snapshot_xmin(pg_current_snapshot())::text::bigint
  );
end;
$$;

revoke execute on function public.catalog_pull(bigint) from public, anon;
grant execute on function public.catalog_pull(bigint) to authenticated;
