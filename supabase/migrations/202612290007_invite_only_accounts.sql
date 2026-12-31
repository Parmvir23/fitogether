alter table public.private_training_profiles
  add column gender text check (gender in ('woman', 'man', 'nonbinary', 'another', 'prefer-not-to-say'));

create table public.fitogether_account_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table public.fitogether_account_invitations (
  email text primary key check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  request_id uuid not null unique,
  invited_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null,
  invited_user_id uuid references auth.users(id) on delete set null,
  claimed_by uuid references auth.users(id) on delete set null
);

alter table public.fitogether_account_admins enable row level security;
alter table public.fitogether_account_invitations enable row level security;
revoke all on public.fitogether_account_admins, public.fitogether_account_invitations from public, anon, authenticated, service_role;
grant select, delete on public.fitogether_account_invitations to service_role;
grant update (invited_user_id) on public.fitogether_account_invitations to service_role;

create function public.can_invite_fitogether()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.fitogether_account_admins a
    join public.family_members m on m.account_id = a.user_id
    where a.user_id = (select auth.uid())
  );
$$;
revoke all on function public.can_invite_fitogether() from public, anon;
grant execute on function public.can_invite_fitogether() to authenticated;

-- Reserve one delivery per address. Keep a verified invitation usable until that user finishes setup.
create function public.reserve_fitogether_invitation(target_email text, inviter uuid, delivery_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.fitogether_account_admins a
    join public.family_members m on m.account_id = a.user_id
    where a.user_id = inviter
  ) then return false; end if;

  insert into public.fitogether_account_invitations as i (email, request_id, invited_by, expires_at)
    values (target_email, delivery_id, inviter, now() + interval '1 hour')
  on conflict (email) do update set request_id = excluded.request_id, invited_by = excluded.invited_by,
    expires_at = excluded.expires_at, invited_user_id = null
    where i.claimed_by is null and i.expires_at <= now()
      and not exists (
        select 1 from auth.users u where lower(btrim(u.email)) = target_email
          and u.invited_at is not null and u.email_confirmed_at <= i.expires_at
      );
  return found;
end $$;
revoke all on function public.reserve_fitogether_invitation(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.reserve_fitogether_invitation(text, uuid, uuid) to service_role;

create or replace function public.create_individual_profile(display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  fid uuid;
  cleaned text := btrim(display_name);
  account_email text;
  confirmed_at timestamptz;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if cleaned is null or char_length(cleaned) not between 1 and 80 then
    raise exception 'Enter a name up to 80 characters';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  select fm.family_id into fid from public.family_members fm where fm.account_id = uid limit 1;
  if fid is not null then return fid; end if;

  select lower(btrim(u.email)), u.email_confirmed_at into account_email, confirmed_at from auth.users u
    where u.id = uid and u.invited_at is not null and u.email_confirmed_at is not null
      and nullif(u.encrypted_password, '') is not null;

  update public.fitogether_account_invitations
    set claimed_by = uid
    where email = account_email and invited_user_id = uid and claimed_by is null and expires_at >= confirmed_at;
  if not found then raise exception 'A valid account invitation and password are required'; end if;

  insert into public.families(name, created_by) values (cleaned, uid) returning id into fid;
  insert into public.family_members(family_id, member_key, display_name, relation, account_id)
    values (fid, 'you', cleaned, 'Individual', uid);
  return fid;
end $$;
revoke all on function public.create_individual_profile(text) from public, anon;
grant execute on function public.create_individual_profile(text) to authenticated;
