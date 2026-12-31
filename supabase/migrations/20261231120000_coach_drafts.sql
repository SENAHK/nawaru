-- Program drafts of a coach (docs/sync.md §6, docs/screens.md S17c).
--
-- A draft is a program not sent yet: it stays in the coach's account, and no
-- client can see it. Sending one goes through coach_push like any program,
-- then the draft is marked deleted. Server only (not synced), read and
-- written directly by the coach under row level security.

create table public.coach_program_draft (
  -- Also the id of the program once sent.
  id text primary key,
  coach_account_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Client the coach has in mind, if any. Not a reference: only a choice
  -- prefilled in the editor, checked when the program is sent.
  athlete_account_id uuid,
  -- ProgramDraft of src/features/coaching/program-draft.ts.
  content jsonb not null,
  updated_at bigint not null,
  deleted_at bigint,
  constraint coach_program_draft_content_check check (jsonb_typeof(content) = 'object')
);
create index coach_program_draft_coach_idx on public.coach_program_draft (coach_account_id);

alter table public.coach_program_draft enable row level security;
create policy coach_program_draft_select on public.coach_program_draft for select to authenticated
  using (coach_account_id = (select auth.uid()));
create policy coach_program_draft_insert on public.coach_program_draft for insert to authenticated
  with check (coach_account_id = (select auth.uid()));
create policy coach_program_draft_update on public.coach_program_draft for update to authenticated
  using (coach_account_id = (select auth.uid()))
  with check (coach_account_id = (select auth.uid()));
revoke all on public.coach_program_draft from anon, authenticated;
grant select, insert, update on public.coach_program_draft to authenticated;

-- Last write wins on updated_at, as in sync_push: an older copy kept offline
-- on a phone is ignored.
create function public.coach_program_draft_keep_latest() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.updated_at < old.updated_at then
    return null;
  end if;
  return new;
end;
$$;
revoke execute on function public.coach_program_draft_keep_latest() from public, anon, authenticated;
create trigger coach_program_draft_keep_latest before update on public.coach_program_draft
  for each row execute function public.coach_program_draft_keep_latest();
