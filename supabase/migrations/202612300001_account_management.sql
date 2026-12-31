create function public.fitogether_admin_roster()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_invite_fitogether() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'accounts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', u.id, 'name', m.display_name, 'email', u.email,
        'suspended', coalesce(u.banned_until > now(), false),
        'administrator', a.user_id is not null
      ) order by m.display_name, u.id)
      from public.family_members m
      join auth.users u on u.id = m.account_id
      left join public.fitogether_account_admins a on a.user_id = u.id
    ), '[]'::jsonb),
    'invitations', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.request_id, 'email', i.email, 'expiresAt', i.expires_at)
        order by i.expires_at desc)
      from public.fitogether_account_invitations i
      where i.claimed_by is null
    ), '[]'::jsonb)
  );
end $$;

create function public.can_manage_fitogether_account(target_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.can_invite_fitogether()
    and exists (select 1 from public.family_members where account_id = target_id)
    and not exists (select 1 from public.fitogether_account_admins where user_id = target_id);
$$;

create function public.revoke_fitogether_invitation(delivery_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_invite_fitogether() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  delete from public.fitogether_account_invitations
    where request_id = delivery_id and claimed_by is null;
  return found;
end $$;

revoke all on function public.fitogether_admin_roster(), public.can_manage_fitogether_account(uuid),
  public.revoke_fitogether_invitation(uuid) from public, anon;
grant execute on function public.fitogether_admin_roster(), public.can_manage_fitogether_account(uuid),
  public.revoke_fitogether_invitation(uuid) to authenticated;
