# Reply fuzzer, 2026-12-03

## What ran

`tests/fuzz.test.ts` takes 14 seeds: the three acceptance golden models (`test1-st26`, `test2-gutter-section`, `test2-st55`), the ten generalization golden models, and the real ST-32 reply. Golden models are wrapped as `{"model": …}`. The suite breaks each seed with 19 mutation kinds and runs every mutated reply through the app's path: `parseFaithfulExtraction` → `evaluateFaithful` → `buildChecklist`. Every mutation is seeded (mulberry32 keyed on kind + seed name), so it is deterministic.

A mutation is **caught** when the reply is rejected, or when something new names the mutated item. "Something new" means a warning (keyed by code and ids), a flag (by ref or by the item's name), or a checklist problem (by the quoted callout or the ids listed at its end) that the unmutated seed does not have. A **knock-on** is something new that names a different item, such as an elevation shown apart because its plan was emptied. Knock-ons count as **silent**, because the mutated item itself is never reported.

Kinds that cannot apply to a seed (no arcs, no levels, no element drawn in two views, no sized bar) are recorded as n/a.

`npm run check`: green. tsc passes, Vitest runs 20 files and 348 tests (11 of them are the `it.fails` known silent failures), and the build passes.

## Results (silent first)

Counts are seeds, out of the seeds the kind applies to.

| Mutation kind | Caught | Silent (incl. knock-on) | n/a | Silent seeds |
|---|---|---|---|---|
| Element's phase swapped | 0 | **14** | 0 | all |
| Feet and inches mixed up (label: `1'-6"` → `1"-6'`, value kept) | 0 | **14** | 0 | all |
| Empty view (geometric view with nothing in it) | 0 | **14** (6 knock-on) | 0 | all |
| Callout's link pointing at the wrong (existing) id | 0 | **13** | 1 | all but st32-transverse (n/a) |
| Element duplicated (same id, same view) | 9 | **5** | 0 | st21, st23, st24, st25, test2-st55 |
| Arc's midpoint flipped | 0 | **2** | 12 | test2-gutter-section, test2-st55 |
| Level moved 2'-0" | 0 | **2** | 12 | st21, test1-st26 |
| Element deleted | 12 | **2** (1 knock-on) | 0 | st23 (pier-cap), st32-transverse (g12) |
| Dimension value changed (value, label and witness points agree; the string no longer adds up) | 12 | **2** | 0 | test1-st26 (ex-seat), st32-reply-1 (t2) |
| Witness point moved onto the dimension line | 13 | **1** | 0 | st32-reply-1 (t4) |
| Two views disagree on a shared width | 6 | **1** | 7 | test2-st55 (stone-curb) |
| Feet and inches mixed up (value ×12) | 14 | 0 | 0 | |
| Callout's link dangling | 14 | 0 | 0 | |
| Anchor naming nothing | 14 | 0 | 0 | |
| Two views disagree on a shared height | 1 | 0 | 13 | |
| Bar size dropped | 3 | 0 | 11 | |
| Cut off mid-reply | 14 rejected | 0 | 0 | |
| Invalid JSON (a structural comma removed) | 14 rejected | 0 | 0 | |
| Missing model (misspelt, or sent bare) | 14 rejected | 0 | 0 | |
| Wrong types | 14 rejected | 0 | 0 | |

Every broken reply is rejected. 11 of the 15 subtle kinds have at least one silent seed.

## Silent failures: smallest reproduction and what could catch them

1. **Phase swapped**, for example st32-transverse `g14` "Existing girder G14" changed from existing to new, or st51 `barrier` changed from new to existing. Nothing checks a phase, and checklist rows (`src/faithful/checklist.ts`) don't show it. Q21 counts a wrong phase as a miss against the golden model, but in the live app nothing catches it. **Could catch:** a rule that the phase agrees with the element's own name ("Existing …", "Proposed …", "Temporary …") and with legend callouts (ITEM 580.01 REMOVAL…), plus showing the phase in each checklist row. The second part touches Q13 (the checklist), so it is a proposal.
2. **Label says feet where it means inches**, for example st57 `leg` label `6"` → `6'` with value 0.5 kept. No check reads labels; `checkDimension` (`src/faithful/checks.ts:76-89`) compares values with geometry only. **Could catch:** a new check that parses each label (the inverse of `fmtFtIn`) and compares it with its value. Labels such as `H` or `1'-6" EMB. (TYP. FOR ABUTMENT)` would need to be skipped or partly parsed.
3. **Empty view**, for example st51: section `typ` with every array cleared. The scene comes out empty and nothing is said. An emptied plan (st21, st24, st48) only shows as "ELEVATION … shown apart: no plan before it has a line …", which names the elevation, not the empty plan. **Could catch:** a new check, "a section, plan or elevation with nothing in it", with ids `[view.id]`.
4. **Callout linked to the wrong existing item**, for example st51 callout `3'-6"` linked to `base` instead of `h`, or test2-gutter-section "BEDDING MATERIAL ITEM 620.0801" linked to `stone-fill`. The checklist only checks that a linked id exists and that "modeled" links reach an element (`src/faithful/checklist.ts:46-48`). **Could catch:** in the checklist, a dimension callout's text should match the linked dimension's labels, and a bar callout should name the bar's mark. Element links would need fuzzy name matching, so leave them out at first.
5. **Element duplicated in a plan or elevation**, for example st24 `ped` pushed twice into `plan`. Overlap is checked only in sections (`src/faithful/checks.ts:110`, a settled build decision from ST-21), and nothing checks that ids are unique. The settled overlap rule can stay. **Could catch:** a new check that ids are unique within a view.
6. **Arc flipped**: test2-gutter-section `stone-fill`, arc from vertex 1 reflected across its chord, so the sag becomes a crown. No dimension measures the rise, and the flipped arc overlaps nothing. **Could catch:** a dimension on the arc's rise (prompt or rulebook), or a thickness check between stacked elements (the bedding is 1'-0" MIN. under the fill).
7. **Level moved**: test1-st26 `lv-seat` "EL. 197.10" moved up 2'-0". `addLevels` (`src/faithful/convert.ts:197`) only draws levels. **Could catch:** a new check that the difference between two levels' labels equals the difference in their v, and that a level sits on an outline or line.
8. **Element deleted with no callout linking it**: st23 `pier-cap` deleted from `elev`. Its own flag disappears with it, so there is nothing new to notice. In st32-transverse `g12` only the girder dimension goes `dimOffOutline` (knock-on). **Could catch:** a checklist problem for every element that no callout links, so a deletion shows up as a callout linking to nothing.
9. **Consistent wrong dimension value**: test1-st26 `ex-seat` segment 0 +3" with its value, label and later witness points all moved together. There is no overall, and the moved point still lands on an outline. **Could catch:** only a second measurement of the same span (an overall, or another chain). A stricter `dimOffOutline` that requires witness points on the object the dimension names would help.
10. **A warning that is already there hides a new one**: st32-reply-1 `t4` (and `t2` above) already carries `dimOffOutline` in the real reply's 25 warnings. Moving another point off, or changing its value, raises nothing new. **Could catch:** `dimOffOutline` per witness point (ids `[dim, index]`) instead of one per dimension (`src/faithful/checks.ts:86-88`).
11. **Band element's elevation too long, but not longer than the whole path**: test2-st55 `stone-curb` drawn 25% longer in `curb-taper` (11.1 ft instead of 8.9 ft). The plan band's path is about 15.2 ft, and `crossCheck` only checks `span > len` (`src/faithful/register.ts:64`). **Could catch:** the elevation states which stretch of the path it covers (A–D in ST-55), and its span is checked against that stretch. This changes the anchor schema, so it is a proposal.

## How the mutations were tuned

- The first witness-point mutation shifted a point 1'-6" at right angles to the measured direction. That only slid the point along the edge it measures, which is harmless, so it gave 7 false "silent" results. The point is now moved past everything drawn in the view, where the dimension line sits.
- A changed message on a warning that was already there, for example a relabelled dimension's `dimOffOutline` text, is not counted as a catch. Warnings are compared by code and ids.
- Ids are matched exactly, never as substrings. A view id `plan` had matched "no plan before it".

## What I changed

- Added `tests/fuzz.test.ts`, with one `it` per mutation kind over every seed. A guard covers the seeds caught today. An `it.fails` covers each kind's known silent seeds; its title and the `SILENT` table in the file say which check or rule could catch them. When a check starts catching one, its `it.fails` goes red: take the seed out of `SILENT`.
- Added this report. Nothing in `src/` changed. `SCOREBOARD.md` is unchanged because no reads were scored.

## Setup note

The worktree was created from `origin/main` (b82e76c), which lacks the agent files and `src/faithful/`. I fast-forwarded the worktree branch to e7adeed. There was no work to discard.

## Left for the user

- Choose which checks to add. Cheapest first: unique ids per view (5), empty view (3), label parse (2), callout-to-dimension label match (4), and level consistency (7).
- Decide on proposals that touch settled decisions: phase shown in the checklist rows (Q13), and a stated stretch for elevations of band elements (anchor schema).
