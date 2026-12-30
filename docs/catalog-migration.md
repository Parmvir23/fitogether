# Home library preflight

Before replacement the file-based catalog contained 781 records, 92 local guides and 84 planner movements. The verified project archive contains 1,460 entries including the source catalog, curation, scripts, static assets, schema migrations and dependency manifests. No database table stores the source catalog. No remote database reset, family, authentication or history change is involved.

The weekly planner, mobility routines, plan cards, swaps, saved preferences, session drafts, logging and progression references use stable local IDs. Preserve in-scope IDs and remove the eight movements that require a pull-up bar, jump rope, cable station or cardio machine from new selections. Keep history readable by ID. Existing local accessibility variations such as supported balance and easy walking need their own guides.

| Measure | Initial estimate |
|---|---:|
| Open Exercise Illustrations | 221 of 415 |
| TalktoFit | 269 of 682 |
| Candidate overlaps pending pose review | 95 |
| Unique upstream movements | 395 |
| Local supported variations without a direct upstream match | 14 |
| Static CC0 coverage | 221 exercises, 11,112,168 bytes |
| Interactive coverage | 269 pairs |
| Static TalktoFit renders | up to 538 WebPs, around 6 MB |
| Shared models, props and animations | at most the existing 113.16 MB |

Only simple benches are included. Adjustable and incline setups, commercial equipment and unresolved prop combinations are excluded. An identical slug is insufficient evidence of a match. Reconcile actual positions, load, support, posture and side before release. Final figures are in [the generated inventory](catalog-migration.json).
