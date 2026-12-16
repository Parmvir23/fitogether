create extension if not exists pgcrypto with schema extensions;

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.family_members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  member_key text not null,
  display_name text not null check (char_length(display_name) between 1 and 80),
  relation text not null default 'Family',
  account_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (family_id, member_key),
  unique (family_id, account_id)
);

create table public.family_invites (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  member_key text not null,
  invite_code text not null unique default encode(extensions.gen_random_bytes(18), 'hex'),
  created_by uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (family_id, member_key)
);

create table public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  member_key text not null,
  workout_id text not null,
  completed_at timestamptz not null default now(),
  rpe smallint check (rpe between 1 and 10),
  discomfort boolean not null default false,
  created_by uuid not null references auth.users(id) on delete cascade
);

create index workout_logs_family_member_completed_idx on public.workout_logs (family_id, member_key, completed_at desc);
create index family_members_account_idx on public.family_members (account_id) where account_id is not null;

create function public.is_family_member(target_family uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.family_members fm where fm.family_id = target_family and fm.account_id = (select auth.uid()))
$$;

create function public.create_family(family_name text, owner_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_family uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.families(name, created_by) values (family_name, auth.uid()) returning id into new_family;
  insert into public.family_members(family_id, member_key, display_name, relation, account_id) values
    (new_family, 'you', owner_name, 'You', auth.uid()),
    (new_family, 'wife', 'Wife', 'Partner', null),
    (new_family, 'parent-a', 'Parent 1', 'Family', null),
    (new_family, 'parent-b', 'Parent 2', 'Family', null);
  return new_family;
end $$;

create function public.create_family_invite(target_member_key text)
returns text language plpgsql security definer set search_path = '' as $$
declare target_family uuid; new_code text;
begin
  select family_id into target_family from public.family_members where account_id = (select auth.uid()) limit 1;
  if target_family is null then raise exception 'No family membership'; end if;
  if not exists (select 1 from public.family_members where family_id = target_family and member_key = target_member_key and account_id is null) then raise exception 'Profile already connected or missing'; end if;
  insert into public.family_invites(family_id, member_key, created_by) values (target_family, target_member_key, auth.uid())
    on conflict (family_id, member_key) do update set invite_code = encode(extensions.gen_random_bytes(18), 'hex'), created_by = auth.uid(), expires_at = now() + interval '7 days', accepted_by = null
    returning invite_code into new_code;
  return new_code;
end $$;

create function public.join_family(invite_code text, display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare invite_row public.family_invites; member_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into invite_row from public.family_invites where family_invites.invite_code = join_family.invite_code and accepted_by is null and expires_at > now() for update;
  if invite_row.id is null then raise exception 'Invite is invalid or expired'; end if;
  if exists (select 1 from public.family_members where account_id = auth.uid()) then raise exception 'This account already belongs to a family'; end if;
  update public.family_members set account_id = auth.uid(), display_name = join_family.display_name where family_id = invite_row.family_id and member_key = invite_row.member_key and account_id is null returning id into member_id;
  if member_id is null then raise exception 'That profile has already been connected'; end if;
  update public.family_invites set accepted_by = auth.uid() where id = invite_row.id;
  return member_id;
end $$;

alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.family_invites enable row level security;
alter table public.workout_logs enable row level security;

create policy "Family members can read their family" on public.families for select to authenticated using (public.is_family_member(id));
create policy "Family members can read profiles" on public.family_members for select to authenticated using (public.is_family_member(family_id));
create policy "Family members can read shared workouts" on public.workout_logs for select to authenticated using (public.is_family_member(family_id));
create policy "Members can log their own workouts" on public.workout_logs for insert to authenticated with check (
  created_by = (select auth.uid()) and exists (
    select 1 from public.family_members fm where fm.family_id = workout_logs.family_id and fm.member_key = workout_logs.member_key and fm.account_id = (select auth.uid())
  )
);

revoke all on public.families, public.family_members, public.family_invites, public.workout_logs from anon;
revoke all on public.family_invites from authenticated;
grant select on public.families, public.family_members, public.workout_logs to authenticated;
grant insert on public.workout_logs to authenticated;
revoke all on function public.create_family(text, text), public.create_family_invite(text), public.join_family(text, text) from public, anon;
grant execute on function public.is_family_member(uuid), public.create_family(text, text), public.create_family_invite(text), public.join_family(text, text) to authenticated;
