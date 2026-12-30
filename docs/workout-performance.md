# Workout performance logging

## Record structure

Completed workouts still use `public.workout_logs`. The additive `execution` JSONB column holds version 1 of the per-set format. Rows with the older `performance` exercise summaries remain readable. New results use the per-set format as their source of truth.

- The execution snapshot contains the original workout ID, program ID/version, title, movement prescriptions, and the per-movement exercise actually performed. Substitution keeps the original exercise and prescription. The snapshot remains attached to the completed workout if a program changes.
- Each movement records the working target, side requirements, rest estimate and whether the user reviewed it. Each set has a stable slot, a prescribed/added flag, and a status of pending, completed, skipped or removed. Removing a prescribed set retains its slot and status for later interpretation.
- Actual results store one amount or separate left/right amounts, in reps, seconds, or carry steps/metres. The resistance mode distinguishes bodyweight, external weight, bands and assistance. Weights store the amount per implement and the selected lb/kg unit. A band is recorded as a user-entered identifier or tension.
- Set feedback is optional and stores effort on a 1–10 scale, reps in reserve, movement control, and sensation. Session feedback separately stores optional effort and sensation. Sensation distinguishes no symptoms, discomfort and pain. A missing value means unreported.
- Minimum target achievement is calculated separately from set completion. A valid below-target set can be completed. When the original amount or comparable unit is unavailable, the target is unscored. Resistance targets without a numeric load stay in the prescription text.

## Session lifecycle and access

The player writes draft set entries, view position and rest timer state to the current browser after each change. The cloud draft key includes the authenticated account, family and member IDs. Drafts resume through Workouts and retain the original program snapshot. Drafts are device-local. Older aggregate drafts are left in their previous storage format and are not promoted into per-set evidence.

A workout can be saved after the user reviews all movements and completes at least one valid set. The stable draft UUID becomes the row ID. A partial unique index also allows only one per-set completion for a given creator, family, member and scheduled workout ID. The save path checks existing history, handles concurrent duplicate insert responses by reading the original record, and emits gamification rewards only when it creates a new row. Legacy rows remain in place without a uniqueness backfill.

RLS permits workout reads by the creator and checks the signed-in member and program ownership/version on writes. The client has no history update grant. Friends' reports use their existing aggregate projection. Device-local storage is scoped to the user in the app and remains accessible to someone with direct access to the same browser profile.

## Phase 3 integration

`workoutPerformance.ts` exposes set validation, completed sets, target achievement, comparable prior work and a conservative readiness check. Comparable history uses the same canonical exercise, side model and target unit. Legacy summaries still appear for reference.

Readiness requires an explicit symptom-free session and explicit controlled, symptom-free set performance, sufficient effort feedback, all prescribed sets completed at the minimum target, and compatible resistance. Incomplete sets, edited-out prescribed sets, substitutions, missing feedback, and legacy totals cannot establish readiness for the original movement. The engine still owns existing stage and eligibility rules. No adaptive progression policy or program rewrite was added.

Database references: [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) and [PostgreSQL partial indexes](https://www.postgresql.org/docs/current/indexes-partial.html).
