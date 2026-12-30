-- Versioned, private workout programs. Existing profile and workout rows remain intact.
create table if not exists public.training_programs (
  id uuid primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  member_key text not null,
  status text not null check (status in ('draft','active','archived')),
  generator_version text not null,
  program_version integer not null check (program_version > 0),
  generation_seed text not null check (char_length(generation_seed) between 1 and 80),
  settings_snapshot jsonb not null check (jsonb_typeof(settings_snapshot) = 'object'),
  program jsonb not null check (jsonb_typeof(program) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (family_id, member_key) references public.family_members(family_id, member_key) on delete cascade
);
create index if not exists training_programs_profile_updated_idx
  on public.training_programs (family_id, member_key, updated_at desc);
create unique index if not exists training_programs_one_active_per_profile_idx
  on public.training_programs (family_id, member_key) where status = 'active';

alter table public.training_programs enable row level security;
drop policy if exists training_programs_owner_read on public.training_programs;
create policy training_programs_owner_read on public.training_programs for select to authenticated
  using (exists (
    select 1 from public.family_members fm where fm.family_id = training_programs.family_id
      and fm.member_key = training_programs.member_key and fm.account_id = (select auth.uid())
  ));
drop policy if exists training_programs_owner_insert_draft on public.training_programs;
drop policy if exists training_programs_owner_update_draft on public.training_programs;
revoke all on public.training_programs from public, anon, authenticated;
grant select on public.training_programs to authenticated;

create or replace function public.save_training_program_draft(
  target_program_id uuid,
  target_member_key text,
  target_generator_version text,
  target_program_version integer,
  target_generation_seed text,
  target_settings_snapshot jsonb,
  target_program jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare owner_family uuid; saved_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select fm.family_id into owner_family from public.family_members fm
    where fm.member_key = target_member_key and fm.account_id = auth.uid() for update;
  if owner_family is null then raise exception 'Profile owner not found'; end if;
  if target_program_id is distinct from (target_program->>'id')::uuid
    or target_program_version < 1 or char_length(target_generation_seed) not between 1 and 80
    or jsonb_typeof(target_settings_snapshot) <> 'object' or jsonb_typeof(target_program) <> 'object' then
    raise exception 'Invalid program draft';
  end if;
  if exists (select 1 from public.training_programs p where p.id = target_program_id
    and (p.family_id <> owner_family or p.member_key <> target_member_key or p.status = 'active' or (p.program->>'wasActivated') = 'true')) then
    raise exception 'Program id is not available for this draft';
  end if;
  update public.training_programs set status = 'archived', updated_at = now()
    where family_id = owner_family and member_key = target_member_key and status = 'draft' and id <> target_program_id;
  insert into public.training_programs (
    id, family_id, member_key, status, generator_version, program_version,
    generation_seed, settings_snapshot, program, updated_at
  ) values (
    target_program_id, owner_family, target_member_key, 'draft', target_generator_version,
    target_program_version, target_generation_seed, target_settings_snapshot, target_program, now()
  ) on conflict (id) do update set status = 'draft', generator_version = excluded.generator_version,
    program_version = excluded.program_version, generation_seed = excluded.generation_seed,
    settings_snapshot = excluded.settings_snapshot, program = excluded.program, updated_at = now()
  where training_programs.family_id = owner_family and training_programs.member_key = target_member_key
    and training_programs.status <> 'active' and (training_programs.program->>'wasActivated') is distinct from 'true'
  returning id into saved_id;
  if saved_id is null then raise exception 'Program id is not available for this draft'; end if;
end $$;
revoke all on function public.save_training_program_draft(uuid, text, text, integer, text, jsonb, jsonb) from public, anon;
grant execute on function public.save_training_program_draft(uuid, text, text, integer, text, jsonb, jsonb) to authenticated;

create or replace function public.activate_training_program(target_program_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare owner_family uuid; owner_member text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select p.family_id, p.member_key into owner_family, owner_member
    from public.training_programs p
    join public.family_members fm on fm.family_id = p.family_id and fm.member_key = p.member_key
    where p.id = target_program_id and p.status in ('draft','active') and fm.account_id = auth.uid()
    for update of fm;
  if owner_family is null then raise exception 'Program draft not found for this profile'; end if;
  if not exists (select 1 from public.training_programs where id = target_program_id and status in ('draft','active')) then
    raise exception 'Program draft is no longer available';
  end if;
  update public.training_programs set status = 'archived', updated_at = now()
    where family_id = owner_family and member_key = owner_member and status = 'active' and id <> target_program_id;
  update public.training_programs set status = 'active', program = jsonb_set(program, '{wasActivated}', 'true'), updated_at = now()
    where id = target_program_id and family_id = owner_family and member_key = owner_member;
end $$;
revoke all on function public.activate_training_program(uuid) from public, anon;
grant execute on function public.activate_training_program(uuid) to authenticated;

alter table public.workout_logs add column if not exists program_id uuid
  references public.training_programs(id) on delete set null;
alter table public.workout_logs add column if not exists program_version integer;
alter table public.workout_logs add column if not exists workout_kind text;
alter table public.workout_logs drop constraint if exists workout_logs_workout_kind_valid;
alter table public.workout_logs add constraint workout_logs_workout_kind_valid
  check (workout_kind is null or workout_kind in ('strength','mobility','balance','cardio','recovery'));
alter table public.workout_logs drop constraint if exists workout_logs_program_version_valid;
alter table public.workout_logs add constraint workout_logs_program_version_valid
  check (program_version is null or program_version > 0);
