# Fitogether

A mobile friendly fitness dashboard with individual training plans, friends and reports, guided workouts, and independent morning and evening mobility sessions.

## Run locally

1. Run `npm install`.
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for cloud sign-in and sync. Use a project’s publishable browser key.
3. Run `npm run dev`. For a browser-storage-only development preview, use
   `VITE_SUPABASE_URL='' VITE_SUPABASE_PUBLISHABLE_KEY='' VITE_FITOGETHER_LOCAL_PREVIEW=true npm run dev`.

## Database

Apply only the pending migrations in order. See [Supabase setup](supabase/README.md) for the invite-only account rollout and rollback.

An authorized admin invites each person to create an individual account. Connect friends in Reports to share summary progress. Profile details, exercise preferences and detailed training records stay private to their owner.

## Quality checks

- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run build`

## Publishing

Fitogether uses the linked Vercel Vite project at `https://fitogether.vercel.app/`. Set the two `VITE_SUPABASE_*` production variables before building. Apply pending Supabase migrations and configure the account emails for that URL before promoting a deployment.

## Design and evidence

See [platform audit and programming decisions](docs/platform-audit.md) and [training rationale](docs/training-rationale.md). Existing workout records remain readable; the planner uses the canonical catalog in `src/training.ts` and metadata in `src/exerciseDetails.ts`.
