# Crowell Residence takeoff - Phase 1 audit of r1

Audit date 2026-12-09. Sources read: permit set dated 11/23/2026 (Sheets 00-05, text and vector
linework), the `Assumptions_Log` tab, the draft workbook `inputs/Crowell_Residence_Takeoff.xlsx`
and the r1 code (`make_takeoff.py`). Shorthand: S-02 v4 = Sheet 02 view 4. A-xx / S-xx = log IDs
already in the workbook; D-xx = rows added in r2.

The workbook has 180 lines: 54 'From plans' or 'Alternate' lines from the draft, 109 lines that r1
populated on assumptions (blue), and 17 still held on an owner or builder selection.

## 1. Errors found in the r1 takeoff (corrected in r2)

| # | Lines | r1 | What the permit set shows | Proof |
|---|---|---|---|---|
| T1 | R01 | 33 trusses along the full 62'-11 1/4" | Trusses only west and east of the cross gable. The centre section is labelled ROOF JOISTS on both slopes. r2: 14 + 9 = 23 | S-02 v4 |
| T2 | R02 | 34 over-frame rafters on the cross gable only | Roof joists frame the whole centre section: 18 south-slope joists, 18 north-slope jacks, 17 each side of the cross gable = 70 | S-02 v4 |
| T3 | R03 | Cross ridge + 2 valleys = 64.5 LF | With no trusses in the centre section its main ridge is a member too: 89.2 LF | S-02 v4 |
| T4 | R12 | 100 hurricane ties | Follows T1 and T2: 74 | S-02 Structural Note 4, v4 |
| T5 | FR10 | 22 loft joists (11 lines from the 12'-2 1/2" loft depth) | 13 lines in two pieces are drawn: 26 | S-02 v3 (count of drawn lines) |
| T6 | X03, X04, X07, X08, FR14, R04 to R09, R11, G01, I03 | Cross gable 21'-5 1/4" out-to-out | 21'-5 1/4" is the loft's interior dimension. Outside faces scale to 22'-7 3/8" (D-06). Changes are small: under 2 LF or 2 SF on every line | S-03 Second Floor |
| T7 | M02 | Peninsula counter 7.75 x 3.50 ft | The peninsula is drawn 7.97 x 3.00 ft. The extra depth was an overhang that is not on the plans | S-03 First Floor linework (scaled, D-11) |
| T8 | M01 | Cabinet runs from literals typed in the script, corner counted twice on the uppers | Runs re-measured on the counter linework | S-03 First Floor linework (scaled, D-11) |
| T9 | Sq Ft, second floor | Loft 21'-5 1/4" taken as out-to-out | Loft measured to the outside face (D-06): +6.7 SF | S-03 Second Floor |
| T10 | Log rows A-04, A-10, S-05 | "loft 21'-5 1/4" x 12'-2 1/2"" without saying inside or outside; "over-framed"; "see drawing A-08" | Wording corrected to match T1, T2, T6. No assumed value changed | S-02 v4, S-03 |

T1 to T4 rest on zone limits scaled from S-02 v4 (D-20) and on a joist size and spacing the plans
do not give (A-10: 2x12 at 16"). They stay blue.

## 2. Error found in the first issue of the r2 drawings

Reading S-02 for this audit showed that the first issue of r2 put the "TJI 560 joists (18" deep)
@ 16"" note on the first floor. It belongs to view 3, the suite floor over the garage. The first
floor is 2x12 min. (west bay) and 2x10 min. at 12" or 2x12 at 16" (east bay), S-02 view 2.

Corrected: sheet A-09 (first-floor and suite-floor depths and labels), sheet A-10 detail 2 (joist,
keynotes 15 to 17), log row D-17 (closed: there is no ledger conflict), `phase1_audit.md` rows C4
and C10 (withdrawn). The r1 takeoff was not affected: it already carried dimensional joists on the
first floor and TJI over the garage.

## 3. Lines re-derived and confirmed

| Lines | Check | Sheet |
|---|---|---|
| F01 to F04D | Wall runs 37.198 + 37.198 + 37.104 + 36.000 (house) and 24.635 + 24.635 + 37.104 (garage) on wall centrelines; 21" x 7", 2-#4, #5 dowels at 3'-0" | S-02 footer note, S-03 v4 |
| F18 | 37'-9" + 38'-2 1/2" + 37'-9" around the basement | S-00 drain note, S-03 v4 |
| F21, F22, F25, F29, H01, H02 | 36'-1" x 36'-0" and 24'-1" x 36'-0", 5" slab, 6" stone | S-02 v1, S-03 v4, S-05 |
| FR01, FR02 | 37 per bay at 12". 36 lines are drawn in each bay; the formula adds one (D-22) | S-02 v2 |
| FR06 | 16'-0" + 3" + 6" and 8'-0" + 3" + 6". Drawn lengths 16.27 ft and 7.96 ft agree | S-02 v2 |
| FR07, FR07T, FR17 | 14'-3" bearing wall, 36'-0" garage/house wall, 2x6 at 16" | S-02 v1, v2; S-03 Basement |
| FR09 | 28 I-joists; 28 lines are drawn | S-02 v3 |
| P01 to P04, P06, P07 | Three (3)2x10 beam segments, so 4 posts and footings; 2x10 at 16" across 37'-9"; 37'-9" x 12'-0" | S-02 v1, v2; S-03 v4 |
| P09, P10 | 30'-0" x 8'-1" and 12'-1" x (46'-4" less 8'-1") | S-03 Basement |
| W01B to W01J, DT1, DT2, GA1 | 26 windows and 20 doors, mark for mark | S-03 schedules |
| Opening areas in F06, F07, X01 to X03 | Same schedule sizes in r1 and r2; r2 positions do not move any opening between house, garage and frame walls | S-03 |

## 4. Recorded, not resolved

| # | Item | Sheets |
|---|---|---|
| N1 | Basement slab is 2,500 psi on S-02; log A-07 carries 3,500 psi for both slabs. No quantity changes | S-02 v1 |
| N2 | Footing dowels are #5 at 3'-0" (F03D, F04D). Wall verticals are carried at 16" on log S-01 (F12, F13). The set gives no wall bar spacing | S-02, S-00 |
| N3 | Loft joists are drawn over about 16 ft north-south; the loft is 12'-2 1/2" deep on the floor plan. FR10 follows the framing plan; FR11, FB3 and IW3 stay on the written loft size (D-21) | S-02 v3, S-03 |
| N4 | FR03 and FR04 put the ledger on both the east wall and the garage/basement wall. The second depends on that wall being ICF up to 0'-0" (A-02d) | S-05, S-02 |
| N5 | FR05 counts a hanger at both ends of every joist, including at the LVL line. Whether the LVL is flush or dropped is not shown (A-16) | S-02 v2, S-05 |
| N6 | I01, I02, IW4 carry a 3:12 scissor ceiling over the whole house (A-03e). S-02 v4 shows scissor trusses only in the east zone; the centre section is roof joists | S-02 v4 |
| N7 | First-floor subfloor and the ceiling under the first floor are not specified. The 48/24 T&G and resilient-channel note is on the suite floor (D-22) | S-02 v2, v3 |
| N8 | H05, H07 and FB6 have no sheet at all. They are counts of 1 carried on log A-05 | none |
| N9 | Second-floor west windows start at 12'-4" (A-03a) and cross Top of Blocks at 13'-8". They are deducted from the frame walls only | S-03, S-04 |
| N10 | FR12 and FR13 partition lengths are measured from Sheet 03 linework (log S-02), not from written dimensions | S-03 |

## 5. What cannot be verified from the permit set

Every blue line. The largest groups: roof pitch, overhang and heel (A-01: all roof, fascia, soffit
and gable lines); footing steps and frost depths (A-02: ICF wall area, block, concrete and rebar);
second-floor level and ceilings (A-03: drywall, insulation, stairs); grades (A-06: siding,
waterproofing, earthwork); roof joist size and spacing (A-10); all MEP (A-05).

## 6. Code audit (`make_takeoff.py`, 464 lines)

- Literals outside the model: kitchen runs (15.3, 49.96, 2.08, 3.1, 0.4, 7.75, 3.5, 2.5, 2.0);
  `113.708` typed into F19 instead of read from F18; `37` typed into FR05.
- Geometry taken from a text dimension without checking what it measures (T6, T9).
- A typical detail used where the plan says otherwise (T1, T2: over-framing on trusses).
- r1 and the drawings shared `crowell_model.py`, but the takeoff was not re-run when the r2
  drawing model changed. r2 imports `crowell_model_r2.py`, so they cannot drift again.
