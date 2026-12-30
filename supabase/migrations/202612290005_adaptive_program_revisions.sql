-- Publish a future program snapshot with a compare-and-swap against the current
-- active program. Archived prescriptions and completed workout rows stay intact.
create or replace function public.apply_training_program_revision(target_parent_id uuid, target_program jsonb, target_timezone text default 'UTC')
returns void language plpgsql security definer set search_path = '' as $$
declare
  owner_family uuid;
  owner_member text;
  active_id uuid;
  previous public.training_programs%rowtype;
  candidate_id uuid;
  effective_date date;
  revision_kind text;
  local_today date;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = target_timezone) then
    raise exception 'Invalid training time zone';
  end if;
  local_today := (now() at time zone target_timezone)::date;

  select p.family_id, p.member_key into owner_family, owner_member
  from public.training_programs p
  join public.family_members fm on fm.family_id = p.family_id and fm.member_key = p.member_key
  where p.id = target_parent_id and fm.account_id = (select auth.uid())
  for update of fm;

  if not found then raise exception 'Program not found for this profile'; end if;

  select id into active_id from public.training_programs
  where family_id = owner_family and member_key = owner_member and status = 'active';

  candidate_id := (target_program->>'id')::uuid;
  if candidate_id is null then raise exception 'Missing revision ID'; end if;

  if active_id = candidate_id and exists (
    select 1 from public.training_programs
    where id = candidate_id and program->'revision'->>'parentId' = target_parent_id::text
  ) then return; end if;

  if active_id is distinct from target_parent_id then
    raise exception 'The active program changed. Reload before applying a review.';
  end if;

  select * into strict previous from public.training_programs where id = target_parent_id;
  effective_date := (target_program->'revision'->>'effectiveOn')::date;
  revision_kind := target_program->'revision'->>'kind';

  if (target_program->'revision'->>'parentId') is distinct from target_parent_id::text
    or (target_program->>'version')::integer is distinct from previous.program_version + 1
    or target_program->>'startDate' is distinct from previous.program->>'startDate'
    or target_program->>'generatorVersion' is distinct from previous.generator_version
    or target_program->'settingsSnapshot' is distinct from previous.settings_snapshot
    or coalesce(jsonb_array_length(target_program->'weeks'),0) <> 4
    or effective_date is null or extract(isodow from effective_date) <> 1
    or effective_date < local_today
    or coalesce(revision_kind,'') not in ('review','undo') then
    raise exception 'Invalid program revision';
  end if;

  if revision_kind = 'review' and (
    effective_date <= local_today or effective_date > local_today + 8
    or coalesce((previous.program->'revision'->>'effectiveOn')::date, '-infinity'::date) > local_today
  ) then raise exception 'Choose a future training week without a pending revision'; end if;

  if revision_kind = 'undo' and (
    previous.program->'revision'->>'kind' is distinct from 'review'
    or effective_date is distinct from (previous.program->'revision'->>'effectiveOn')::date
    or effective_date <= local_today
  ) then raise exception 'This revision can no longer be undone'; end if;

  update public.training_programs set status = 'archived', updated_at = now() where id = target_parent_id;
  insert into public.training_programs (
    id, family_id, member_key, status, generator_version, program_version, generation_seed, settings_snapshot, program
  ) values (
    candidate_id, owner_family, owner_member, 'active', previous.generator_version,
    previous.program_version + 1, previous.generation_seed, previous.settings_snapshot,
    target_program || '{"status":"active","wasActivated":true}'::jsonb
  );
end $$;

revoke all on function public.apply_training_program_revision(uuid, jsonb, text) from public, anon;
grant execute on function public.apply_training_program_revision(uuid, jsonb, text) to authenticated;

-- Hosted Supabase may grant table write privileges by default. Completed
-- workout rows are append-only for application roles.
revoke update, delete on public.workout_logs from public, anon, authenticated;
