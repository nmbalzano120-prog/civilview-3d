# Crowell Residence visual views - Phase 1 audit of r1

Audit date 2026-12-09. Sources read: permit set dated 11/23/2026 (Sheets 00-05, all text and
vector linework), the `Assumptions_Log` tab of `Crowell_Residence_Takeoff_WITH_ASSUMPTIONS.xlsx`
(IDs A-01a to A-20, S-01 to S-05), and the r1 code (`crowell_model.py`, `make_views.py`).

Sheet shorthand: S-03 v4 = Sheet 03, view 4 "FIRST FLOOR - DIMENSIONING".
Model coordinates: x east from the outside west face, y north from the outside south face,
z from First Floor 0'-0". ICF wall 13 1/4" (S-05 Wall Section: 8" core + 2 x 2.625" EPS).

## 1. Errors found in r1 (each is corrected in r2; the sheet that proves it is named)

| # | r1 value | What the permit set says | Size of error |
|---|---|---|---|
| E1 | Garage door E02 centred 13'-3" from the outside west face (scaled off Sheet 04) | S-03 v4 south string reads EQ / EQ across the 24'-1" garage: centre = 13 1/4" + 12'-0 1/2" = 13'-1 3/4" | 1 1/4" |
| E2 | Five north first-floor windows placed by scaling Sheet 04 | S-03 v4 north strings: east window jamb 6 3/4" from the inside east face; next window jamb at 10'-6 3/4"; third at 22'-1 1/4" - 2'-5 1/2"; west pair is 2'-11 1/2" + 1'-6" pier + window | 1/2" to 1 7/8" each |
| E3 | Two garage north windows scaled | S-03 v4: 2'-11" from inside west face to the first jamb; 8'-1 1/2" from the garage/house wall to the second | under 1/2" |
| E4 | East wall: WIN E centre 27'-4", WIN C centre 6'-9 5/8", basement WIN B pair 27'-4 3/4" / 24'-4 3/4", E04 centre 8'-6" (all scaled) | S-03 v4: 5'-5" from inside north face to WIN E, 3'-11" from inside south face to WIN C. S-03 Basement: 8'-4 1/2" to the WIN B pair, 2'-4 1/2" to E04 | 1/4" to 2" |
| E5 | North cross gable drawn 21'-5 1/4" out-to-out, centred 36'-2 1/4" from the west face | S-03 Second Floor: 21'-5 1/4" is the loft interior dimension, starting at the east face of the garage/house wall. Exterior wall faces of the loft scale to 25'-1 1/4" and 47'-8 5/8" (22'-7 3/8" out-to-out), centre 36'-5". The I-J-I window group is centred on that | gable 2 5/8" too far west and 1'-2" too narrow |
| E6 | Loft windows I / J / I separated by 3" mullions | S-03 Second Floor linework: mulled, 3/8" between units | 2 5/8" per joint |
| E7 | Garage/basement ICF wall drawn from 24'-7 3/4" to 25'-9" | S-03 Basement linework: 13 1/4" wall from 24'-11 3/4" to 26'-1" (scaled to the nearest 1/8"; not dimensioned on the plans) | 4" |
| E8 | Opening positions on every elevation labelled "scaled from S-04 linework" | Most are written on S-03 v4 and S-03 Basement (see E1-E4). Only the items in section 5 remain scaled | labelling |
| E9 | Interior elevation keynotes that are trade practice, not permit information: ducted hood, tile backsplash, "sink below WIN C", non-combustible chase face, mirror sizes, vanity tops and bowls, tile on cement board, shower-head height, 12" island overhang, cabinet and fixture sizes | None of these appear on Sheets 00-05. The set shows kitchen and bath fixtures in plan only (S-03), and the fireplace in plan only (S-05 view 5: wood-burning insert, flue thru roof, non-combustible hearth, optional mantel min. 27" clear) | removed in r2 |
| E10 | Bath interior elevations B1-B4 (r1 sheet A-09) | No bath elevation, fixture height, finish or accessory information exists in the set | sheet withdrawn in r2, logged D-12 |
| E11 | Wall strings label the ICF "13 1/4" (black)" on plans | Correct per S-05, but S-03 draws the finished wall 14 3/4" thick. See conflict C6 | recorded |

Items checked and found correct in r1: overall 62'-11 1/4" x 38'-2 1/2" (S-03 v4 + S-05), levels
13'-8" / 0'-0" / -5'-0" / -10'-0" / -10'-10" (S-04), south windows (30'-0", 37'-2 1/2", 47'-8 1/4"
centres agree with the S-03 v4 string 5'-8 3/4" / 4'-3" / 16'-0" + 4'-5 1/2"), west garage windows
(6'-4" / 8'-0" / 8'-0", door E03 1'-10"), deck 37'-9" x 12'-0" with 5'-0" stair, patios 30'-0" x 8'-1"
and 12'-1" x 46'-4", basement bearing wall 14'-3" long starting 7'-11 1/2" from the inside south face.

## 2. Dimension chains re-derived

| Chain | Source | Result |
|---|---|---|
| 13 1/4" + 24'-1" + 6 3/4" + 36'-1" + 13 1/4" = 62'-11 1/4" | S-03 v4, S-05 | closes; equals 13 1/4" + 24'-1" + 37'-9" deck |
| 13 1/4" + 36'-0" + 13 1/4" = 38'-2 1/2" | S-03 v4, S-05 | closes |
| South string 16'-0" + 20'-1" = 36'-1" | S-03 v4 | closes |
| North string 11'-5 1/4" + 2'-2" + 7'-7" + 14'-0 1/2" = 35'-2 3/4" against 36'-1" | S-03 v4 | 10 1/4" short. The string runs to wall faces and skips two partitions; 22'-1 1/4" - 7'-7" - 14'-0 1/2" leaves 5 3/4" for one and 4 1/2" for the other. Partition thicknesses are not written |
| West 6'-4" / 8'-0" / 8'-0" and 1'-10" inside 36'-0" | S-03 v4 | partial string, no closure claimed on the plans |
| Basement 13'-9 1/2" + 14'-3" + 7'-11 1/2" = 36'-0" | S-03 Basement | closes |
| Second floor 13'-5 1/4" + 11'-2 1/2" = 24'-7 3/4" | S-03 Second Floor | closes; = 24'-1" + 6 3/4" |
| East patio 46'-4" against 38'-2 1/2" + 8'-1" = 46'-3 1/2" | S-03 Basement | 1/2" difference on the plans (rounding). Recorded, not changed |
| Levels + pitch + heel = ridge: 13'-8" + 1'-0" + 6/12 x 19'-1 1/4" = 24'-2 5/8" | S-04 level, A-01a, A-01d | arithmetic closes, but pitch, heel and therefore the ridge are all assumed |

## 3. Schedules (S-03) against the model

Window schedule: B 3'-0" x 5'-0" sill 3'-0" (2), C 3'-5" x 3'-6" sill 3'-4" (1), D 2'-11 1/2" x 4'-11 3/4"
sill 3'-0" (19), E 8'-10 1/2" x 4'-11 3/4" sill 3'-0" (1, triple unit), I 2'-11 1/2" x 3'-11 3/4" (2),
J 4'-11 1/2" x 4'-11 3/4" (1). All double hung. Model: 26 windows, counts and sizes match mark for mark.
Exterior doors E01, E02, E03, E04 match the door schedule sizes. Interior doors are not modelled in
the exterior views.

## 4. Cross-view check of r1

Every exterior opening is generated once in `crowell_model.openings()` and drawn from that list on
the plans, elevations and section, so plan and elevation positions cannot disagree. Levels come from
one dictionary. Two exceptions: the interior elevations and the section used about 60 literal
coordinates typed into `make_views.py` (see section 6), so those views were not tied to the model.

## 5. What cannot be verified from the permit set (stays dark blue)

- Roof: pitch, overhangs, heel, ridge height, cross-gable pitch and ridge level. No pitch, overhang
  or heel text exists on any sheet (A-01a to A-01d).
- Second-floor level, all ceiling heights, knee wall height (A-03a to A-03e). Sheet 04 gives only
  13'-8", 0'-0", -5'-0", -10'-0", -10'-10".
- Top-of-footing steps and frost depths (A-02). S-05 says the architect will issue a stepped footing
  detail if needed.
- Finished grade transitions between -5'-0" and -10'-0" (A-06a): scaled from Sheet 04.
- Chimney chase height and flue termination (A-12). Chase width scales to 6'-0" on S-03; projection
  scales to about 1'-1 1/2".
- Positions drawn but not dimensioned: west jamb of the north-west house window pair (scales 11 1/2"
  from the garage/house wall), door E01 (scales 16'-6 5/8" from that wall), basement north windows
  (drawn under the first-floor windows), second-floor west windows (centred on the gable), loft
  I-J-I group (centred on the cross gable), cross-gable exterior faces, garage/basement wall.
- Deck: post count and spacing, guard design, stair riser count. S-02 gives 6x6 PT posts, 21" dia.
  footings 4'-0" deep, (3)2x10 beams, 2x8 joists at 16".
- Siding type and exposure, roofing colour, trim sizes: S-05 says only "EXTERIOR SIDING" and
  "ARCHITECTURAL ROOF SHINGLES".
- Kitchen cabinet heights and all interior finishes (S-05 log entry).
- The two faces that the 24'-7 3/4" second-floor string runs between could not be tied to linework
  closer than about 2".

## 6. Source conflicts recorded (not resolved)

| # | Conflict | Sheets |
|---|---|---|
| C1 | First-floor south string reads 16'-0" (west) + 20'-1" (east) to the partition and deck-stair line at 41'-9". The basement bearing wall and the S-02 beam line sit at the mirror position, 20'-1" from the garage/house wall and 16'-0" from the east wall. Both are drawn that way. Either coincidence or one string is flipped | S-03 v4, S-03 Basement, S-02 view 2 |
| C2 | Footing note: #5 vertical dowels at 3'-0" o.c. lapped into the wall. Takeoff log S-01 carries #5 wall verticals at 16". These may be different bars, but the set gives no wall vertical spacing | S-02, Assumptions_Log S-01 |
| C3 | Basement slab 2,500 psi with 6x6 WWM "recommended" and one layer of 2" rigid; garage slab 3,500 psi with two layers. Log A-07 carries 3,500 psi for both | S-02, S-05 |
| C4 | Withdrawn 2026-12-09. The first issue of this audit read the TJI 560 note as the first floor. It is on S-02 view 3 (suite floor over the garage). The first floor is 2x10 / 2x12 joists (S-02 view 2), so the 2x12 ledger and LUS210 hangers on S-05 are consistent | S-02, S-05 |
| C5 | ICF lintel schedule lists WIN F and WIN G, which are not in the window schedule (log A-18) | S-02, S-03 |
| C6 | Exterior wall drawn 14 3/4" thick on S-03; S-05 assembly adds to 13 1/4" ICF + 1/2" GWB = 13 3/4" | S-03, S-05 |
| C7 | Second-floor exterior walls are drawn about 7 3/4" thick (a framed wall) at the plan cut, but Top of Blocks is 13'-8", above any plausible second floor. Bears on A-03a and A-03c | S-03, S-04 |
| C8 | Drain stone: 12" x 12" min. around the pipe and "6" deep" on the same detail (log A-14) | S-05 |
| C9 | East patio 46'-4" against 46'-3 1/2" by addition | S-03 Basement |
| C10 | Withdrawn 2026-12-09. S-02 view 3 shows 2x8 at 16" over the loft and TJI 560 over the garage; the 2x10 at 16" note is the deck (view 2). Log A-03d (2x8 joists under the loft) stands | S-02 |

## 7. Code audit (`make_views.py`, 1,017 lines; `crowell_model.py`, 149 lines)

- Hard-coded numbers outside the model: about 60 interior literals (island 15.3-18.84, range
  10.4-12.9, dishwasher 3.5-5.5, sink 5.3-8.3, refrigerator 53.7-56.8, great-room start 47.6, bath
  extents 24.8-37.1 and 14.5-25.2, stair start 41.7, deck post spacing, riser counts, cabinet
  heights). All were scaled by eye from S-03 and none is in the Assumptions_Log except cabinets.
- Scaled where a written dimension exists: every opening position on the south, north and east
  faces (11 literals in `openings()`), the grade break points, the chase position.
- Duplicated values: 13.25 (garage door centre) typed in both files; `chase_x0 = 62.9375 - 11.3`
  repeats the overall length as a literal; the 6'-4" / 8'-0" chain is rebuilt in `elev_west`.
- Dead code: two discarded basement registrations in `sheet_plans`.
- Wrong label logic: `opening_segs` prints every space between openings in blue as "scaled", even
  where the space is fixed by written dimensions.

## 8. Page-by-page visual review of r1

| Sheet | Flags |
|---|---|
| A-00 cover | Long notes mixed with the index; no statement of what is illustrative |
| A-01 basement | Annotation boxes overlap permit underlay text; footing-step note crosses the north dimension strings |
| A-02 first floor | Model dimension strings and the permit's own strings both visible and crowded on the north side; LVL note overlaps the wall |
| A-03 second floor | Blue ceiling notes overlap the underlay room hatch; loft string crowds the gable note |
| A-04 to A-07 elevations | Flat: one lineweight for near and far, no shadows, roof hatch reads as siding; footing notes collide below grade on the south and east |
| A-08 interiors | G1 fireplace string too tight to read; many unsupported keynotes (E9) |
| A-09 baths | Entire sheet unsupported (E10); B3 slope note clipped |
| A-10 section | Poche missing on cut walls and slabs; notes crowd the roof |
| All | No title block, no north arrow, scale bars only on some sheets |
