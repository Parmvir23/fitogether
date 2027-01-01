# Training realm

The game layer derives progress from each member's existing workout history. It does not require a database migration or award separate points on the server.

- Strength quests award 50 XP, conditioning 45, mobility 35 and recovery 25. Older sessions receive a matching reward where their workout type can be identified, or 40 XP otherwise.
- Only the highest quest reward per local calendar day counts. Completing another quest that day can add the difference, but cannot multiply the daily reward.
- Level 2 starts at 100 XP. Each subsequent level requires 25 more XP than the previous one. Rank names change every three levels.
- Twenty-five badges track completed days, strength, conditioning, mobility, recovery, streaks, performance logging, movement variety and level. Tiers describe the criteria within each category. They are independent of how many users unlock a badge.
- Rest whenever needed. Recovery sessions count toward the daily rhythm, and missing a day never removes earned XP or badges.

XP is motivational and calculated on the client from workout logs. It does not change training prescriptions or override the existing effort and discomfort rules.

| Criterion | Common | Uncommon | Rare | Epic | Legendary |
| --- | --- | --- | --- | --- | --- |
| Distinct training days | 1 | 10 | 25 | 50 | 100 |
| Strength days | 1 | 3 | 5 | 10 | |
| Conditioning, mobility, or recovery days | 1 | 3 | 7 | | |
| Consecutive days | | 3 | 7 | 14 | |
| Sessions with logged performance | | 3 | 10 | | |
| Player level | | | 5 (550 XP, at least 11 days) | | |

Movement Atlas uses the neutral Milestone label. Its criterion measures breadth across 12 movements and does not specify a minimum number of days.
