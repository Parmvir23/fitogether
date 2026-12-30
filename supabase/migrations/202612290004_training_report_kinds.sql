-- Use saved workout kinds for flexible schedules and preserve legacy ID scoring.
create or replace function public.get_player_reports(time_zone text default 'UTC')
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
        when w.workout_kind = 'strength' then 50
        when w.workout_kind = 'cardio' then 45
        when w.workout_kind in ('mobility','balance') then 35
        when w.workout_kind = 'recovery' then 25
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
