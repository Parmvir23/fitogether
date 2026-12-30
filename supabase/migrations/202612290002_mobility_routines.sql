begin;
alter table public.mobility_sessions
  drop constraint if exists mobility_sessions_session_type_check,
  add constraint mobility_sessions_session_type_check check (
    session_type in ('morning', 'evening', 'full', 'hips', 'spine', 'ankles', 'wrists', 'core', 'balance')
  ),
  add column if not exists feedback text check (feedback in ('easy', 'comfortable', 'challenging'));
commit;
