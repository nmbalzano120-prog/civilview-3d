# Corpus builder: NYSDOT standard sheets (2026-12-03)

Agent: corpus-builder. Worktree reset to `3b41bee`. Nothing committed or pushed. The five PDFs were read where they are, in the main checkout's `fixtures/nysdot/`. None was copied, and none is in git.

## Findings
- **Flags on notes, bar list and legend views never reach the scene.** `convert.ts` draws only section, plan and elevation views. The checklist shows a flag only through the callouts that link to it. So a flag written on a non-geometric view, such as "haunch table is blank", is not shown in place. I put every flag on a geometric view, and `tests/nysdot.test.ts` now checks that every flag in these models appears in the scene. Proposal: either draw flags from non-geometric views (beside the model) or reject them in the IR. `test1-st26.json`'s notes view has the same problem (flag `note2`).
- **The IR has no way to state a limit (MIN./MAX.) as distinct from a size.** BD-EE2's `5'-0" (MAX.)` has oblique witness lines, and the excavation face drawn there is about 2'-8" deep. If it were a dimension string, the checks would report a mismatch that isn't really a sheet error. So it is a flagged callout and not a dimension. The other MIN. values (`3'-0"`, `4'-0"`, `1'-0"`, `3½"`, `1½"`) are drawn at their limit. Proposal: a `limit: 'min' | 'max'` on dimension strings, checked as an inequality.
- **Blank dimension strings are now in a golden model** (BD-AB6: labels `""`, values scaled). The checks accept them, because `parseDimensionLabel('')` is null. Nothing in the app currently shows a blank label as a placeholder. Only the flag does.
- **No sheet inconsistencies were found.** 606-13 closes on its own numbers (3'-6" × 4/21 = 8", and 8" + 8" = 1'-4"). Every model passes every check with no warnings expected. Two things only look inconsistent. BD-AB6 notes give 3" footing cover "unless otherwise noted", and the section notes 2" from the bars to the pile tops. On BD-SS8 the top cover is drawn at about 6" against `3½" (MIN.)`, which a minimum allows.

## What I ran
- `pdftoppm -r 40…600` and `pdftotext -layout/-raw` on all five sets to choose details and read the values.
- `python3 -I tests/fixtures/gen_nysdot.py`: writes 5 models, and a re-run reproduces them byte for byte.
- `npm run check`: green (tsc, 23 files / 380 tests, build).

## Models added (all UNVERIFIED, out of the score)
| Model | Sheet, page | Detail | Type | Exercises |
|---|---|---|---|---|
| 606-13-precast-barrier | 606-13 p.1 | Precast half-section barrier section + bar list | Standard sheet | 4:21 slope, chamfered dimensioned corners, first barList view, variable length L |
| bd-ee2-section-aa | BD-EE2 p.2 (+ BD-EE1 legend) | Section A-A, no existing abutment | Earthwork (new) | Payment lines, 1:1.5 layback, 0" offset, hatch-only fills via legend view, MIN./MAX. |
| bd-pr9-column-bb | BD-PR9 p.9 | Section B-B round column | Standard sheet | Full circle, placeholder diameter, sizeless spiral and bar ring, blank concrete table |
| bd-ss8-girder-haunch | BD-SS8 p.8 | Reinforced girder haunch detail + haunch table | Standard sheet | Broken cross-sloped slab, "A" placeholder, all-blank table |
| bd-ab6-abutment-section | BD-AB6 p.6 | Abutment section (pile foundation) | Standard sheet | Blank dimension strings, "EL." levels, X:1 batter, INDICATE BAR(S), placements |

What could not be settled from the sheets is listed in `tests/fixtures/README.md` (nysdot section).

## What I changed
- `tests/fixtures/gen_nysdot.py` and `tests/fixtures/nysdot/*.json`: the five models.
- `tests/nysdot.test.ts`: clean checks, every flag drawn, every placeholder flagged, and one test per model.
- `tests/fixtures/README.md`: the nysdot section, marked unverified.
- `docs/reports/SCOREBOARD.md`: unverified counts, plus a new Earthwork row.

## Left for the user
- Check each model against its sheet in the app before it counts toward the score.
- Decide on the two proposals: flags on non-geometric views, and MIN./MAX. as limits.
- Still missing: MPT, utilities, drainage, and scans or photos (all have 0 sheets). Within standard sheets there is still no plan or elevation. BD-EE has more earthwork details (pier section BD-EE3, stream protection BD-EE5) for later batches.
