-- Capture when a program was first published so adherence can use the plan
-- in force at the time. Do not infer activation dates for existing rows.
create or replace function public.stamp_training_program_activation()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'active' then
    if tg_op = 'INSERT' or old.status <> 'active' then
      new.program := jsonb_set(new.program, '{activatedAt}', to_jsonb(statement_timestamp()));
    end if;
  elsif new.status = 'draft' then
    new.program := new.program - 'activatedAt';
  end if;
  return new;
end $$;

revoke all on function public.stamp_training_program_activation() from public, anon, authenticated;
drop trigger if exists training_program_activation_history on public.training_programs;
create trigger training_program_activation_history
before insert or update of status on public.training_programs
for each row execute function public.stamp_training_program_activation();
