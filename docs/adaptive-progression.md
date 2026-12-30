# Adaptive training review

Fitogether evaluates a private workout execution, never a badge, streak or calendar checkmark. Reviews are deterministic for the same program, settings, time and history. They collect suggestions for the user to approve; finishing a workout never changes the program.

## Evidence and decisions

- Progress requires two comparable sessions on separate days for the current program version. Starting, healthy-aging and conservative profiles require three. The lookback is 35 days. All prescribed sets and both sides, where applicable, must be recorded. The review checks the lower result on each side and the minimum across sets.
- The app requires explicit no-symptom and control feedback, plus reps in reserve or effort for each set. The default threshold is at least two reps in reserve or effort no higher than 6/10. Starting and healthy-aging profiles use at least three reps in reserve or effort no higher than 5/10. When both are entered, both must pass. These are conservative product rules, not validated readiness cutoffs.
- Repeat the current dose after missing or incomplete scheduled work. Repeated high effort or three comparable declines can prompt a reduction. Reported pain or discomfort prompts review and blocks increases for the affected movement. An unlocalized pain report applies to the session. The app does not prescribe exercise to treat symptoms.
- A substituted set is never counted as performance on the original exercise. An explicitly linked, eligible substitution can be proposed for approval.
- Identical scheduled workouts count once. One review applies at most one adjustment to an exercise's matching prescription. Approved changes never increase volume to compensate for a missed workout.

| Movement | Rule |
| --- | --- |
| External weight | Build toward the top of the rep range at the same weight. At the top, consider the next listed load, at most 10% higher, or 5% for starting/conservative profiles. Return to the lower end of the original range when a load increase follows raised rep targets. |
| Bands | Build toward the top of the range, then use the next band in the user's saved order when the actual band matches. Band labels and their order come from the user. |
| Bodyweight | Increase reps in small steps. Consider a verified harder variation only when the measurement and resistance family remain comparable and prerequisites are satisfied. |
| Holds and carries | Add small amounts of time or distance while keeping the same resistance. Consistently logged carry distance can be adopted at the same observed load. Mixed units and unverified load increments do not support increases. |
| Balance | Keep support by default. A demanding step-down can be revised to explicit rail support. Offer a harder variation only when the catalog has an eligible reviewed relationship. |
| Mobility | Offer a comfortable range and control cue at the same dose. Standalone mobility sessions currently lack comparable per-set range data, so the review uses completed workout movements only. |
| Conditioning | Extend the work interval in small steps while preserving rounds, easy interval length and effort intent. The app does not raise interval intensity or frequency automatically. |

This follows the general principle of repeated successful work before small load increases and the evidence that effort near failure is not required for strength. The thresholds here translate that evidence into cautious, inspectable rules. [ACSM progression models](https://pubmed.ncbi.nlm.nih.gov/19204579/) · [ACSM 2026 position stand](https://pubmed.ncbi.nlm.nih.gov/41843416/) · [Proximity-to-failure meta-regression](https://pubmed.ncbi.nlm.nih.gov/38970765/)

## Versioning and recovery

The user can keep a prescription, decline a proposal, select a proposed variation or dose, or manually reduce one set. Reductions can be applied as a lighter training week and stay in effect until another review or regeneration changes them. The review previews each session against the time budget before confirming.

An approval creates a versioned snapshot effective on the next Monday in the user's time zone. Earlier dates resolve through the parent snapshot. Completed workouts still carry their original IDs and prescriptions. Until the new version takes effect, undo publishes a new snapshot of the previous plan. The database checks ownership and compares the requested parent with the current active row while holding a lock. Retrying the same revision is idempotent. New evidence is required after activation of a revised prescription.

Review details and progression settings are private. Today, Workouts, Progress and Reports link to the same review for the signed-in user. Friends still see the existing aggregate reports.
