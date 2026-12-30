# Supabase setup

Apply migrations in order to the existing project. Check `supabase migration list` before `supabase db push`, or run only unapplied files in the SQL Editor. Keep secrets and CLI state out of version control.

- `202612150001_family_fitness.sql`: original profiles and workout history.
- `202612170001_training_preferences.sql` and `202612170002_private_training_profiles.sql`: training preferences and private profile setup.
- `202612180001_individual_friends.sql`: individual accounts, friend connections and summary reports. Existing workout history is retained.
- `202612180002_mobility_suggestions.sql`: private mobility sessions and benchmarks, plus exercise suggestions and authorized review.
- `202612290001_training_programs.sql`: private per-profile program drafts and activation, plus nullable program version and workout kind metadata on future logs.
- `202612290002_mobility_routines.sql`: expands personal mobility history to all nine routines and adds optional session feedback.
- `202612290003_workout_execution.sql`: private per-set workout execution snapshots and duplicate completion protection.
- `202612290004_training_report_kinds.sql`: uses logged workout types in the private aggregate reports.
- `202612290005_adaptive_program_revisions.sql`: owner-only, atomic publication and undo of future program revisions.
- `202612290006_program_activation_history.sql`: records first publication time for accurate private adherence reporting.


Deploy the matching client after applying pending migrations. New users create individual profiles and connect through Reports.

## Exercise reviewers

The queue is private to each submitter and authorized reviewers. In the Supabase SQL Editor, an administrator can grant review access using the reviewer's Auth user UUID:

```sql
insert into public.exercise_reviewers (user_id)
values ('REPLACE_WITH_AUTH_USER_UUID')
on conflict do nothing;
```

Remove the row to revoke access. Only the reviewer RPC can change a suggestion's status. Approval requires a checklist and note; it does not add an exercise to the planner. A maintainer must still curate the canonical record, relationships and demonstration in the app and review it before release. Review access is not granted through the client.
