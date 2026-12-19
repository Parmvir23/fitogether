-- Age and setup status are private to the account that owns the family profile.
create table public.private_training_profiles (
  family_id uuid not null references public.families(id) on delete cascade,
  member_key text not null,
  age integer check (age between 18 and 120),
  setup_completed_at timestamptz,
  primary key (family_id, member_key),
  foreign key (family_id, member_key) references public.family_members(family_id, member_key) on delete cascade
);
alter table public.private_training_profiles enable row level security;
create policy "Members can read own private profile" on public.private_training_profiles
  for select to authenticated using (exists (
    select 1 from public.family_members fm where fm.family_id = private_training_profiles.family_id
      and fm.member_key = private_training_profiles.member_key and fm.account_id = (select auth.uid())
  ));
create policy "Members can create own private profile" on public.private_training_profiles
  for insert to authenticated with check (exists (
    select 1 from public.family_members fm where fm.family_id = private_training_profiles.family_id
      and fm.member_key = private_training_profiles.member_key and fm.account_id = (select auth.uid())
  ));
create policy "Members can update own private profile" on public.private_training_profiles
  for update to authenticated using (exists (
    select 1 from public.family_members fm where fm.family_id = private_training_profiles.family_id
      and fm.member_key = private_training_profiles.member_key and fm.account_id = (select auth.uid())
  )) with check (exists (
    select 1 from public.family_members fm where fm.family_id = private_training_profiles.family_id
      and fm.member_key = private_training_profiles.member_key and fm.account_id = (select auth.uid())
  ));
revoke all on public.private_training_profiles from anon;
grant select, insert, update on public.private_training_profiles to authenticated;
