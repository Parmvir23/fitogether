# Training realm

The game layer derives progress from each member's existing workout history. It does not require a database migration or award separate points on the server.

- Strength quests award 50 XP, conditioning 45, mobility 35 and recovery 25. Older sessions receive a matching reward where their workout type can be identified, or 40 XP otherwise.
- Only the highest quest reward per local calendar day counts. Completing another quest that day can add the difference, but cannot multiply the daily reward.
- Level 2 starts at 100 XP. Each subsequent level requires 25 more XP than the previous one. Rank names change every three levels.
- Eight badges track completed days, strength, conditioning, mobility, recovery, consecutive days and optional movement logs.
- Rest whenever needed. Recovery sessions count toward the daily rhythm, and missing a day never removes earned XP or badges.

XP is motivational and calculated on the client from workout logs. It does not change training prescriptions or override the existing effort and discomfort rules.
