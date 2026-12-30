begin;

alter table public.workout_logs
  add column if not exists execution jsonb
  check (execution is null or (
    jsonb_typeof(execution) = 'object' and
    coalesce(execution->>'version' = '1', false) and
    coalesce(jsonb_typeof(execution->'movements') = 'array', false) and
    coalesce(execution->'plan'->>'id' = workout_id, false) and
    (program_id is null or (execution->'plan'->>'programId') = program_id::text) and
    (execution->'plan'->>'programVersion') is not distinct from program_version::text
  ));

create unique index if not exists workout_logs_one_execution_per_session
  on public.workout_logs (created_by, family_id, member_key, workout_id)
  where execution is not null;

drop policy if exists "Members can log their own workouts" on public.workout_logs;
create policy "Members can log their own workouts" on public.workout_logs
  for insert to authenticated with check (
    created_by = (select auth.uid()) and
    (execution is null or (execution->'plan'->>'programId') is not distinct from program_id::text) and
    exists (
      select 1 from public.family_members fm
      where fm.family_id = workout_logs.family_id and fm.member_key = workout_logs.member_key
        and fm.account_id = (select auth.uid())
    ) and (
      program_id is null or exists (
        select 1 from public.training_programs p
        where p.id = workout_logs.program_id and p.family_id = workout_logs.family_id
          and p.member_key = workout_logs.member_key and p.program_version = workout_logs.program_version
      )
    )
  );

commit;
