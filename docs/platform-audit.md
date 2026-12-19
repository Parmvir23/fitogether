# Fitogether audit and implementation plan

## Baseline audit

- React/Vite/TypeScript app; training.ts owns the movement list, fixed seven-day templates, equipment filtering and global stage. App.tsx handles Supabase and local storage, session drafts, navigation and progress. WorkoutSession guides movement completion. The catalog has about 45 entries and image sequences under public/exercises.
- The original planner adds the same warm-up to every session, truncates templates by item count rather than elapsed time, and advances a global stage from session effort alone. It does not record technique readiness, exercise preferences or separate stretch sessions. Its broad push/pull/shoulder/core patterns can conflate different objectives.
- Examples of gaps: vertical vs horizontal pulling and pushing, anti-rotation vs anti-extension, supported balance, dynamic hip work and clear static flexibility classification. A prone W raise is shoulder control, not an equivalent loaded row. Some image sequences show a different variation (e.g. calf raises on a step versus floor); written cues must identify that difference. Legacy domain.ts also contains unused older plan templates.
- Workout logs retain workout ID, completion time, effort, discomfort, exercise IDs and optional performance JSON. Private training profiles and preferences use the existing family membership keys as account storage identifiers; the individual/friend migration restricts raw reads to owners and exposes aggregate reports only. Existing records must remain readable.
- Existing tests include legacy family UI expectations and media checks; they do not cover exclusions, separate mobility sessions, or readiness. No lint script existed.

## Plan (in order)

1. Keep existing IDs, logs, account ownership and storage; enrich the canonical in-app catalog with pattern, objective, difficulty, instructions and linked alternatives. Archive rather than delete old IDs.
2. Apply user-specific exclusions and objective-preserving replacements to both templates and session swaps. Gate advanced and impact movements by explicit readiness; use recorded technique and effort to suggest progression, never advance solely by calendar.
3. Add independent morning/evening mobility sessions with warm-up, regional choices and timers. Store their completion separately so they do not count as strength work.
4. Add private favorites, restrictions and preferences; add a suggestion queue with server-enforced reviewer authorization. Approval does not insert unreviewed content into the planner.
5. Integrate library filters, details, dashboard shortcuts and progress. Add focused automated coverage and run type checking, build and existing suites. Review desktop and phone layouts.

## Evidence and interpretation

- [ACSM 2026 position stand](https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/) synthesizes resistance-training reviews in healthy adults. Regular resistance work and sufficiently challenging effort matter; precise selection, thresholds and templates here are product rules, not proven optimal prescriptions.
- [WHO guidelines](https://www.who.int/publications/i/item/9789240015128/) and [CDC older adult guidance](https://www.cdc.gov/physical-activity-basics/guidelines/older-adults.html) support aerobic, strengthening and balance work. The CDC older-adult page specifically addresses ages 65+, not everyone aged 55–60. Ability and preferences guide selection.
- [Cochrane falls review](https://www.cochrane.org/evidence/CD012424_exercise-preventing-falls-older-people-living-community) found benefit from balance and functional exercise in community-dwelling older people. This does not establish that any single move prevents falls.
- [Resistance training and range of motion review](https://pubmed.ncbi.nlm.nih.gov/36622555/) supports resistance training as one way to improve range of motion. [Static stretching meta-analysis](https://pubmed.ncbi.nlm.nih.gov/39614059/) supports flexibility gains; its pooled dosage findings are not individual targets.
- [Acute stretching review](https://pubmed.ncbi.nlm.nih.gov/26642915/) reports effects depend on duration and subsequent activity. Use gentle dynamic preparation before demanding activity and avoid prolonged static holds immediately before power work. [Mayo Clinic](https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/stretching/art-20047931) advises warming up before stretching and avoiding bouncing.
- [Push-up versus low-load bench trial](https://pubmed.ncbi.nlm.nih.gov/29541130/) involved a small group of young men; it supports scalable push-ups as an option, not equivalence for all populations or loads.
- [CDC adult guidance](https://www.cdc.gov/physical-activity-basics/guidelines/adults.html) recommends at least two strength days and 150 minutes of moderate aerobic activity weekly (or equivalent). Short app sessions need not meet the entire recommendation.

No timing superiority, guaranteed sleep improvement, injury prevention or biological age is inferred. Stop for concerning symptoms and seek qualified guidance. Exercise selection and progress gates are conservative design choices, not diagnosis or rehabilitation.

## Implemented scope

The catalog now includes additional core, balance, mobility, flexibility, coordination and optional power movements. It retains original IDs and adds linked variations. The planner checks personal exclusions, equipment, limitations, recent effort and readiness. When no suitable replacement exists, it omits the movement and explains the gap.

Morning and evening completion and optional benchmarks are stored separately from workout logs. The suggestion queue uses owner access and a reviewer-only RPC. Approval records a checklist and review note; a maintainer must still add a curated catalog record. The new migration is local until applied to Supabase.

The browser preview was exercised at desktop and phone widths, including guided workouts, mobility timers, returning to a workout and exercise guides. Cloud authorization requires a deployed Supabase project to verify end to end.
