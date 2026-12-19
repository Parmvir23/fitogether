-- Each account manages its own training preferences; family members can read them.
create table public.family_training_preferences (
  family_id uuid not null references public.families(id) on delete cascade,
  member_key text not null,
  preferences jsonb not null check (jsonb_typeof(preferences) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (family_id, member_key),
  foreign key (family_id, member_key) references public.family_members(family_id, member_key) on delete cascade
);
alter table public.family_training_preferences enable row level security;
create policy "Family can read training preferences" on public.family_training_preferences
  for select to authenticated using (public.is_family_member(family_id));
create policy "Members can create own training preferences" on public.family_training_preferences
  for insert to authenticated with check (exists (
    select 1 from public.family_members fm where fm.family_id = family_training_preferences.family_id
      and fm.member_key = family_training_preferences.member_key and fm.account_id = (select auth.uid())
  ));
create policy "Members can update own training preferences" on public.family_training_preferences
  for update to authenticated using (exists (
    select 1 from public.family_members fm where fm.family_id = family_training_preferences.family_id
      and fm.member_key = family_training_preferences.member_key and fm.account_id = (select auth.uid())
  )) with check (exists (
    select 1 from public.family_members fm where fm.family_id = family_training_preferences.family_id
      and fm.member_key = family_training_preferences.member_key and fm.account_id = (select auth.uid())
  ));
revoke all on public.family_training_preferences from anon;
grant select, insert, update on public.family_training_preferences to authenticated;

-- Optional per movement sets, repetitions, time and load.
alter table public.workout_logs add column performance jsonb not null default '[]'::jsonb
  check (jsonb_typeof(performance) = 'array');

alter table public.workout_logs add column exercise_ids text[] not null default '{}';
