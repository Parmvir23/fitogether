# Phase 2.5 training integration audit

## Results

| Journey | Evidence |
| --- | --- |
| Profile and split | Playwright configured experience, primary goal, equipment, duration, weekdays and a split through Settings for two profiles. |
| Generate, preview and activate | Both profiles generated drafts, navigated the four-week preview and activated different programs. |
| Today, Workouts and Calendar | The same Tuesday session matched across the three surfaces. Calendar stopped marking an earlier week before the program began. |
| Execute and review | The browser opened a static exercise guide and ran the TalktoFit 3D player. It logged weighted reps, bodyweight reps and a timed set, skipped unperformed sets, and checked completed history. |
| Save and resume | A paused rest timer and entered sets survived refresh. Two finish clicks produced one workout record. |
| Mobility | Both profiles completed an independent routine and retained it after refresh. |
| Account isolation | Disposable PostgreSQL fixtures used two authenticated role/UID combinations, each with its own active program, workout and mobility row. Cross-account reads, foreign program attachment/activation and completed workout updates were denied. |

Training generation covered 315 combinations of primary goal, experience, equipment and weekday/split choices. The engine generated 187 valid programs and refused 128 infeasible combinations with an explanation. This is a fixture matrix, rather than an estimate of the percentage of real users who can generate a program.

## Defects corrected

- Calendar previously reused the current week's workouts for every date in the month. It now resolves each date against the saved program, including the next week on Today. Unavailable active plans no longer silently switch to an unactivated preview.
- Workout XP and badges used fixed weekday rules. Actual recorded kinds now take priority in the app and aggregate report. Weekday inference remains for older rows with no recorded kind, and per-set entries count toward logging achievements.
- The obsolete fixed-week generator ran only to produce empty fallback cards and was still used by tests. A single program engine now drives generation and exercise eligibility checks. Reviewed preferred substitutions feed into equipment-compatible options. The old advanced toggles were removed from Settings because the current engine did not consume them.
- A changed catalog entry could make a stored active program disappear during loading. The saved program is retained for review and checked against current eligibility, preferences and time budgets. Previously activated program snapshots cannot be overwritten by the local draft store.
- The sign-in listener could redo membership loading on token events and interrupt an in-progress session. It now keeps the mounted profile during token refresh, ignores stale profile reads after account changes and offers a retry on a membership lookup error.

## Reproduce

Run the normal checks with `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. For browser coverage, start a local preview with `VITE_SUPABASE_URL='' VITE_SUPABASE_PUBLISHABLE_KEY='' VITE_FITOGETHER_LOCAL_PREVIEW=true npm run dev -- --port 5189`, then run `node scripts/check-training-flow.mjs`. The script uses isolated Chromium contexts at 390 px and 1440 px and exercises the existing UI. Production files and accounts are untouched.

## Release gate

The linked Supabase project reported migration history through `202612290001`. The hosted schema did not have mobility feedback or workout execution columns at audit time. Apply the locally verified `202612290002`, `202612290003` and `202612290004` migrations with the matching frontend and run a two-account hosted acceptance check. The local SQL tests verify the real policies with test authenticated roles and the browser flow uses local profiles, so the combination does not substitute for a hosted GoTrue/PostgREST check.

Phase 3 can be designed against the locally verified logging contract. Production rollout remains gated on that hosted test. The production build succeeds with the existing JavaScript chunk size warning.
