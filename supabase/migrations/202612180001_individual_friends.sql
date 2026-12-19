-- Keep existing account IDs and workout history. Each account owns its profile;
-- accepted friendships grant access only to the summary RPC below.
create table public.player_friendships (
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);
create index player_friendships_user_b_idx on public.player_friendships(user_b);
create table public.player_friend_invites (
  code text primary key default encode(extensions.gen_random_bytes(24), 'hex'),
  created_by uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index player_friend_invites_creator_idx on public.player_friend_invites(created_by);
alter table public.player_friendships enable row level security;
alter table public.player_friend_invites enable row level security;
-- No direct client access: use the authenticated functions.
revoke all on public.player_friendships, public.player_friend_invites from anon, authenticated;

-- Existing connected family accounts were already sharing progress.
insert into public.player_friendships(user_a, user_b)
select distinct least(a.account_id, b.account_id), greatest(a.account_id, b.account_id)
from public.family_members a join public.family_members b on a.family_id = b.family_id
where a.account_id is not null and b.account_id is not null and a.account_id < b.account_id
on conflict do nothing;

-- Raw logs, preferences and private profile data remain visible only to their owner.
drop policy "Family members can read profiles" on public.family_members;
create policy "Accounts can read own membership" on public.family_members for select to authenticated
  using (account_id = (select auth.uid()));
drop policy "Family members can read shared workouts" on public.workout_logs;
create policy "Accounts can read own workouts" on public.workout_logs for select to authenticated
  using (created_by = (select auth.uid()));
drop policy "Family can read training preferences" on public.family_training_preferences;
create policy "Accounts can read own training preferences" on public.family_training_preferences
  for select to authenticated using (exists (
    select 1 from public.family_members fm where fm.family_id = family_training_preferences.family_id
      and fm.member_key = family_training_preferences.member_key and fm.account_id = (select auth.uid())
  ));
create index workout_logs_creator_completed_idx on public.workout_logs(created_by, completed_at);

create function public.create_individual_profile(display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); fid uuid; cleaned text := btrim(display_name);
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if cleaned is null or char_length(cleaned) not between 1 and 80 then raise exception 'Enter a name up to 80 characters'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  select fm.family_id into fid from public.family_members fm where fm.account_id = uid limit 1;
  if fid is not null then return fid; end if;
  insert into public.families(name, created_by) values (cleaned, uid) returning id into fid;
  insert into public.family_members(family_id, member_key, display_name, relation, account_id)
    values (fid, 'you', cleaned, 'Individual', uid);
  return fid;
end $$;

create function public.update_player_name(display_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cleaned text := btrim(display_name);
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if cleaned is null or char_length(cleaned) not between 1 and 80 then raise exception 'Enter a name up to 80 characters'; end if;
  update public.family_members fm set display_name = cleaned where fm.account_id = uid;
  if not found then raise exception 'Profile not found'; end if;
end $$;

create function public.create_friend_invite()
returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); new_code text;
begin
  if uid is null or not exists (select 1 from public.family_members fm where fm.account_id = uid)
    then raise exception 'Create your profile first'; end if;
  insert into public.player_friend_invites(created_by) values (uid) returning code into new_code;
  return new_code;
end $$;

create function public.accept_friend_invite(invite_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); inviter uuid;
begin
  if uid is null or not exists (select 1 from public.family_members fm where fm.account_id = uid)
    then raise exception 'Create your profile first'; end if;
  select i.created_by into inviter from public.player_friend_invites i
    where i.code = accept_friend_invite.invite_code and i.accepted_by is null and i.expires_at > now() for update;
  if inviter is null then raise exception 'Invite is invalid or expired'; end if;
  if inviter = uid then raise exception 'You cannot accept your own invite'; end if;
  insert into public.player_friendships(user_a, user_b) values (least(uid, inviter), greatest(uid, inviter))
    on conflict do nothing;
  update public.player_friend_invites i set accepted_by = uid where i.code = accept_friend_invite.invite_code;
end $$;

create function public.remove_player_friend(friend_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first'; end if;
  delete from public.player_friendships f where f.user_a = least(uid, friend_id) and f.user_b = greatest(uid, friend_id);
end $$;

-- Return only display name, avatar, session count and daily XP. Never return
-- age, equipment, effort, discomfort, exercise details or raw workout rows.
create function public.get_player_reports(time_zone text default 'UTC')
returns table(account_id uuid, display_name text, avatar_id text, sessions bigint, activity jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); tz text := 'UTC';
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if exists (select 1 from pg_catalog.pg_timezone_names z where z.name = time_zone) then tz := time_zone; end if;
  return query
  with visible as (
    select uid as id
    union
    select case when f.user_a = uid then f.user_b else f.user_a end
    from public.player_friendships f where f.user_a = uid or f.user_b = uid
  ), daily as (
    select w.created_by as id, timezone(tz, w.completed_at)::date as day,
      max(case
        when w.workout_id ~ '^training-.*-[135]$' then 50
        when w.workout_id ~ '^training-.*-[26]$' then 45
        when w.workout_id ~ '^training-.*-4$' then 35
        when w.workout_id ~ '^training-.*-0$' then 25
        when w.workout_id like '%strength%' or w.workout_id like '%full-body%' then 50
        when w.workout_id like '%recover%' or w.workout_id like '%rest%' then 25
        when w.workout_id like '%mobility%' then 35
        when w.workout_id like '%athletic%' or w.workout_id like '%cardio%' or w.workout_id like '%walk%' or w.workout_id like '%coordination%' then 45
        else 40 end) as xp,
      count(*) as total
    from public.workout_logs w join visible v on v.id = w.created_by
    where w.completed_at <= now()
    group by w.created_by, timezone(tz, w.completed_at)::date
  ), summaries as (
    select d.id, sum(d.total)::bigint as total,
      jsonb_agg(jsonb_build_object('day', d.day, 'xp', d.xp) order by d.day) as days
    from daily d group by d.id
  )
  select fm.account_id, fm.display_name, pref.preferences ->> 'avatarId',
    coalesce(s.total, 0::bigint), coalesce(s.days, '[]'::jsonb)
  from visible v
  join lateral (select m.* from public.family_members m where m.account_id = v.id order by m.created_at limit 1) fm on true
  left join public.family_training_preferences pref on pref.family_id = fm.family_id and pref.member_key = fm.member_key
  left join summaries s on s.id = v.id;
end $$;

revoke all on function public.create_individual_profile(text), public.update_player_name(text),
  public.create_friend_invite(), public.accept_friend_invite(text), public.remove_player_friend(uuid),
  public.get_player_reports(text) from public, anon;
grant execute on function public.create_individual_profile(text), public.update_player_name(text),
  public.create_friend_invite(), public.accept_friend_invite(text), public.remove_player_friend(uuid),
  public.get_player_reports(text) to authenticated;
-- Retire the old shared-profile onboarding entry points.
revoke execute on function public.create_family(text, text), public.create_family_invite(text),
  public.join_family(text, text) from authenticated;
