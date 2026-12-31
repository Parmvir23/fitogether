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

- `202612290007_invite_only_accounts.sql` adds optional owner-only gender, an admin registry, and an invite requirement for newly created profiles. Existing memberships and training data are retained.

- `202612300001_account_management.sql` adds the admin-only account roster, invitation revocation, and authorization for account suspension and restoration.

## Local development

Start Supabase locally with `npx supabase start`, or use the native runtime when Docker is unavailable:

```sh
SUPABASE_EXPERIMENTAL_STACK_ENABLED=1 npx supabase stack start --runtime native
SUPABASE_EXPERIMENTAL_STACK_ENABLED=1 npx supabase migration up
```

Studio runs on `127.0.0.1:54323` and Mailpit runs on `127.0.0.1:54324`. The local PostgreSQL listener is `127.0.0.1:54322`. If the Supabase VS Code extension connects to Studio but cannot display the local tables, use SQLTools with its PostgreSQL driver and the local DB URL reported by Supabase. Keep connection credentials outside version control.

## Invite-only account release

For a fresh local or staging database, create one confirmed test Auth user through the operator dashboard. Use the SQL Editor to provision its individual membership and grant admin access. Run this bootstrap only for the first test operator.

```sql
do $$
declare
  operator_id uuid := 'REPLACE_WITH_TEST_OPERATOR_AUTH_USER_UUID';
  profile_id uuid;
begin
  if not exists (select 1 from auth.users where id = operator_id and email_confirmed_at is not null)
    or exists (select 1 from public.family_members where account_id = operator_id) then
    raise exception 'A confirmed Auth test user without a membership is required';
  end if;
  insert into public.families (name, created_by)
    values ('Test operator', operator_id) returning id into profile_id;
  insert into public.family_members (family_id, member_key, display_name, relation, account_id)
    values (profile_id, 'you', 'Test operator', 'Individual', operator_id);
  insert into public.fitogether_account_admins (user_id) values (operator_id);
end $$;
```

For the local Edge Function, set `FITOGETHER_APP_URL=http://127.0.0.1:5173/` in a local env file and pass it to `supabase functions serve invite-family-member --env-file /path/to/local.env`. Use the local API URL and public key in the frontend and open the local Supabase mail catcher to check delivery. For hosted staging, use the staging app URL and SMTP configuration.


Test with local Supabase or a separate staging project before approval. This repo configures the local Auth templates and password policy. Hosted Auth configuration is separate.

1. Review the pending migration list and back up the production database. Record the current Pages release and Auth settings. Check for Auth users who signed up under the old flow without completing a profile. Review those cases with the operator before switching to invite-only.
2. After approval, apply pending migrations in order. Grant account invitation access only to a verified existing operator by their Auth user UUID using the SQL Editor. Keep the UUID lookup in the dashboard.

   ```sql
   insert into public.fitogether_account_admins (user_id)
   values ('REPLACE_WITH_VERIFIED_AUTH_USER_UUID')
   on conflict do nothing;
   ```

3. In hosted Supabase Auth, disable public signups and anonymous sign-ins. Keep Email sign-in enabled, set a 12-character minimum for new passwords, and keep the email OTP lifetime at 3,600 seconds to match the invitation delivery window. Set Site URL to `https://fitogether.vercel.app/` and add that exact URL to the redirect allowlist. Keep existing redirects that are still in use. Configure custom SMTP for family recipients and disable email link tracking. [Supabase Auth email templates](https://supabase.com/docs/guides/auth/auth-email-templates) and [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
4. Once SMTP is configured, copy the [invite](templates/invite.html) and [recovery](templates/recovery.html) templates into the corresponding hosted Auth email templates. The client accepts the standard Supabase invitation and recovery redirects. With the custom templates, the client verifies each link when the user presses Continue. Set the Edge Function secret `FITOGETHER_APP_URL` to the same exact URL. Deploy `invite-family-member` from the reviewed revision. The function config disables the legacy gateway JWT check because the function validates the caller with Supabase Auth and checks the protected database admin registry on each request. Supabase’s runtime service-role key stays inside the function. Set Vercel Production variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` with the browser-safe Supabase project URL and `sb_publishable_` key. [Supabase Edge Function auth](https://supabase.com/docs/guides/functions/auth)
5. Release the matching client and check the account flow below. In Admin, the approved operator can invite family members and manage pending invitations and account access. Suspending an account blocks new sign-ins. A previously issued access token can remain usable until it expires. Use Reports separately for friend requests and shared progress. If delivery is uncertain, a pending attempt can be retried after its one-hour window. An invitee who already verified the link can use Forgot password to resume access.

### Acceptance checks

- Fresh desktop and phone browsers see sign-in. A missing build configuration shows an account-service error. An existing account opens its own profile on refresh.
- With two distinct test accounts and a real staging mailbox, check invite delivery, password setup, password reset and sign-in with the new password. Reject expired links, public signup, direct invitation attempts by ordinary users, and profile creation without a valid account invitation. The ordinary user has no invite control in Settings.
- Save different gender values in each account, check after reload, and verify cross-account queries cannot read them. Connect the accounts using an opt-in friend code and confirm only the existing summary fields appear.
- On phone and desktop, save Monday–Friday, Starting or returning, 30 minutes and bodyweight only. Reload and verify five strength days and two recovery days. Confirm unsupported splits display the requirement instead of filling the week with Rest.
- The lightweight account browser check uses local intercepted Supabase responses. Run it with the two Vite servers below and a separate terminal for the script. It complements a real Supabase/SMTP staging check.

  ```sh
  VITE_SUPABASE_URL=https://fitogether.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_browser_fixture VITE_BASE_PATH=/fitogether/ npm run dev -- --port 5195
  VITE_SUPABASE_URL='' VITE_SUPABASE_PUBLISHABLE_KEY='' npm run dev -- --port 5197
  npx playwright install webkit
  FITOGETHER_TEST_WEBKIT=1 node scripts/check-account-flow.mjs
  ```

### Rollback

Restore the previous Pages artifact if the client must be rolled back. Keep the additive columns and tables so existing and newly onboarded accounts retain their data. Pause invitations by removing the operator’s admin registry row and keep public signup disabled. The older client cannot finish the new email links, so coordinate any pending invite or recovery requests before the rollback and reissue them once the matching client is back. Do not drop the gender column or restore public enrollment as part of a client rollback.

## Exercise reviewers

The queue is private to each submitter and authorized reviewers. In the Supabase SQL Editor, an administrator can grant review access using the reviewer's Auth user UUID:

```sql
insert into public.exercise_reviewers (user_id)
values ('REPLACE_WITH_AUTH_USER_UUID')
on conflict do nothing;
```

Remove the row to revoke access. Only the reviewer RPC can change a suggestion's status. Approval requires a checklist and note; it does not add an exercise to the planner. A maintainer must still curate the canonical record, relationships and demonstration in the app and review it before release. Review access is not granted through the client.
