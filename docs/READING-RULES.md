# Reading rules

<!-- Generated from src/extraction/rules.ts by `npm run rules:doc`. Edit the rulebook, not this file. -->

Every rule Claude is given for reading a drawing, where it was learned, the test that holds it, and the checks that catch a reply breaking it. The extraction prompt is built from the same rulebook.

## Core: every sheet

### `faithful-only`

Show exactly what the drawing shows, and nothing more. Never invent geometry, a size or a length. Never substitute a similar element or type: a permanent barrier is never an MPT lane closure.

- **Learned from:** Build Q2 (faithful replaces subtype-first, ADR 0001); generalization sheet ST-51 (a permanent barrier is not an MPT device)
- **Test:** tests/generalization.test.ts: ST-51 barrier: a permanent barrier stays a barrier (new concrete), not an MPT device

### `element-per-region`

Every region drawn is its own element (approach slab, existing stem, new backwall, keyway, curb, gutter, bedding, fill...), with its name as written, its material and its phase.

- **Learned from:** Build Q1; Test 2 (ST-55 stone gutter layers)
- **Checked by:** `duplicateId`
- **Test:** tests/test2.test.ts: models the gutter layers and the curb as solids, and nothing else

### `name-unlabeled-parts`

A part the drawing does not name, or marks only with a placement number in a circle, is named by what it is in the trade's words (footing, stem, backwall, pile, floor slab, riser, base section), keeping the number: "Footing (placement 1)". Never a bare number.

- **Learned from:** Scored run 2026-12-04 (NYSDOT BD-AB6: footing, stem and backwall read as "1", "2", "3"; the user asked for them by name)
- **Checked by:** `bareName`
- **Test:** tests/fuzz-checks.test.ts: a part named only by its placement number is caught: say what it is

### `phases`

Phases: "existing" = existing to remain; "remove" = existing to be removed (hatched, saw-cut out); "new" = proposed work; "temporary" = forms, shoring, temporary barrier.

- **Learned from:** Build Q4, Q5 (four phases, Before/After)
- **Checked by:** `overlap`, `phaseVsName`
- **Test:** tests/faithful.test.ts: Before shows existing and remove only

### `phase-not-stated`

A sheet that marks nothing as existing (no EXIST. labels, no light linework, no existing/proposed note) shows the final condition: model what is shown as "new". Only when some of it could plausibly be existing work kept in place (girders under a new deck, a substructure under a new superstructure, pavement under an overlay) add one flag starting "Phase not stated:" that names those parts and says whether they are existing to remain is not on this sheet. A detail that is all new construction (a new gutter, footing, pedestal or typical section) gets no such flag.

- **Learned from:** Scored run 2026-12-04 (ST-32 transverse section: the final condition, its existing girders known only from the field; the user then asked for the flag only where existing work is plausible, as it appeared on all 48 reads)
- **Test:** tests/score.test.ts: a sheet that states no phase: the read that says so has reported its phase misses, and only when it gives every element one phase

### `units-feet`

Units: feet. Convert feet-inches (6'-6" = 6.5, 9" = 0.75).

- **Learned from:** Build Q1 (coordinates in feet)
- **Test:** tests/faithful.test.ts: accepts the Test 2 gutter section golden model

### `view-frames`

Each crop is a view with its own 2D frame in feet, u to the right and v up as the view is drawn. In a section or elevation v is height: put the ground line, or the datum the view states, at v = 0. In a plan u is to the right on the sheet and v is up the sheet.

- **Learned from:** Build Q1, Q6 (one view per crop, axes by view type)
- **Checked by:** `emptyView`
- **Test:** tests/faithful.test.ts: keeps the section profile in (u, v) = (Z, Y)

### `coordinates-from-dimensions`

Build coordinates from the dimension strings. For each vertex, "conf" says how the edge leaving it was obtained: "labeled" (written on the drawing), "derived" (calculated from labeled values) or "scaled" (measured off the image; avoid this on NOT TO SCALE drawings and flag what it affects).

- **Learned from:** Build Q1, Q17 (confidence: labeled, derived, scaled)
- **Checked by:** `dimMismatch`
- **Test:** tests/checklist.test.ts: lists scaled values to verify: dimensions and element edges measured off the image

### `word-dimensions`

A dimension written as a letter or a word instead of a number (H, A, WIDTH, RISER HEIGHT) is still a dimension string: keep its label as written, give the value measured off the image with "conf": "scaled", and add a flag that starts with the label, e.g. "H: varies by girder, see the pedestal elevation table". A value is always a number, never null.

- **Learned from:** Scored run 2026-12-04 (ST-24 pedestal "H": a null value was refused, and the retry dropped the dimension)
- **Test:** tests/score.test.ts: a dimension written as a letter, scaled and flagged with its label first, is a miss the read reports, not a silent one

### `arcs`

An edge that is a circular arc: put a point on the arc, ideally its midpoint, as "arcMid" on the vertex the edge starts from.

- **Learned from:** Build Q9; Test 2 (ST-55 gutter arc)
- **Checked by:** `selfIntersect`
- **Test:** tests/faithful.test.ts: passes exactly through the arc midpoint

### `bands`

In plan, a strip of constant width (curb, wall, backing) is a "band": "path" is the face line it is measured from, "side" is the side it lies on looking along the path, "offset" is any gap between the path and the band.

- **Learned from:** Build Q9; Test 2 (ST-55 curb)
- **Checked by:** `widthMismatch`
- **Test:** tests/sweep.test.ts: a band beside a straight path is width × length, on the stated side

### `anchors`

The first section, plan or elevation is the origin; put a plan first when there is one. Every later section or elevation needs "anchor": {"ref": <id of a line or band in that plan>}. A section is swept along that line: its u = 0 lies on the line and +u is to the right looking along the line's direction ("flip": true if it is to the left). Give "endCut": <plan line id> when the far end is cut along a plan line rather than square. An elevation is unfolded along the line: its u is the distance along it from its start. A section alone, with no plan, needs no anchor. With no plan, an elevation of the section anchors with "ref" (a horizontal line in the section, such as a top of footing) and "self" (the same line in the elevation): its u runs along the section's length, and each element it shares with the section (same id) is as long as the elevation draws it.

- **Learned from:** Build Q7, Q8; Test 2 (ST-55); review of 63f0861..d6904e7 (an elevation of a lone section, Q29)
- **Checked by:** `viewNotPlaced`, `heightMismatch`
- **Test:** tests/register.test.ts: extrudes the shared element as long as the elevation draws it, with no typical-slice label

### `plan-shapes-and-elevations`

A plan shape that is not a constant-width strip (a pedestal, a skewed backwall, a slab) is an "outline" in the plan. Give it the same id in the elevation that shows its height: it is raised between the bottom and top drawn there, following a sloped or crowned top. An element drawn only in an elevation, with no plan shape, is outlined but not modeled. An elevation is a projection: elements in front of each other (a pedestal before a backwall) may overlap there, but never in a section.

- **Learned from:** Generalization sheets ST-21, ST-23, ST-24, ST-25
- **Checked by:** `lengthMismatch`, `overlap`
- **Test:** tests/generalization.test.ts: ST-24 pedestal: the plan shape is raised to the height drawn, and H is flagged to the table

### `stages-are-not-phases`

Construction stages (STAGE 2, STAGE 3) are not phases: keep the phase of the work and draw the stage line as a "limit" annotation labeled as written.

- **Learned from:** Generalization sheet ST-21 (STAGE 2 / STAGE 3)
- **Test:** tests/generalization.test.ts: ST-21 abutment: skewed backwall ends, both stages, and a crowned top that follows the elevation

### `tables`

A table (pedestal elevations, a bar list, a hoop table) is a "notes" or "barList" view of callouts. A value that varies by item and is only in a table (H, SEE PEDESTAL ELEVATION TABLE) is flagged, not picked from one row.

- **Learned from:** Generalization sheets ST-21, ST-24 (pedestal height H only in a table)
- **Test:** tests/generalization.test.ts: ST-24 pedestal: the plan shape is raised to the height drawn, and H is flagged to the table

### `details-apart`

An enlarged detail of part of another view (a fascia detail, a stud detail) is its own view with no "anchor": it is drawn apart, beside the model, at its own scale.

- **Learned from:** Real reply ST-32, Accurate (fascia and stud details were hidden)
- **Checked by:** `viewNotPlaced`
- **Test:** tests/real-replies.test.ts: draws the fascia, stud connector and stud details apart, beside the section, instead of hiding them

### `shared-ids`

An element drawn in two views keeps the same id in both. Existing and proposed sections of the same cut are two views: anchor the later one to the earlier with "ref" (a line in the earlier view, such as a bearing centerline) and "self" (the same line in this view); the shared element (the stem) keeps one id.

- **Learned from:** Build Q1, Q7; Test 1 (ST-26 existing and proposed sections of one cut)
- **Checked by:** `widthMismatch`
- **Test:** tests/test1.test.ts: models each region once: the stem drawn in both sections is one element

### `levels`

"levels": every elevation written on the drawing, at the point it labels.

- **Learned from:** Test 1 (ST-26 written elevations)
- **Checked by:** `levelMismatch`
- **Test:** tests/bars.test.ts: shows each level as an elevation tag at its point

### `dimension-strings`

Dimension strings, one entry per chain as drawn: "axis" is "u", "v", "aligned" (point to point) or "radius" (first point is the centre); "points" are witness points ON the drawn objects being measured (an outline vertex or edge, a line, a bar), where the extension lines start: never on the dimension line itself, which goes in "line" (e.g. lane widths measured on the deck top: points on the top edge of the deck, "line" above it). A point not on an element, line or bar is reported as a misread; one value and one label (the text exactly as written, e.g. "1'-0\" (MIN.)") per segment; "overall" when the chain has an overall dimension.

- **Learned from:** Build Q1, Q12; real reply ST-32, Accurate (witness points put on dimension lines)
- **Checked by:** `dimMismatch`, `chainSum`, `dimOffOutline`, `labelMismatch`
- **Test:** tests/real-replies.test.ts: parses, and the only warnings are witness points put on dimension lines (the prompt now says not to)

### `construction-lines`

Construction lines go in "annotations". Leave "phase" off reference lines (ground line, centerlines, edges); give the phase of the work a line belongs to (a saw cut belongs to "remove").

- **Learned from:** Build Q18
- **Test:** tests/faithful.test.ts: keeps reference lines with no phase (ground line, ℄) and their labels in every stage

### `flag-never-guess`

Anything referred to but not on the crops ("SEE NOTE 6", "SEE DWG ST-45"), anything illegible, and any size or length the drawing does not give: add a flag at its location saying what is missing and where it can be found. Never put a guessed value in its place.

- **Learned from:** Build Q8, Q14
- **Test:** tests/test2.test.ts: shows every flag from the drawing in place

### `break-lines`

"continues" marks an element drawn with a break line: it carries on past what is drawn.

- **Learned from:** Test 2 (ST-55 curb carried past what is drawn)
- **Test:** tests/test2.test.ts: stands the curb 6" above ground, sloping the last stone down to the ground at the gutter

### `stated-height`

"height" is for a plan element whose height is stated in words or a callout (e.g. 2'-6" HIGH, TOP EL. 102.50 with a bottom level) when no section or elevation draws it: "value" is the height in feet, "label" the text exactly as written, "bottom" its stated bottom level if any. Never estimate a height that isn't written.

- **Learned from:** Review of 63f0861..d6904e7 (Q8, Q29: a height written only in plan)
- **Test:** tests/pedestal.test.ts: raises the outline by the stated height, from the stated bottom, and labels the height as written

### `callouts`

"callouts": every piece of text on each crop (labels, notes, item numbers, dimension strings, view titles excepted), quoted exactly, with its "status": "modeled" (it became an element), "labeled" (a line, dimension or label) or "flagged" (it refers to something missing or unreadable), and the "ids" it became. Nothing may be left out of this list: it is how the user checks the model against the drawing.

- **Learned from:** Build Q13 (callout checklist)
- **Test:** tests/checklist.test.ts: lists every callout per view with its status and links

### `references`

"references": every callout pointing elsewhere ("SEE NOTE 6", "SEE DWG ST-45") whose target is not among the crops, with what the user should crop and the id of the flag placed for it.

- **Learned from:** Build Q14 (Add crop for …)
- **Test:** tests/checklist.test.ts: offers an "add crop" for every reference

### `materials`

Materials: use one of these keys: asphalt, binder, base, subbase, concrete, concreteNew, stone, earthCut, earthFill, earthExisting, earthGhost, orange, stripeWhite, stripeYellow, steel, castIron, rcp, pvc, dip, hdpe, water, signFace, apwaRed, apwaYellow, apwaOrange, apwaBlue, apwaGreen, apwaPurple, workZone, stoneFill, bedding, repairMortar, waterstop, timber, generic. When none fits, put the drawing's own material text in "material"; never pick the nearest key.

- **Learned from:** Build Q16 (no nearest material); generalization sheet ST-50 (a seal material the library lacks)
- **Test:** tests/generalization.test.ts: ST-50 joint: steel edge beams and a seal of a material the library lacks, kept as written

### `pdf-text-is-exact`

The section "Text extracted from the PDF region (exact values)" below is the PDF's own text layer for the attached crop(s). It is authoritative: when a number there conflicts with what you read from the image, use the number from that text. Use the image to tell which value belongs to which dimension.

- **Learned from:** PDF crops (the text layer gives exact numbers; SPEC, What the user supplies)
- **Test:** tests/extraction.test.ts: includes PDF text-layer regions under a labeled heading and marks them authoritative
- **Only when** the crops come with a PDF text layer.


## Structures

### `bars`

Reinforcing and drill-and-grout bars, for presentation only (nothing is designed or checked): one point for a bar seen end-on (a dot), the points of the bar as drawn otherwise. Give the mark as written; "decoded" only from the bar list or its legend on the crops (size, structural unit, coating, sequence), otherwise leave it out and it will be flagged. Give "spacing" and "embedment" only as written.

- **Learned from:** Build Q10 (ADR 0002, presentation-only rebar); Test 1 (ST-26 with the ST-62 bar list)
- **Test:** tests/bars.test.ts: labels a bar with its mark, decoded meaning and spacing


## Roadway typical sections

_No rules yet._

## Work zones (MPT)

_No rules yet._

## Utilities

_No rules yet._

## Drainage

_No rules yet._