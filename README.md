# Fitogether

A mobile friendly fitness dashboard with individual training plans, friends and reports, guided workouts, and independent morning and evening mobility sessions.

## Run locally

1. Run `npm install`.
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for cloud sign-in and sync. Without them, the app uses browser storage for local preview.
3. Run `npm run dev`.

## Database

Apply only the migrations that have not already been applied, in order, from `supabase/migrations`. The latest migration, `202612180002_mobility_suggestions.sql`, adds private mobility sessions, benchmarks and the suggestion review queue. See [Supabase setup](supabase/README.md).

Each person creates an individual account. Connect friends in Reports to share summary progress. Exercise preferences, workout details and mobility records are private to their owner in cloud mode.

## Quality checks

- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run build`

## Publishing

Deploy the `dist` directory to a static host such as Cloudflare Pages or Netlify. Set the two Supabase environment variables at build time and add the production URL to Supabase Auth's allowed redirect URLs. Apply pending migrations before deploying the new client.

## Design and evidence

See [platform audit and programming decisions](docs/platform-audit.md) and [training rationale](docs/training-rationale.md). Existing workout records remain readable; the planner uses the canonical catalog in `src/training.ts` and metadata in `src/exerciseDetails.ts`.
