"""Builds test1-st26.json (Test 1, ST-26 proposed backwall sections) from the sheet. Run: python3 tests/fixtures/gen_test1.py

Crops: 1 existing south abutment backwall section, 2 proposed abutment backwall section (A-A / B-B),
3 notes 1-7 and the legend, 4 the bar mark explanation from ST-61. The keyway detail, the Type D waterstop
detail, ST-45 (Note 6) and the pedestal sheets are references the user can add as crops.

ST-26 is drawn at 3/8" = 1'-0", so values without a dimension are scaled off the sheet and marked "scaled".
Existing section: u = 0 at the existing backwall face, v = 0 at the seat (EL. 197.10).
Proposed section: u = 0 at the new backwall face, v = 0 at the seat; lined up through the bearing centerline.
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
FT = lambda inch: inch / 12
r6 = lambda x: round(x, 6)
P = lambda u, v: [r6(u), r6(v)]
V = lambda u, v, c='labeled': {"at": P(u, v), "conf": c}

def outline(*pts):
    return [V(u, v, c) for (u, v, c) in pts]

L, S = 'labeled', 'scaled'
TOP_EX = 203.28 - 197.10            # existing backwall height from the two elevations
NOTCH_U, NOTCH_D = 0.83, 0.18       # saw-cut step at the rear, scaled
CL_EX = -FT(16)                     # bearings 1'-4" from the existing face
SEAT_W = FT(20) + FT(16)            # seat 1'-8" beyond the bearings
STEM_B = -2.03                      # break line, scaled

existing = {
  "id": "existing-south", "type": "section", "image": 1,
  "title": "EXISTING SOUTH ABUTMENT BACKWALL SECTION",
  "elements": [
    {"id": "ex-stem", "name": "Existing abutment stem", "material": "concrete", "phase": "existing",
     "outline": outline((-SEAT_W, 0, L), (NOTCH_U, 0, S), (NOTCH_U, -NOTCH_D, S), (FT(20), -NOTCH_D, L), (FT(20), STEM_B, S), (-SEAT_W, STEM_B, S))},
    {"id": "ex-backwall", "name": "Existing backwall", "note": "ITEM 580.01 REMOVAL OF STRUCTURAL CONCRETE", "material": "concrete", "phase": "remove",
     "outline": outline((0, 0, S), (NOTCH_U, 0, S), (NOTCH_U, -NOTCH_D, S), (FT(20), -NOTCH_D, L), (FT(20), TOP_EX, L), (0, TOP_EX, L))},
  ],
  "annotations": [
    {"id": "cl-brg-ex", "kind": "centerline", "label": "℄ bearings", "path": [V(CL_EX, 0), V(CL_EX, 2.0, S)]},
    {"id": "saw-ex", "kind": "sawCut", "label": "Saw cut line (typ.)", "phase": "remove", "path": [V(NOTCH_U, 0, S), V(NOTCH_U, -NOTCH_D, S), V(FT(20), -NOTCH_D)]},
  ],
  "bars": [
    {"id": "ex-h", "label": "Existing #6 horizontal bars", "size": 6, "phase": "remove", "endOn": True,
     "points": [P(u, v) for u in (0.21, 1.44) for v in (6.14, 5.51, 4.88, 4.25, 3.62, 2.99, 2.36, 1.73, 1.10, 0.47)]},
    {"id": "ex-vf-wall", "label": "Existing #6 vertical bars (cut at top of stem)", "size": 6, "phase": "remove", "points": [P(0.135, 0), P(0.135, 6.1)]},
    {"id": "ex-vr-wall", "label": "Existing #6 vertical bars (cut at top of stem)", "size": 6, "phase": "remove", "points": [P(1.53, 0), P(1.53, 6.1)]},
    {"id": "ex-vf-stem", "label": "Existing #6 vertical bars, left in the stem", "size": 6, "phase": "existing", "points": [P(0.135, -1.13), P(0.135, 0)]},
    {"id": "ex-vr-stem", "label": "Existing #6 vertical bars, left in the stem", "size": 6, "phase": "existing", "points": [P(1.53, -1.13), P(1.53, -NOTCH_D)]},
  ],
  "levels": [
    {"id": "lv-top", "at": P(0, TOP_EX), "label": "EL. 203.28 SOUTH ABUTMENT"},
    {"id": "lv-seat", "at": P(-SEAT_W, 0), "label": "EL. 197.10 SOUTH ABUTMENT"},
  ],
  "dimensions": [
    {"id": "ex-bw-w", "axis": "u", "line": r6(TOP_EX + 0.55), "points": [P(0, TOP_EX), P(FT(20), TOP_EX)], "values": [r6(FT(20))], "labels": ["1'-8\""]},
    {"id": "ex-seat", "axis": "u", "line": 1.3, "points": [P(-SEAT_W, 0), P(CL_EX, 0), P(0, 0)], "values": [r6(FT(20)), r6(FT(16))], "labels": ["1'-8\"", "1'-4\""]},
  ],
  "callouts": [
    {"text": "EL. 203.28 SOUTH ABUTMENT", "status": "labeled", "ids": ["lv-top"]},
    {"text": "EL. 197.10 SOUTH ABUTMENT", "status": "labeled", "ids": ["lv-seat"]},
    {"text": "1'-8\"", "status": "labeled", "ids": ["ex-bw-w"]},
    {"text": "1'-8\" 1'-4\"", "status": "labeled", "ids": ["ex-seat"]},
    {"text": "℄ BEARINGS", "status": "labeled", "ids": ["cl-brg-ex"]},
    {"text": "EXISTING #6 HORIZONTAL BARS", "status": "labeled", "ids": ["ex-h"]},
    {"text": "EXISTING #6 VERTICAL BARS CUT AT TOP OF STEM", "status": "labeled", "ids": ["ex-vf-wall", "ex-vr-wall", "ex-vf-stem", "ex-vr-stem"]},
    {"text": "SAW CUT LINE (TYP.)", "status": "labeled", "ids": ["saw-ex"]},
  ],
}

BW_TOP = 6.30                       # new backwall top = slab undersides (scaled)
SLAB_TOP = BW_TOP + 1.0             # 1'-0" approach slab
DECK_SOFFIT = SLAB_TOP - FT(9.5)    # 9 1/2" deck slab
TAPER_END = -FT(3)                  # 3" from the backwall face
TAPER_START = -0.49                 # scaled
PED_TOP = 1.98                      # scaled
CL_PR = -2.0                        # 2'-0" from the new backwall face
KEY = (0.30, 0.67, 0.29)            # keyway as drawn here, scaled
DG = 1.75                           # 1'-9" (TYP.) embedment
dots = [6.03, 5.02, 4.02, 3.02, 2.03, 1.03]
decode = lambda size, seq, north: f"#{size}, Begin Abutment (south), galvanized, seq. {seq} (north abutment: {north})"

proposed = {
  "id": "proposed", "type": "section", "image": 2,
  "title": "PROPOSED ABUTMENT BACKWALL SECTION (SECTION A-A / SECTION B-B)",
  "anchor": {"ref": "cl-brg-ex", "self": "cl-brg-pr"},
  "elements": [
    {"id": "ex-stem", "name": "Existing abutment stem", "material": "concrete", "phase": "existing",
     "outline": outline((-FT(20) + CL_PR, -2.73, S), (1.0, -2.73, S), (1.0, 0, L), (-FT(20) + CL_PR, 0, L))},
    {"id": "new-backwall", "name": "Replaced abutment backwall", "note": "ITEM 555.09", "material": "concreteNew", "phase": "new",
     "outline": outline((0, 0, S), (KEY[0], 0, S), (KEY[0], KEY[2], S), (KEY[1], KEY[2], S), (KEY[1], 0, L), (1.0, 0, S), (1.0, BW_TOP, L), (0, BW_TOP, S))},
    {"id": "pedestal", "name": "New pedestal", "note": "SEE NOTE 3", "material": "concreteNew", "phase": "new",
     "outline": outline((CL_PR - FT(20), 0, L), (0, 0, S), (0, PED_TOP, L), (CL_PR - FT(20), PED_TOP, S))},
    {"id": "deck-slab", "name": "Concrete deck slab", "material": "concrete", "phase": "existing", "continues": "start",
     "outline": outline((-4.25, DECK_SOFFIT, S), (TAPER_START, DECK_SOFFIT, S), (TAPER_END, BW_TOP, L), (0.5, BW_TOP, L), (0.5, SLAB_TOP, S), (-4.25, SLAB_TOP, L))},
    {"id": "approach-slab", "name": "New approach slab", "material": "concreteNew", "phase": "new", "continues": "end",
     "outline": outline((0.5, BW_TOP, S), (3.08, BW_TOP, L), (3.08, SLAB_TOP, S), (0.5, SLAB_TOP, L))},
  ],
  "annotations": [
    {"id": "cl-brg-pr", "kind": "centerline", "label": "℄ expansion bearings", "path": [V(CL_PR, 0), V(CL_PR, 3.3, S)]},
    {"id": "cj", "kind": "constructionJoint", "label": "℄ formed construction joint", "path": [V(0.5, BW_TOP), V(0.5, SLAB_TOP)]},
    {"id": "strip", "kind": "other", "label": "Hatched strip at the slab underside (not labeled here)", "phase": "new", "path": [V(TAPER_END, 6.34, S), V(1.37, 6.34, S)]},
    {"id": "saw-pr", "kind": "sawCut", "label": "Saw cut line (typ.)", "phase": "remove", "path": [V(1.0, 0.05, S), V(1.0, -NOTCH_D, S)]},
    {"id": "waterstop", "kind": "waterstop", "label": "Type \"D\" waterstop", "path": [V(0.97, 0.05, S), V(0.97, 0.2, S)]},
  ],
  "bars": [
    {"id": "b-4bag03", "mark": "4BAG03", "size": 4, "decoded": decode(4, '03', '4EAG03'), "spacing": {"value": 1.0, "label": "1-0\""},
     "points": [P(0.11, 5.12), P(0.11, 6.12), P(0.87, 6.12), P(0.87, 5.12)]},
    {"id": "b-5bag01", "mark": "5BAG01", "size": 5, "decoded": decode(5, '01', '5EAG01'), "spacing": {"value": 0.75, "label": "0-9\""},
     "points": [P(0.18, 0), P(0.18, 6.12)]},
    {"id": "b-5bag04", "mark": "5BAG04", "size": 5, "decoded": decode(5, '04', '5EAG04'), "endOn": True, "spacing": {"value": 1.0, "label": "1'-0\""},
     "points": [P(u, v) for u in (0.30, 0.70) for v in dots]},
    {"id": "b-7bag02", "mark": "7BAG02", "size": 7, "decoded": decode(7, '02', '7EAG02'), "spacing": {"value": 1.0, "label": "1'-0\""},
     "points": [P(0.80, 0), P(0.80, 6.12)]},
    {"id": "dg-front", "label": "Drill and grout vertical bars (ITEM 586.0201)", "embedment": {"value": DG, "label": "1'-9\" (TYP.)"},
     "points": [P(0.18, 0), P(0.18, -DG)]},
    {"id": "dg-rear", "label": "Drill and grout vertical bars with pullout test (ITEM 586.0301)", "embedment": {"value": DG, "label": "1'-9\" (TYP.)"},
     "points": [P(0.80, 0), P(0.80, -DG)]},
  ],
  "dimensions": [
    {"id": "cj-66", "axis": "u", "line": 7.75, "points": [P(0, BW_TOP), P(0.5, BW_TOP), P(1.0, BW_TOP)], "values": [0.5, 0.5], "labels": ["6\"", "6\""]},
    {"id": "taper-3", "axis": "u", "line": 6.9, "points": [P(TAPER_END, BW_TOP), P(0, BW_TOP)], "values": [r6(FT(3))], "labels": ["3\""]},
    {"id": "deck-95", "axis": "v", "line": -4.0, "points": [P(-3.6, DECK_SOFFIT), P(-3.6, SLAB_TOP)], "values": [r6(FT(9.5))], "labels": ["9½\""]},
    {"id": "deck-25", "axis": "v", "line": -1.2, "points": [P(TAPER_START, DECK_SOFFIT), P(TAPER_END, BW_TOP)], "values": [r6(FT(2.5))], "labels": ["2½\""]},
    {"id": "slab-1", "axis": "v", "line": 3.4, "points": [P(3.0, BW_TOP), P(3.0, SLAB_TOP)], "values": [1.0], "labels": ["1'-0\""]},
    {"id": "bw-1", "axis": "u", "line": 3.6, "points": [P(0, 3.32), P(1.0, 3.32)], "values": [1.0], "labels": ["1'-0\""]},
    {"id": "ped-dims", "axis": "u", "line": 2.75, "points": [P(CL_PR - FT(20), PED_TOP), P(CL_PR, PED_TOP), P(0, PED_TOP)], "values": [r6(FT(20)), 2.0], "labels": ["1'-8\"", "2'-0\""]},
    {"id": "dg-emb", "axis": "v", "line": -0.6, "points": [P(0.18, 0), P(0.18, -DG)], "values": [DG], "labels": ["1'-9\" (TYP.)"]},
  ],
  "flags": [
    {"id": "st45", "at": P(0.5, 6.95), "text": "The slab ends, backwall top and the hatched strip inside the dashed box are detailed on DWG ST-45 (jointless abutment, Note 6); the strip isn't labeled on this sheet."},
    {"id": "keyway", "at": P(0.48, 0.5), "text": "Keyway: drawn here about 4\" wide and 3 1/2\" deep (scaled); its dimensions are in the keyway detail on this sheet."},
    {"id": "pedestal-flag", "at": P(-1.8, 1.0), "text": "New pedestal: its height and details are on DWG ST-23 to ST-25 (Note 3); the height here is scaled."},
    {"id": "waterstop-flag", "at": P(1.15, 0.3), "text": "Type \"D\" waterstop: its size is in the Type D waterstop detail on this sheet, so it is drawn as a line."},
    {"id": "deck-phase", "at": P(-2.6, 6.95), "text": "Concrete deck slab: the sheet doesn't say whether it is existing or new; shown as existing."},
    {"id": "emb-note", "at": P(0.5, -1.0), "text": "The 1'-9\" drill-and-grout embedment is for estimating only; the contractor's engineer sets the development length (Note 7)."},
  ],
  "references": [
    {"id": "ref-st45", "text": "SEE NOTE 6", "target": "Jointless abutment detail, DWG ST-45", "flag": "st45"},
    {"id": "ref-keyway", "text": "SEE KEYWAY DETAIL", "target": "Keyway detail on ST-26", "flag": "keyway"},
    {"id": "ref-pedestal", "text": "NEW PEDESTAL (SEE NOTE 3)", "target": "Pedestal details, DWG ST-23 to ST-25", "flag": "pedestal-flag"},
    {"id": "ref-waterstop", "text": "TYPE \"D\" WATERSTOP", "target": "Type D waterstop detail on ST-26", "flag": "waterstop-flag"},
  ],
  "callouts": [
    {"text": "℄ FORMED CONSTRUCTION JOINT", "status": "labeled", "ids": ["cj"]},
    {"text": "CONCRETE DECK SLAB", "status": "modeled", "ids": ["deck-slab", "deck-phase"]},
    {"text": "BRIDGE BEGINS/ENDS TOP OF FINISHED ROADWAY EL. VARIES", "status": "labeled", "ids": ["cj"]},
    {"text": "NEW APPROACH SLAB", "status": "modeled", "ids": ["approach-slab"]},
    {"text": "6\" 6\"", "status": "labeled", "ids": ["cj-66"]},
    {"text": "3\"", "status": "labeled", "ids": ["taper-3"]},
    {"text": "9½\"", "status": "labeled", "ids": ["deck-95"]},
    {"text": "2½\"", "status": "labeled", "ids": ["deck-25"]},
    {"text": "1'-0\"", "status": "labeled", "ids": ["slab-1"]},
    {"text": "SEE NOTE 6", "status": "flagged", "ids": ["st45"]},
    {"text": "4BAG03 @ 1-0\" (SOUTH ABUTMENT) 4EAG03 @ 1-0\" (NORTH ABUTMENT)", "status": "labeled", "ids": ["b-4bag03"]},
    {"text": "5BAG01 @ 0-9\" (SOUTH ABUTMENT) 5EAG01 @ 0-9\" (NORTH ABUTMENT)", "status": "labeled", "ids": ["b-5bag01"]},
    {"text": "5BAG04 @ 1'-0\" (SOUTH ABUTMENT) 5EAG04 @ 1-0\" (NORTH ABUTMENT)", "status": "labeled", "ids": ["b-5bag04"]},
    {"text": "REPLACED ABUTMENT BACKWALL ITEM 555.09", "status": "modeled", "ids": ["new-backwall"]},
    {"text": "1'-0\"", "status": "labeled", "ids": ["bw-1"]},
    {"text": "℄ EXPANSION BEARINGS", "status": "labeled", "ids": ["cl-brg-pr"]},
    {"text": "1'-8\" 2'-0\"", "status": "labeled", "ids": ["ped-dims"]},
    {"text": "NEW PEDESTAL (SEE NOTE 3)", "status": "modeled", "ids": ["pedestal", "pedestal-flag"]},
    {"text": "7BAG02 @ 1'-0\" (SOUTH ABUTMENT) 7EAG02 @ 1'-0\" (NORTH ABUTMENT)", "status": "labeled", "ids": ["b-7bag02"]},
    {"text": "SEE KEYWAY DETAIL", "status": "flagged", "ids": ["keyway", "new-backwall"]},
    {"text": "SAW CUT LINE (TYP.)", "status": "labeled", "ids": ["saw-pr"]},
    {"text": "TYPE \"D\" WATERSTOP", "status": "flagged", "ids": ["waterstop", "waterstop-flag"]},
    {"text": "DRILL AND GROUT VERTICAL BARS WITH PULLOUT TEST (ITEM 586.0301) SEE NOTE 4 & NOTE 7", "status": "labeled", "ids": ["dg-rear"]},
    {"text": "1'-9\" (TYP.)", "status": "labeled", "ids": ["dg-emb"]},
    {"text": "DRILL AND GROUT VERTICAL BARS (ITEM 586.0201)", "status": "labeled", "ids": ["dg-front"]},
  ],
}

new_bars = ["b-4bag03", "b-5bag01", "b-5bag04", "b-7bag02"]
notes = {
  "id": "notes", "type": "notes", "image": 3, "title": "NOTES and LEGEND",
  "flags": [{"id": "note2", "text": "Abutment reinforcing plans and elevations are on DWG ST-15 and ST-21 (Note 2), not on these crops."}],
  "references": [{"id": "ref-note2", "text": "SEE DWG. ST-15, ST-21", "target": "Abutment reinforcing plans and elevations, DWG ST-15 and ST-21", "flag": "note2"}],
  "callouts": [
    {"text": "1. ALL REINFORCEMENT SHOWN TO BE PAID FOR UNDER ITEM 556.0203 - GALVANIZED BAR REINFORCEMENT FOR STRUCTURES UNLESS OTHERWISE NOTED.", "status": "labeled", "ids": new_bars},
    {"text": "2. FOR ABUTMENT REINFORCING PLANS AND ELEVATIONS, SEE DWG. ST-15, ST-21.", "status": "flagged", "ids": ["note2"]},
    {"text": "3. FOR NEW PEDESTAL DETAILS AND ELEVATIONS, SEE DWG. ST-23, ST-24, ST-25.", "status": "flagged", "ids": ["pedestal-flag"]},
    {"text": "4. NEW DRILL AND GROUT VERTICAL REINFORCEMENT AT REAR FACE SHALL BE PLACED BETWEEN EXISTING VERTICAL BARS.", "status": "labeled", "ids": ["dg-rear"]},
    {"text": "5. ALL REINFORCEMENT SHALL HAVE 2\" COVER UNLESS OTHERWISE NOTED.", "status": "labeled", "ids": ["b-5bag01", "b-7bag02"]},
    {"text": "6. SEE JOINTLESS ABUTMENT DETAIL ON DWG. ST-45.", "status": "flagged", "ids": ["st45"]},
    {"text": "7. THE EMBEDMENT DEPTH SHOWN IN THE PLANS FOR DRILLING AND GROUTING IS FOR ESTIMATING PURPOSES ONLY. ...", "status": "flagged", "ids": ["emb-note"]},
    {"text": "LEGEND: ITEM 580.01 REMOVAL OF STRUCTURAL CONCRETE", "status": "modeled", "ids": ["ex-backwall"]},
  ],
}

bar_legend = {
  "id": "bar-legend", "type": "barList", "image": 4, "title": "EXPLANATION OF BAR MARK (ST-61)",
  "callouts": [
    {"text": "THE FIRST CHARACTER (NUMBER) INDICATES BAR SIZE. THE SECOND CHARACTER (ALPHABET) INDICATES STRUCTURAL UNIT. THE FOURTH CHARACTER 'G' DENOTES GALVANIZED REBAR. THE FIFTH CHARACTER (NUMBER) DENOTES SEQUENTIAL LISTING OF BAR MARKS.", "status": "labeled", "ids": new_bars},
    {"text": "BA - BEGIN ABUTMENT (SOUTH ABUTMENT)", "status": "labeled", "ids": new_bars},
    {"text": "EA - END ABUTMENT (NORTH ABUTMENT)", "status": "labeled", "ids": new_bars},
  ],
}

out = {"title": "ST-26 Proposed backwall sections (south abutment)", "views": [existing, proposed, notes, bar_legend]}
path = os.path.join(HERE, 'test1-st26.json')
json.dump(out, open(path, 'w'), indent=2, ensure_ascii=False)
print("wrote", path)
