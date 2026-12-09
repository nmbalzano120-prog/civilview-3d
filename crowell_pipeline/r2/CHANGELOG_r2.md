# Crowell Residence visual views - change log, r1 to r2

Date 2026-12-09. Sources: permit set dated 11/23/2026 (Sheets 00-05) and the `Assumptions_Log` tab.
Shorthand: S-03 v4 = Sheet 03 view 4 "First Floor - Dimensioning". A-xx / S-xx = existing log IDs.
D-xx = rows added to the log in r2. r1 files and the original scripts are untouched.

## 1. Deliverables (all under `crowell_pipeline/r2/`)

| File | What it is |
|---|---|
| `outputs/crowell_visual_views_r2.pdf` | 12 sheets A-00 to A-11, 17 x 11 in, true scale |
| `outputs/A-xx_*_r2.png` | the same sheets as images |
| `outputs/Crowell_Residence_Takeoff_WITH_ASSUMPTIONS_r2.xlsx` | copy of the r1 workbook with rows D-01 to D-19 appended to `Assumptions_Log`; no existing cell changed; no prices |
| `phase1_audit.md` | Phase 1 audit of r1 |
| `outputs/verify_r2.txt` | Phase 3 check output |
| `crowell_model_r2.py`, `draw_r2.py`, `make_views_r2.py`, `sheets_extra_r2.py`, `make_log_r2.py`, `verify_r2.py` | the r2 scripts |

To rebuild: `python3 make_views_r2.py`, `python3 make_log_r2.py`, `python3 verify_r2.py`.

## 2. Corrections to r1, with the sheet that proves each

| # | r1 | r2 | Proof |
|---|---|---|---|
| E1 | Garage door E02 centre 13'-3" from the outside west face (scaled) | 13'-1 3/4" | S-03 v4 south string: EQ / EQ across the 24'-1" garage, plus the 13 1/4" wall (S-05) |
| E2 | Five north first-floor windows scaled from Sheet 04 | Placed from the written string | S-03 v4 north strings: 6 3/4", 10'-6 3/4", 22'-1 1/4" less 2'-5 1/2", 2'-11 1/2" + 1'-6" pier |
| E3 | Two garage north windows scaled | Placed from the written string | S-03 v4: 2'-11" and 8'-1 1/2" |
| E4 | East wall WIN E, WIN C, basement WIN B pair and door E04 scaled | Placed from the written strings | S-03 v4: 5'-5" and 3'-11". S-03 Basement: 8'-4 1/2" and 2'-4 1/2" |
| E5 | Cross gable 21'-5 1/4" out-to-out | 22'-7 3/8" out-to-out, faces at 25'-1 1/4" and 47'-8 5/8" (blue, D-06) | S-03 Second Floor: 21'-5 1/4" is written as the loft interior dimension. The outside faces are scaled, so they stay blue |
| E6 | Loft windows I / J / I with 3" mullions | Mulled, 3/8" joints (blue, D-05) | S-03 Second Floor linework. Scaled, so blue |
| E7 | Garage/basement wall at 24'-7 3/4" to 25'-9" | 24'-11 3/4" to 26'-1" (blue, D-07) | S-03 Basement linework. Not dimensioned, so blue |
| E8 | Every opening position labelled "scaled from S-04" | Written positions are black with their S-03 string; only scaled ones are blue | S-03 v4, S-03 Basement |
| E9 | Interior keynotes with no source (ducted hood, tile backsplash, mirror sizes, vanity tops, tile on cement board, shower-head height, island overhang, cabinet and fixture sizes) | Removed | Not on Sheets 00-05. S-03 shows fixtures in plan only; S-05 view 5 shows the fireplace in plan only |
| E10 | Bath interior elevations (r1 sheet A-09) | Withdrawn (D-12) | No bath elevation, fixture height or finish in the set |
| E11 | Wall thickness labelled 13 1/4" with no note | Still 13 1/4" (S-05); the 14 3/4" on S-03 linework is recorded as a conflict (D-15) | S-05 Wall Section, S-03 |

Checked and left unchanged: overall 62'-11 1/4" x 38'-2 1/2" (S-03 v4, S-05); levels 13'-8", 0'-0",
-5'-0", -10'-0", -10'-10" (S-04); south windows; west garage windows and door E03; deck 37'-9" x 12'-0";
patios; basement bearing wall; window and door schedule sizes and counts (26 windows, 4 exterior doors, S-03).

## 3. Other changes from r1

- One geometry model (`crowell_model_r2.py`) feeds every plan, elevation, section, interior and 3D view.
  Each value carries its sheet citation or log ID. The interior and section literals typed into the r1
  drawing script are gone.
- Sheet list changed: A-08 interior elevations (kitchen wall and fireplace wall only), A-09 building
  section (was A-10), A-10 wall section details (new), A-11 3D views (new). r1 A-09 baths withdrawn.
- A-10 details are redrawn from S-05 view 4 and the S-02 notes at 1" = 1'-0". Thicknesses are the
  written ones. S-05 has no dimension strings on that section, so anything positioned from its graphic is blue.
- Presentation: title block, scale bars, plan north arrow, lineweight hierarchy, ICF and concrete poche,
  earth fill, level datums, staggered dimension strings, unit sizes moved to a line under each elevation.
- Plans show the Sheet 03 linework in grey underneath, registered to the model. Interior partitions are
  not redrawn; they appear only in that grey underlay.
- Section: frame gable walls above Top of Blocks added in blue (A-09), earth and footings completed.

## 4. Illustrative only (not on the plans; stated on sheet A-00)

Siding lines and spacing, shingle course lines, all colours and tints, glass tint, shadows and sun angle,
garage door section lines, deck baluster pattern, earth and grade fill pattern, and every surface on the
3D views (A-11). No landscaping, people, vehicles or furniture are drawn. Logged as D-18.

## 5. Rows added to the Assumptions_Log (all open, pending RFI)

| ID | Item | Value carried | Basis |
|---|---|---|---|
| D-01 | North-west house window pair, west jamb | 11 1/2" east of the garage/house wall | Scaled, S-03 v4 |
| D-02 | Door E01 | East jamb 10" west of the adjacent window jamb | Scaled, S-03 v4 |
| D-03 | Basement north windows; second WIN B | Below the first-floor windows; WIN B mulled as a pair | S-03 Basement linework |
| D-04 | Second-floor west windows | Two pairs centred on the gable, 3" inside each pair | S-03 Second Floor: only the 1'-4" between pairs is written |
| D-05 | Loft windows I-J-I | Centred on the cross gable, 3/8" joints | Scaled, S-03 Second Floor |
| D-06 | Cross-gable outside faces | 25'-1 1/4" and 47'-8 5/8" from the west face | Scaled, S-03 Second Floor |
| D-07 | Garage/basement ICF wall position | 24'-11 3/4" to 26'-1" | Scaled, S-03 Basement |
| D-08 | Two partitions on the north string | 4 1/2" and 5 3/4" by subtraction; not drawn | S-03 v4 string is 10 1/4" short of 36'-1" |
| D-09 | Deck posts, beam, guard | 4 posts evenly spaced; 36" guard | S-02 gives post and footing size but no spacing; S-00 guard minimum |
| D-10 | 16'-0" / 20'-1" strings | Beam line kept over the basement bearing wall | S-03 v4 against S-03 Basement and S-02 |
| D-11 | Kitchen fixture positions | Scaled from the plan symbols | S-03 First Floor |
| D-12 | Bath interior elevations | Not drawn | Nothing in the set |
| D-13 | Footing centred under the wall; stone below | 3 7/8" projection each side; 6" stone | S-05 Wall Section graphic, no dimensions |
| D-14 | East patio length | 46'-4" as written; parts add to 46'-3 1/2" | S-03 Basement |
| D-15 | Wall thickness on plan | 13 1/4" drawn; S-03 linework shows 14 3/4" | S-05, S-03 |
| D-16 | Slab strength and dowel notes | Log A-07 and S-01 not changed | S-02 |
| D-17 | First-floor ledger | Drawn as noted on S-05 | S-05 2x12 ledger with LUS210 against S-02 18" TJI 560 |
| D-18 | Illustrative graphics | Graphic only | See section 4 |
| D-19 | True north | Plan north only | S-01: angle between plan and true north not written |

## 6. Source conflicts recorded, not resolved

D-10, D-14, D-15, D-16, D-17 above, plus three already in the log or noted on A-00: lintel schedule marks
WIN F and WIN G are not in the window schedule (S-02 against S-03, log A-18); second-floor exterior walls
are drawn about 7 3/4" thick on S-03 while Top of Blocks is 13'-8" on S-04 (bears on A-03a, A-03c); the
drain stone is called 12" x 12" and "6 inches deep" on the same S-05 detail (log A-14). Log A-03d cites
2x8 joists; S-02 shows 2x8 over the loft and 2x10 elsewhere on the second floor.

## 7. Still open / could not be verified

- **Takeoff not re-run for D-06.** The cross gable is 1'-2 1/8" wider in r2 than in r1. Takeoff lines
  that use the cross-gable width (log A-01b, A-04: roof area, gable wall, loft) still carry the r1 width.
  No takeoff quantity was changed in r2.
- Roof pitch, overhang, heel, ridge height, cross-gable pitch and ridge level (A-01a to A-01d). No
  pitch, overhang or heel text is on any sheet.
- Second-floor level, every ceiling height, knee walls (A-03a to A-03e).
- Top-of-footing steps and frost depths (A-02a to A-02c).
- Grade profile between -5'-0" and -10'-0" (A-06a), scaled from Sheet 04.
- Chase height and flue termination (A-12).
- Every D-01 to D-07 position: scaled from linework, no written dimension.
- Deck post count and spacing, guard design, stair riser count (D-09, log S-03).
- Siding type and exposure, roofing colour, trim sizes.
- Kitchen cabinet heights (log S-05); fireplace insert, hearth and mantel sizes (S-05 view 5 gives none).
- Truss shape and vaulted ceiling profile: by the truss manufacturer (S-05). The ceiling line on A-10 is schematic.
- The two faces the 24'-7 3/4" second-floor string runs between could not be tied to linework closer than about 2".
- Stepped footing detail: S-05 says the architect issues one if required. None is drawn.

## 8. Phase 3 checks on r2 (`outputs/verify_r2.txt`)

- Model checks (chain closures, schedule counts and sizes, openings inside their walls, no overlaps): all pass.
- Registration: the 16 jambs of first-floor north and south wall windows placed from a written dimension
  were compared with the Sheet 03 heavy linework. Worst difference 0.93", tolerance 2". East and west
  wall windows and the basement were not checked this way.
- Text collision scan on all 12 sheets: 0 flags.
- Every sheet was rendered and looked at; fixes made are in the script history.
- The registration check covers those 16 jambs only. Scaled items (D-01 to D-07) were placed
  from the linework, so comparing them to the same linework proves nothing and they are excluded.
