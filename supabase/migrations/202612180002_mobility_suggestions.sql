-- Separate personal mobility history and a moderated exercise intake queue.
create table if not exists public.mobility_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_type text not null check (session_type in ('morning','evening')),
  local_day date not null,
  duration integer not null check (duration between 1 and 60),
  regions text[] not null default '{}',
  exercise_ids text[] not null default '{}',
  completed_at timestamptz not null default now(),
  unique (user_id, session_type, local_day)
);
alter table public.mobility_sessions enable row level security;
drop policy if exists mobility_owner on public.mobility_sessions;
create policy mobility_owner on public.mobility_sessions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.mobility_sessions from anon;
grant select, insert, update, delete on public.mobility_sessions to authenticated;

create table if not exists public.exercise_reviewers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.exercise_reviewers enable row level security;
revoke all on public.exercise_reviewers from anon, authenticated;
create or replace function public.is_exercise_reviewer()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.exercise_reviewers where user_id = (select auth.uid())) $$;
revoke all on function public.is_exercise_reviewer() from public;
grant execute on function public.is_exercise_reviewer() to authenticated;

create table if not exists public.exercise_suggestions (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  description text check (char_length(description) <= 2000),
  demo_url text check (demo_url is null or (demo_url ~ '^https://' and char_length(demo_url) <= 1000)),
  category text not null check (char_length(category) between 1 and 80),
  reason text not null check (char_length(reason) between 2 and 1000),
  status text not null default 'pending' check (status in ('pending','approved','rejected','duplicate')),
  review_note text,
  review_checks text[] not null default '{}',
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.exercise_suggestions enable row level security;
drop policy if exists suggestion_read on public.exercise_suggestions;
create policy suggestion_read on public.exercise_suggestions for select to authenticated
  using (submitted_by = (select auth.uid()) or (select public.is_exercise_reviewer()));
drop policy if exists suggestion_insert on public.exercise_suggestions;
create policy suggestion_insert on public.exercise_suggestions for insert to authenticated
  with check (submitted_by = (select auth.uid()) and status = 'pending' and reviewed_by is null and reviewed_at is null and review_note is null);
revoke all on public.exercise_suggestions from anon, authenticated;
grant select on public.exercise_suggestions to authenticated;
grant insert (submitted_by, name, description, demo_url, category, reason) on public.exercise_suggestions to authenticated;
create or replace function public.review_exercise_suggestion(suggestion_id uuid, new_status text, note text, checks text[])
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_exercise_reviewer() then raise exception 'Reviewer access required'; end if;
  if new_status not in ('approved','rejected','duplicate') or new_status is null then raise exception 'Invalid status'; end if;
  if note is null or char_length(trim(note)) < 2 or char_length(note) > 2000 then raise exception 'Review note required'; end if;
  if new_status = 'approved' and (checks is null or not checks @> array[
    'Checked names and aliases','Assessed benefit and relevance','Verified technique and safety',
    'Recorded difficulty and equipment','Identified related variations'
  ]) then raise exception 'Complete the review checklist'; end if;
  update public.exercise_suggestions set status = new_status, review_note = note, review_checks = coalesce(checks, '{}'),
    reviewed_by = auth.uid(), reviewed_at = now() where id = suggestion_id and status = 'pending';
  if not found then raise exception 'Pending suggestion not found'; end if;
end $$;
revoke all on function public.review_exercise_suggestion(uuid,text,text,text[]) from public;
grant execute on function public.review_exercise_suggestion(uuid,text,text,text[]) to authenticated;

create table if not exists public.fitness_benchmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('single-leg-balance','ankle-knee-to-wall','chair-stands')),
  value numeric not null check (value > 0 and value <= 1000),
  side text not null check (side in ('left','right','both')),
  supported boolean not null default false,
  measured_at date not null
);
alter table public.fitness_benchmarks enable row level security;
drop policy if exists benchmark_owner on public.fitness_benchmarks;
create policy benchmark_owner on public.fitness_benchmarks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.fitness_benchmarks from anon;
grant select, insert, update, delete on public.fitness_benchmarks to authenticated;
