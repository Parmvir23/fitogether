# Exercise catalog audit

The generated catalog contains 403 canonical records. Full counts and record mappings are in [catalog-migration.json](catalog-migration.json).

| Coverage | Records |
| --- | ---: |
| Open Exercise Illustrations WebP sequences | 221 (415 frames) |
| TalktoFit interactive 3D exercises | 269 |
| Both illustration and 3D | 101 |
| 3D-only exercises with local preview frames | 168 of 168 |
| Fitogether records with authored guidance | 101 |
| Approved for workout generation | 60 |

All 60 workout-approved records have reviewed guidance, equipment and muscle targets, a movement pattern, difficulty, tracking type and source metadata. Twenty-four Fitogether guides remain outside generated workouts: 16 lack recorded difficulty and 8 were not selected for the workout pool. Source fields remain unknown when the approved providers do not supply them. Across the full catalog, missing metadata counts are 162 movement patterns, 182 difficulty values, 182 impact values and 319 tracking types. These imported records remain browseable; none of these gaps are filled with guesses.

The exercise catalog is stored in the app repository, not in a Supabase table. Supabase workout logs retain their exercise IDs; the library refresh does not reset authentication, profiles, friendships, preferences, or history. The existing workout references were checked against the eligible catalog, including equipment-specific swaps.

Open Exercise Illustrations assets retain their CC0 license. TalktoFit assets retain MIT notices, including the separate MIT notice required for gym3d equipment meshes. The old hasaneyldrm dataset and its visual media are absent from the tracked project files.
