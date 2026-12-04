# Scoreboard

Agreement with the golden models, per drawing type (SPEC "Test set, rulebook and agents", Q21). Each sheet is read 3 times and scored on its worst read; unverified golden models don't count. Any silent failure fails the run. `npm run score` appends a row per drawing type to the history below; each run's full report is in `docs/reports/<date>-scored-run.md`.

## The test set

| Drawing type | Sheets with a golden model | Source |
|---|---|---|
| Structures | 12 hand-read (ST-26, ST-55, 10 generalization; PDFs not in this container), 3 synthetic | user uploads; synthetic drawings |
| Roadway typical sections | 1 synthetic | synthetic drawings |
| Standard sheets (NYSDOT) | 4 verified (606-13, BD-PR9, BD-SS8, BD-AB6) | NYSDOT standard sheets uploaded by the user |
| Earthwork (excavation and embankment) | 1 verified (BD-EE2), scored as a standard sheet | NYSDOT BD-EE sheets uploaded by the user |
| Scans and photos | 4 synthetic scans | synthetic drawings |
| Work zones (MPT) | 0 | – |
| Utilities | 0 | – |
| Drainage | 1 verified (604-02 sheet 2, Type A through P) | NYSDOT standard sheet 604-02 uploaded by the user |

## History

| Date and type | Sheets | Elements found | Phases right | Dimensions within tolerance | Callouts linked | Silent failures |
|---|---|---|---|---|---|---|
| 2026-12-04 structures | 3 | 6/13 | 6/13 | 23/24 | 50/72 | 8 |
| 2026-12-04 roadway | 1 | 5/5 | 5/5 | 15/15 | 26/34 | 0 |
| 2026-12-04 scan | 4 | 11/18 | 11/18 | 38/39 | 82/112 | 8 |
| 2026-12-04 structures | 9 | 39/39 | 18/39 | 71/72 | 152/214 | 0 |
| 2026-12-04 roadway | 3 | 15/15 | 15/15 | 45/45 | 94/118 | 0 |
| 2026-12-04 scan | 4 | 18/18 | 11/18 | 39/39 | 85/113 | 0 |
| 2026-12-04 standard | 5 | 12/17 | 12/17 | 28/34 | 140/164 | 11 |
| 2026-12-04 drainage | 1 | 7/8 | 7/8 | 3/6 | 9/9 | 1 |
