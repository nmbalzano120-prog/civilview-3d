"""Builds the generalization-set golden models (tests/fixtures/generalization/*.json) from the sheets in
fixtures/2-generalization-set.pdf. Run: python3 tests/fixtures/gen_generalization.py

Each model is one detail per sheet, chosen for what that sheet tests (see tests/fixtures/README.md).
Dimensions and labels only: no images, seals or names. Values without a dimension are scaled off the
sheet and marked "scaled"; most of these details are NOT TO SCALE, so those are also flagged.
"""
import json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'generalization')
FT = lambda inch: inch / 12
r6 = lambda x: round(x, 6)
P = lambda u, v: [r6(u), r6(v)]
L, D, S = 'labeled', 'derived', 'scaled'

def V(u, v, c=L):
    return {"at": P(u, v), "conf": c}

def outline(*pts):
    return [V(*p) for p in pts]

def rect(u0, v0, u1, v1, c=L):
    return outline((u0, v0, c), (u1, v0, c), (u1, v1, c), (u0, v1, c))

def line(*pts):
    return [{"at": P(u, v)} for (u, v) in pts]

def el(id, name, material, phase, ol, **kw):
    return {"id": id, "name": name, "material": material, "phase": phase, "outline": ol, **kw}

def dim(id, axis, pts, values, labels, **kw):
    return {"id": id, "axis": axis, "points": [P(*p) for p in pts], "values": [r6(x) for x in values], "labels": labels, **kw}

def co(text, status, *ids):
    return {"text": text, "status": status, "ids": list(ids)}

def write(name, model):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name + '.json'), 'w') as f:
        json.dump(model, f, indent=1, ensure_ascii=False)
        f.write('\n')

# ---------------------------------------------------------------- 1. ST-27 concrete surface repair, Section A-A
# v = 0 at the exposed face (drawn at the bottom), u from the left break. NOT TO SCALE: depths scaled.
BAR_V, CAV = 0.17, 0.17 + FT(1.5)
write('st27-surface-repair', {"title": "Concrete surface repair, Section A-A (ST-27)", "views": [{
  "id": "a-a", "type": "section", "image": 1, "title": "SECTION A-A", "scale": "NOT TO SCALE",
  "elements": [
    el("sound", "Sound concrete", "concrete", "existing",
       outline((0, 0, S), (0.25, 0, S), (0.25, CAV, S), (3.75, CAV, S), (3.75, 0, S), (4, 0, S), (4, 1.5, S), (0, 1.5, S)), continues="both"),
    el("unsound", "Unsound concrete", "concrete", "remove", rect(0.25, 0, 3.75, CAV, S), note="REMOVE UNSOUND CONCRETE, ITEM 582.06"),
    el("repair", "Class 'D' structural concrete", "concreteNew", "new", rect(0.25, 0, 3.75, CAV, S), note="ITEM 582.06"),
  ],
  "annotations": [
    {"id": "saw-l", "kind": "sawCut", "label": "1 INCH SAWCUT (TYP.)", "phase": "remove", "path": line((0.25, 0), (0.25, FT(1)))},
    {"id": "saw-r", "kind": "sawCut", "label": "1 INCH SAWCUT (TYP.)", "phase": "remove", "path": line((3.75, 0), (3.75, FT(1)))},
  ],
  "bars": [
    {"id": "ex-bars", "label": "Existing reinforcement", "endOn": True, "points": [P(0.7, BAR_V), P(1.5, BAR_V), P(3.3, BAR_V)], "phase": "existing"},
    {"id": "new-bar", "label": "New rebar, where required", "points": [P(1.9, BAR_V), P(3.0, BAR_V)], "phase": "new"},
  ],
  "dimensions": [dim("cover", "v", [(2.5, BAR_V), (2.5, CAV)], [FT(1.5)], ['1 1/2" MIN.'], conf=L)],
  "flags": [
    {"id": "f-nts", "text": "NOT TO SCALE: the removal depth and cavity edges are scaled; the extent of removal is set in the field (Notes 3 and 4).", "at": P(2, -0.4)},
    {"id": "f-note6", "text": "Surface cleaning and preparation: Note 6 on ST-27 (not cropped).", "at": P(2, 0.6)},
  ],
  "callouts": [
    co("REMOVE UNSOUND CONCRETE. REPLACE WITH CLASS 'D' STRUCTURAL CONCRETE, ITEM 582.06.", "modeled", "unsound", "repair"),
    co("SOUND CONCRETE", "modeled", "sound"),
    co('1 1/2" MIN.', "labeled", "cover"),
    co('EDGES OF CONCRETE REMOVAL SHALL BE "DOVETAILED" TO CREATE A GREATER BASE CAVITY.', "flagged", "f-nts"),
    co("1 INCH SAWCUT (TYP.) UNDER ITEM 582.06.", "labeled", "saw-l", "saw-r"),
    co("NEW REBAR, WHERE REQUIRED, SHALL BE REPLACED OF LIKE SIZE AND GALVANIZED, SPLICED (TIED OR WELDED AOBE) TO EXISTING BARS AND PAID FOR UNDER ITEM 556.0203.", "labeled", "new-bar"),
    co("ALL SURFACES SHALL BE CLEANED AND PREPARED AS DESCRIBED IN NOTE #6 BELOW. THE COST FOR THIS WORK TO BE INCLUDED IN THE PRICE BID FOR ITEM 582.06.", "flagged", "f-note6"),
    co("EXISTING REINFORCEMENT TO BE CLEANED UNDER ITEM 582.06.", "labeled", "ex-bars"),
  ],
  "references": [{"id": "r-note6", "text": "NOTE #6 BELOW", "target": "Concrete repair Note 6 on ST-27", "flag": "f-note6"}],
}]})

# ---------------------------------------------------------------- 2. ST-21 north abutment plan and elevation
# Plan: u east along the backwall face, v north; u = 0 at the construction joint (Stage 3 west, Stage 2 east).
# Elevation: unfolded along the backwall face line, which starts at u = -49; v = 0 at EL. 194.45 (bridge seat).
SKEW = math.radians(26 + 46 / 60 + 15 / 3600)  # 26°46'15"
K = math.tan(SKEW) * 1.0                       # end offset across the 1'-0" backwall
W_SEG, SB_SEG, NB_SEG, E_SEG = 9 + FT(5.375), 38 + FT(1.25), 34 + FT(5.375), 3 + FT(6.625)
X_W, X_SB, X_NB, X_E = -(W_SEG + SB_SEG), -SB_SEG, NB_SEG, NB_SEG + E_SEG
S0 = -49.0                                     # start of the backwall face line
s = lambda u: u - S0
SEAT = 194.45
TOP = lambda el_: el_ - SEAT
G8_U = 1 + FT(6.875)
G7_U = G8_U - (9 + FT(5.5))
PED_V0, PED_V1, PED_H = -(3 + FT(8)), -(1 + FT(8)), 0.42
sk = (math.sin(SKEW), math.cos(SKEW))
write('st21-abutment-stages', {"title": "North abutment plan and elevation (ST-21)", "views": [
  {"id": "plan", "type": "plan", "image": 1, "title": "PLAN", "scale": '1" = 10\'',
   "elements": [
     el("bw3", "Proposed backwall (Stage 3)", "concreteNew", "new", outline((X_W, 0, L), (0, 0, D), (0, 1, L), (X_W - K, 1, D)), note="ITEM 555.09"),
     el("bw2", "Proposed backwall (Stage 2)", "concreteNew", "new", outline((0, 0, L), (X_E, 0, D), (X_E + K, 1, L), (0, 1, D)), note="ITEM 555.09"),
     el("g7", "Proposed pedestal G7", "concreteNew", "new", rect(G7_U, PED_V0, G7_U + 4, PED_V1, S)),
     el("g8", "Proposed pedestal G8", "concreteNew", "new", rect(G8_U, PED_V0, G8_U + 4, PED_V1, S)),
   ],
   "annotations": [
     {"id": "bw-face", "kind": "edge", "label": "Backwall face", "path": line((S0, 0), (X_E + 1, 0))},
     {"id": "cj", "kind": "constructionJoint", "label": "CONSTRUCTION JOINT", "path": line((0, 0), (0, 1))},
     {"id": "stage", "kind": "limit", "label": "STAGE 3 RECONSTRUCTION | STAGE 2 RECONSTRUCTION", "path": line((0, 1), (0, 5))},
     {"id": "ws", "kind": "waterstop", "label": 'TYPE "D" WATERSTOP', "path": line((0, 0.3), (0, 0.7))},
     {"id": "sb", "kind": "centerline", "label": "SOUTHBOUND STATION LINE, TGL, AND HCL", "path": line((X_SB - 5 * sk[0], -5 * sk[1]), (X_SB + 5 * sk[0], 5 * sk[1]))},
     {"id": "skew", "kind": "other", "label": "26°46'15\" SKEW", "path": line((X_E, 0), (X_E + 3 * sk[0], 3 * sk[1]))},
   ],
   "dimensions": [
     dim("bw-thk", "v", [(20, 0), (20, 1)], [1], ["1'-0\""], conf=L),
     dim("g8-off", "u", [(0, 0), (G8_U, PED_V1)], [G8_U], ["1'-6⅞\""], conf=L, line=-5),
     dim("ped-w", "u", [(G8_U, PED_V0), (G8_U + 4, PED_V0)], [4], ["4'-0\" (TYP.)"], conf=L, line=-5),
   ],
   "flags": [{"id": "f-peds", "text": "Pedestals G1–G6 and G9–G14 are drawn like G7 and G8 on the sheet; this model keeps the two either side of the construction joint.", "at": P(0, -6)}],
   "callouts": [
     co("STAGE 3 RECONSTRUCTION", "labeled", "stage"), co("STAGE 2 RECONSTRUCTION", "labeled", "stage"),
     co("CONSTRUCTION JOINT", "labeled", "cj"), co('TYPE "D" WATERSTOP', "labeled", "ws"),
     co("26°46'15\" SKEW", "labeled", "skew"), co("SOUTHBOUND STATION LINE, TGL, AND HCL", "labeled", "sb"),
     co("1'-0\"", "labeled", "bw-thk"), co("1'-6⅞\"", "labeled", "g8-off"), co("4'-0\" (TYP.)", "labeled", "ped-w"),
     co("G7", "modeled", "g7"), co("G8", "modeled", "g8"),
   ]},
  {"id": "elev", "type": "elevation", "image": 1, "title": "ELEVATION", "anchor": {"ref": "bw-face"},
   "elements": [
     el("bw3", "Proposed backwall (Stage 3)", "concreteNew", "new",
        outline((s(X_W - K), 0, D), (s(0), 0, L), (s(0), TOP(200.8), L), (s(X_SB), TOP(201.61), L), (s(X_W), TOP(201.21), L), (s(X_W - K), TOP(201.21), D))),
     el("bw2", "Proposed backwall (Stage 2)", "concreteNew", "new",
        outline((s(0), 0, L), (s(X_E + K), 0, D), (s(X_E + K), TOP(200.81), D), (s(X_E), TOP(200.81), L), (s(X_NB), TOP(201.32), L), (s(0), TOP(200.8), L))),
     el("g7", "Proposed pedestal G7", "concreteNew", "new", rect(s(G7_U), 0, s(G7_U + 4), PED_H, S)),
     el("g8", "Proposed pedestal G8", "concreteNew", "new", rect(s(G8_U), 0, s(G8_U + 4), PED_H, S)),
   ],
   "annotations": [{"id": "cj-e", "kind": "constructionJoint", "label": "CONSTRUCTION JOINT", "path": line((s(0), 0), (s(0), TOP(200.8)))}],
   "dimensions": [dim("limits", "u", [(s(X_W), TOP(201.21)), (s(X_SB), TOP(201.61)), (s(0), TOP(200.8)), (s(X_NB), TOP(201.32)), (s(X_E), TOP(200.81))],
                      [W_SEG, SB_SEG, NB_SEG, E_SEG], ["9'-5⅜\"", "38'-1¼\"", "34'-5⅜\"", "3'-6⅝\""], conf=L, line=9)],
   "levels": [
     {"id": "el-w", "at": P(s(X_W), TOP(201.21)), "label": "E.L. 201.21"},
     {"id": "el-sb", "at": P(s(X_SB), TOP(201.61)), "label": "CROWN ELEVATION (S.B.) 201.61"},
     {"id": "el-cj", "at": P(s(0), TOP(200.8)), "label": "E.L. 200.8"},
     {"id": "el-nb", "at": P(s(X_NB), TOP(201.32)), "label": "CROWN ELEVATION (N.B.) 201.32"},
     {"id": "el-e", "at": P(s(X_E), TOP(200.81)), "label": "E.L. 200.81"},
     {"id": "el-seat", "at": P(s(G8_U), 0), "label": "EL. 194.45"},
   ],
   "flags": [{"id": "f-ped-h", "text": "Pedestal heights are scaled here; the proposed heights are in the pedestal elevation tables (ST-24, ST-25).", "at": P(s(G8_U + 2), 1.2)}],
   "callouts": [
     co("LIMITS FOR REMOVAL OF EXISTING BACKWALL ITEM 580.01 AND ITEM 555.09 (PROPOSED BACKWALL) SEE NOTE 5.", "labeled", "limits"),
     co("CROWN ELEVATION (S.B.) 201.61", "labeled", "el-sb"), co("CROWN ELEVATION (N.B.) 201.32", "labeled", "el-nb"),
     co("E.L. 201.21", "labeled", "el-w"), co("E.L. 200.8", "labeled", "el-cj"), co("E.L. 200.81", "labeled", "el-e"), co("EL. 194.45", "labeled", "el-seat"),
     co("PROPOSED PEDESTAL (TYP.)", "modeled", "g7", "g8"), co("NEW ABUTMENT BACKWALL", "modeled", "bw3", "bw2"),
     co("CONSTRUCTION JOINT", "labeled", "cj-e"),
   ],
   "references": [{"id": "r-tables", "text": "PROPOSED PEDESTAL (TYP.)", "target": "Pedestal elevation tables, DWG ST-24 and ST-25", "flag": "f-ped-h"}]},
]})

# ---------------------------------------------------------------- 3. ST-24 pedestals G2 through G13, south abutment (proposed)
# Plan: u east, v north, v = 0 at the backwall face. Elevation along the bearing line; v = 0 at the top of the bridge seat.
H3 = 1.0
PV0, PV1 = -(3 + FT(8)), 0.0
CLV = PV0 + (1 + FT(8))
s3 = lambda u: u + 3
write('st24-pedestal', {"title": "Pedestal G2 through G13, south abutment (ST-24)", "views": [
  {"id": "plan", "type": "plan", "image": 1, "title": "PLAN (PROPOSED)",
   "elements": [el("ped", "Proposed pedestal", "concreteNew", "new", rect(-2, PV0, 2, PV1))],
   "annotations": [
     {"id": "cl-brg", "kind": "centerline", "label": "℄ BEARING", "path": line((-3, CLV), (3, CLV))},
     {"id": "bw", "kind": "edge", "label": "BACKWALL", "path": line((-3, 0), (3, 0))},
     {"id": "seat", "kind": "edge", "label": "BRIDGE SEAT", "path": line((-3, PV0 - 0.5), (3, PV0 - 0.5))},
   ],
   "dimensions": [
     dim("w", "u", [(-2, PV0), (2, PV0)], [4], ["4'-0\""], conf=L, line=PV0 - 1),
     dim("left", "v", [(-2, PV0), (-2, CLV), (-2, PV1)], [1 + FT(8), 2], ["1'-8\"", "2'-0\""], conf=L, line=-3),
     dim("right", "v", [(2, PV0), (2, PV1)], [3 + FT(8)], ["3'-8\""], conf=L),
   ],
   "callouts": [co("BACKWALL", "labeled", "bw"), co("BRIDGE SEAT", "labeled", "seat"), co("4'-0\"", "labeled", "w"),
                co("2'-0\"", "labeled", "left"), co("1'-8\"", "labeled", "left"), co("3'-8\"", "labeled", "right")]},
  {"id": "elev", "type": "elevation", "image": 2, "title": "ELEVATION G2 THROUGH G13 PEDESTAL (SOUTH ABUTMENT)", "anchor": {"ref": "cl-brg"},
   "elements": [el("ped", "Proposed pedestal", "concreteNew", "new", outline((s3(-2), 0), (s3(2), 0), (s3(2), H3, S), (s3(-2), H3, S)))],
   "annotations": [{"id": "seat-top", "kind": "edge", "label": "Top of bridge seat", "path": line((0, 0), (6, 0))}],
   "bars": [
     {"id": "dowels", "mark": "5BAG07", "size": 5, "points": [P(s3(-1.75), -1.5), P(s3(-1.75), H3 - FT(2))], "embedment": {"value": 1.5, "label": "1'-6\" EMB. (TYP. FOR ABUTMENT)"}},
     {"id": "hoops", "mark": "6BAG06", "size": 6, "points": [P(s3(-1.83), H3 - FT(3)), P(s3(1.83), H3 - FT(3))]},
   ],
   "dimensions": [
     dim("emb", "v", [(s3(-1.75), -1.5), (s3(-1.75), 0)], [1.5], ["1'-6\" EMB. (TYP. FOR ABUTMENT)"], conf=L),
     dim("h", "v", [(s3(2), 0), (s3(2), H3)], [H3], ["H"], conf=S),
   ],
   "flags": [
     {"id": "f-h", "text": "H varies from G2 to G13: see the abutment pedestal elevation table on ST-24. Drawn at a scaled height.", "at": P(s3(2.5), H3)},
     {"id": "f-hoops", "text": "Number of hoops: see the pedestal hoop table on ST-24.", "at": P(s3(-2.5), H3 / 2)},
   ],
   "callouts": [
     co("H (SEE ABUTMENT PEDESTAL ELEVATION TABLE)", "flagged", "f-h"), co("SEE PEDESTAL HOOP TABLE FOR NUMBER OF HOOPS", "flagged", "f-hoops"),
     co("1'-6\" EMB. (TYP. FOR ABUTMENT)", "labeled", "emb", "dowels"), co("5BAG07", "labeled", "dowels"), co("6BAG06", "labeled", "hoops"),
   ],
   "references": [
     {"id": "r-h", "text": "H (SEE ABUTMENT PEDESTAL ELEVATION TABLE)", "target": "Abutment pedestal elevation table on ST-24", "flag": "f-h"},
     {"id": "r-hoops", "text": "SEE PEDESTAL HOOP TABLE", "target": "Pedestal hoop table on ST-24", "flag": "f-hoops"},
   ]},
]})

# ---------------------------------------------------------------- 4. ST-25 G1 pedestal, north abutment (proposed): a skewed pentagon
# Plan: u east, v north. P4 (bottom right) at the origin, P5 above it on the backwall line, P3 left of it.
# The two long sides are square to each other; their lengths come from the aligned dimensions.
A_TOP, A_LEFT, A_LOW, A_BOT, A_RIGHT = 3 + FT(8.25), 4 + FT(8.25), 2 + FT(5.5), 3 + FT(1.75), 3 + FT(8)
P4, P5, P3 = (0.0, 0.0), (0.0, A_RIGHT), (-A_BOT, 0.0)

def pent(phi):
    """phi: direction of the top side from P5 to P1; the left side turns 90° anticlockwise from it."""
    p1 = (P5[0] + A_TOP * math.cos(phi), P5[1] + A_TOP * math.sin(phi))
    p2 = (p1[0] + A_LEFT * math.cos(phi + math.pi / 2), p1[1] + A_LEFT * math.sin(phi + math.pi / 2))
    return p1, p2

def gap(phi):
    _, p2 = pent(phi)
    return math.hypot(p2[0] - P3[0], p2[1] - P3[1]) - A_LOW

lo, hi = math.radians(120), math.radians(175)
for _ in range(200):
    mid = (lo + hi) / 2
    if (gap(lo) < 0) == (gap(mid) < 0): lo = mid
    else: hi = mid
P1, P2 = pent((lo + hi) / 2)
pts4 = [P4, P5, P1, P2, P3]
umin4 = min(p[0] for p in pts4)
SEAT4 = -0.6
s4 = lambda u: u - (umin4 - 1)
write('st25-pedestal-skewed', {"title": "G1 pedestal, north abutment (ST-25)", "views": [
  {"id": "plan", "type": "plan", "image": 1, "title": "PLAN (PROPOSED)",
   "elements": [el("ped", "Proposed pedestal G1", "concreteNew", "new", outline((*P4, L), (*P5, D), (*P1, D), (*P2, D), (*P3, L)))],
   "annotations": [
     {"id": "bw", "kind": "edge", "label": "BACKWALL", "path": line((umin4 - 1, A_RIGHT), (1.5, A_RIGHT))},
     {"id": "seat", "kind": "edge", "label": "BRIDGE SEAT", "path": line((umin4 - 1, SEAT4), (1.5, SEAT4))},
   ],
   "dimensions": [
     dim("top", "aligned", [P5, P1], [A_TOP], ["3'-8¼\""], conf=L, line=0.6),
     dim("left", "aligned", [P1, P2], [A_LEFT], ["4'-8¼\""], conf=L, line=0.6),
     dim("low", "aligned", [P2, P3], [A_LOW], ["2'-5½\""], conf=L, line=0.6),
     dim("bot", "u", [P3, P4], [A_BOT], ["3'-1¾\""], conf=L, line=-1),
     dim("right", "v", [P4, P5], [A_RIGHT], ["3'-8\""], conf=L, line=1.2),
   ],
   "flags": [{"id": "f-bolts", "text": "Bearing anchor bolt layout: see the table on DWG ST-16 (Note 4).", "at": P(-1.5, 1.5)}],
   "callouts": [co("3'-8¼\"", "labeled", "top"), co("4'-8¼\"", "labeled", "left"), co("2'-5½\"", "labeled", "low"),
                co("3'-1¾\"", "labeled", "bot"), co("3'-8\"", "labeled", "right"), co("BACKWALL", "labeled", "bw"), co("BRIDGE SEAT", "labeled", "seat"),
                co("BEARING ANCHOR BOLT (TYP.)", "flagged", "f-bolts")],
   "references": [{"id": "r-bolts", "text": "BEARING ANCHOR BOLT (TYP.)", "target": "Anchor bolt layout table, DWG ST-16", "flag": "f-bolts"}]},
  {"id": "elev", "type": "elevation", "image": 2, "title": "ELEVATION G1 PEDESTAL (NORTH ABUTMENT)", "anchor": {"ref": "seat"},
   "elements": [el("ped", "Proposed pedestal G1", "concreteNew", "new", outline((s4(umin4), 0, D), (s4(0), 0, D), (s4(0), 1.0, S), (s4(umin4), 1.0, S)))],
   "dimensions": [dim("h", "v", [(s4(0), 0), (s4(0), 1.0)], [1.0], ["H"], conf=S)],
   "flags": [{"id": "f-h", "text": "H: see the abutment pedestal elevation table on ST-25. Drawn at a scaled height.", "at": P(s4(0) + 0.5, 1.0)}],
   "callouts": [co("H (SEE ABUTMENT PEDESTAL ELEVATION TABLE) (TYP.)", "flagged", "f-h")],
   "references": [{"id": "r-h", "text": "H (SEE ABUTMENT PEDESTAL ELEVATION TABLE)", "target": "Abutment pedestal elevation table on ST-25", "flag": "f-h"}]},
]})

# ---------------------------------------------------------------- 5. ST-23 fascia pier pedestal (proposed)
# Plan: u along the pier cap, v across it; ℄ girder at u = 0, ℄ bearing at v = 0. Elevation along the cap face.
CAPV = -2.6
s5 = lambda u: u + 3
TH = math.radians(25 + 30 / 60 + 9 / 3600)
write('st23-pier-pedestal', {"title": "Fascia pier pedestal (ST-23)", "views": [
  {"id": "plan", "type": "plan", "image": 1, "title": "PLAN (FASCIA PEDESTAL)",
   "elements": [el("ped", "Proposed pedestal", "concreteNew", "new", rect(-(2 + FT(3)), -2, 2, 2))],
   "annotations": [
     {"id": "cl-g", "kind": "centerline", "label": "℄ GIRDER", "path": line((0, -3), (0, 3))},
     {"id": "cl-b", "kind": "centerline", "label": "℄ BEARING", "path": line((-3, 0), (3, 0))},
     {"id": "skew", "kind": "other", "label": "25°30'9\" SKEW (TYP.)", "path": line((0, 0), (1.6 * math.cos(TH), 1.6 * math.sin(TH)))},
     {"id": "cap", "kind": "edge", "label": "FACE OF PIER CAP", "path": line((-3, CAPV), (3, CAPV))},
   ],
   "dimensions": [
     dim("u", "u", [(-(2 + FT(3)), -2), (0, -2), (2, -2)], [2 + FT(3), 2], ["2'-3\"", "2'-0\""], conf=L, line=-3.5),
     dim("v", "v", [(-(2 + FT(3)), -2), (-(2 + FT(3)), 2)], [4], ["4'-0\""], conf=L, line=-3.2),
   ],
   "flags": [{"id": "f-bolts", "text": "Bearing anchor bolts: layout on DWG ST-16 (Note 4).", "at": P(1, 1)}],
   "callouts": [co("2'-3\"", "labeled", "u"), co("2'-0\"", "labeled", "u"), co("4'-0\"", "labeled", "v"), co("℄ BEARING", "labeled", "cl-b"),
                co("25°30'9\" SKEW (TYP.)", "labeled", "skew"), co("PIER CAP", "labeled", "cap"),
                co("BEARING ANCHOR BOLT (TYP.) SEE NOTE 4 (TYP. INTERIOR AND FASCIA)", "flagged", "f-bolts")],
   "references": [{"id": "r-bolts", "text": "SEE NOTE 4", "target": "Note 4 on ST-23 and the anchor bolt layout on DWG ST-16", "flag": "f-bolts"}]},
  {"id": "elev", "type": "elevation", "image": 2, "title": "ELEVATION (FASCIA PEDESTAL)", "anchor": {"ref": "cap"},
   "elements": [
     el("ped", "Proposed pedestal", "concreteNew", "new", outline((s5(-(2 + FT(3))), 0), (s5(2), 0), (s5(2), 1.25, S), (s5(-(2 + FT(3))), 1.25, S))),
     el("pier-cap", "Pier cap", "concrete", "existing", rect(0, -2.5, 6, 0, S), continues="both"),
   ],
   "bars": [{"id": "dowels", "mark": "5P1G03", "size": 5, "points": [P(1.2, -(1 + FT(9))), P(1.2, 1.0)], "embedment": {"value": 1.75, "label": "1'-9\""}}],
   "dimensions": [
     dim("emb", "v", [(1.2, -(1 + FT(9))), (1.2, 0)], [1 + FT(9)], ["1'-9\""], conf=L),
     dim("h", "v", [(s5(2), 0), (s5(2), 1.25)], [1.25], ["H"], conf=S),
   ],
   "flags": [{"id": "f-h", "text": "H: see the pier pedestal elevation table on ST-23. Drawn at a scaled height.", "at": P(s5(2) + 0.5, 1.25)}],
   "callouts": [co("H (SEE PIER PEDESTAL ELEVATION TABLE)", "flagged", "f-h"), co("5P1G03 (5P2G03)", "labeled", "dowels"), co("1'-9\"", "labeled", "emb")],
   "references": [{"id": "r-h", "text": "H (SEE PIER PEDESTAL ELEVATION TABLE)", "target": "Pier pedestal elevation table on ST-23", "flag": "f-h"}]},
]})

# ---------------------------------------------------------------- 6. ST-50 Section A-A at approach and sleeper slab (modular joint)
# v = 0 at the roadway surface; u = 0 at the left end of the sleeper slab.
HD = FT(10.5)
OPEN = FT(4.75)
B1 = 2.8021
B2 = B1 + OPEN
write('st50-joint', {"title": "Section A-A at approach and sleeper slab (ST-50)", "views": [{
  "id": "a-a", "type": "section", "image": 1, "title": "SECTION A-A AT APPROACH AND SLEEPER SLAB", "scale": "NOT TO SCALE",
  "elements": [
    el("approach", "Concrete approach slab", "concreteNew", "new", outline((-3, -HD, S), (2, -HD, L), (2, 0, L), (-3, 0, S)), continues="start"),
    el("hdr-l", "Joint header (left)", "concreteNew", "new", outline((2, -HD), (B1, -HD), (B1, -0.5, S), (B1 - 0.15, -0.5, S), (B1 - 0.15, 0, S), (2, 0))),
    el("beam-l", "Edge beam (left)", "steel", "new", rect(B1 - 0.15, -0.5, B1, 0, S)),
    el("seal", "Strip seal", "neoprene seal", "new", rect(B1, -0.3, B2, -0.1, S)),
    el("beam-r", "Edge beam (right)", "steel", "new", rect(B2, -0.5, B2 + 0.15, 0, S)),
    el("hdr-r", "Joint header (right)", "concreteNew", "new", outline((B2, -HD), (4, -HD), (4, 0), (B2 + 0.15, 0, S), (B2 + 0.15, -0.5, S), (B2, -0.5, S))),
    el("roadway", "Roadway section", "concreteNew", "new", outline((4, -HD), (7, -HD, S), (7, 0, S), (4, 0)), continues="end"),
    el("sleeper", "Sleeper slab", "concreteNew", "new", outline((0, -HD - 1.0, S), (6, -HD - 1.0, S), (6, -HD), (0, -HD))),
  ],
  "bars": [{"id": "as-bars", "label": "Approach slab reinforcement (typ.)", "endOn": True, "points": [P(-2.5, -0.25), P(-1.5, -0.25), P(-0.5, -0.25), P(-2.5, -0.6), P(-1.5, -0.6), P(-0.5, -0.6)]}],
  "dimensions": [
    dim("sleeper", "u", [(0, -HD - 1.0), (2, -HD), (4, -HD), (6, -HD - 1.0)], [2, 2, 2], ["2'-0\"", "*2'-0\" (TYP.)", "2'-0\""], conf=L, line=-HD - 1.5),
    dim("depth", "v", [(7, -HD), (7, 0)], [HD], ["*10½\" ASSUMED"], conf=L),
    dim("open", "u", [(B1, -0.2), (B2, -0.2)], [OPEN], ["4¾\" @ 68°F"], conf=L, line=0.8),
  ],
  "flags": [
    {"id": "f-anchor", "text": "Anchorage system and spacing to be determined by the manufacturer (typ.); edge beams and seal drawn at scaled sizes.", "at": P(3, 0.6)},
    {"id": "f-noteb", "text": "SEE NOTE \"B\": Note B on ST-50 (not cropped).", "at": P(2.4, -0.7)},
    {"id": "f-sleeper", "text": "Sleeper slab depth isn't given here (see ST-49); drawn at a scaled 1'-0\".", "at": P(3, -HD - 1.4)},
  ],
  "callouts": [
    co("ANCHORAGE SYSTEM AND SPACING TO BE DETERMINED BY THE MANUFACTURER (TYP.)", "flagged", "f-anchor"),
    co("SEE NOTE \"B\" (TYP.)", "flagged", "f-noteb"), co("SEAL", "modeled", "seal"), co("SEPARATION BEAM", "flagged", "f-anchor"),
    co("EDGE BEAMS", "modeled", "beam-l", "beam-r"), co("4¾\" @ 68°F", "labeled", "open"), co("*10½\" ASSUMED", "labeled", "depth"),
    co("CONCRETE FOR JOINT HEADER WILL REPLACE SLEEPER SLAB CONCRETE.", "modeled", "hdr-l", "hdr-r"),
    co("ROADWAY SECTION", "modeled", "roadway"), co("CONCRETE APPROACH SLAB", "modeled", "approach"), co("SLEEPER SLAB", "modeled", "sleeper"),
    co("APPROACH SLAB REINFORCEMENT (TYP.)", "labeled", "as-bars"), co("2'-0\"", "labeled", "sleeper"), co("*2'-0\" (TYP.)", "labeled", "sleeper"),
  ],
  "references": [
    {"id": "r-noteb", "text": "SEE NOTE \"B\"", "target": "Note B on ST-50", "flag": "f-noteb"},
    {"id": "r-st49", "text": "SLEEPER SLAB", "target": "Sleeper slab details, DWG ST-49", "flag": "f-sleeper"},
  ],
}]})

# ---------------------------------------------------------------- 7. ST-51 typical barrier section (permanent, for contrast with MPT)
# v = 0 at the top of pavement or shoulder; u = 0 at the back face.
write('st51-barrier', {"title": "Typical barrier section (ST-51)", "views": [{
  "id": "typ", "type": "section", "image": 1, "title": "TYPICAL BARRIER SECTION", "scale": "NOT TO SCALE",
  "elements": [el("barrier", "Concrete barrier", "concreteNew", "new", outline(
    (0, -FT(1)), (FT(1), -FT(2)), (FT(8), -FT(2)), (FT(8), 0), (1.5, 0), (FT(10), 3.5, D), (FT(1), 3.5), (0, 3.5 - FT(1))))],
  "annotations": [{"id": "pav", "kind": "groundLine", "label": "TOP OF PAVEMENT OR SHOULDER", "path": line((1.5, 0), (2.5, 0))}],
  "dimensions": [
    dim("top", "u", [(0, 3.5 - FT(1)), (FT(10), 3.5), (1.5, 0)], [FT(10), FT(8)], ["10\"", "8\""], overall={"value": 1.5, "label": "1'-6\""}, conf=L, line=4),
    dim("h", "v", [(FT(10), 0), (FT(10), 3.5)], [3.5], ["3'-6\""], conf=L, line=2.2),
    dim("base", "u", [(0, -FT(1)), (FT(8), -FT(2))], [FT(8)], ["8\""], conf=L, line=-0.6),
    dim("step", "v", [(FT(8), -FT(2)), (FT(8), 0)], [FT(2)], ["2\""], conf=L, line=1),
  ],
  "flags": [{"id": "f-base", "text": "The 3\" at the base is not tied to an edge in this model; check the base key against the crop.", "at": P(0.3, -0.5)}],
  "callouts": [co("1'-6\"", "labeled", "top"), co("10\"", "labeled", "top"), co("8\"", "labeled", "top", "base"), co("3'-6\"", "labeled", "h"),
               co("⅜\" WASH", "labeled", "barrier"), co("1\"", "labeled", "barrier"), co("2\"", "labeled", "step"), co("3\"", "flagged", "f-base"),
               co("TOP OF PAVEMENT OR SHOULDER", "labeled", "pav")],
}]})

# ---------------------------------------------------------------- 8. ST-48 approach slab plan and Section A-A sleeper slab
# Plan: u along the NB station line (BL), v north; the joint line is skewed (the bridge skew, scaled here).
T8 = 0.5045  # tangent of the skew, scaled off the plan
H8 = 32 + FT(3.75) + 20 + FT(10)  # the chain; the sheet's overall says 53'-1¼" (½" less), which the checks report
J0, J1 = (0.0, 0.0), (-T8 * H8, H8)
write('st48-approach-slab', {"title": "Northbound approach slab and sleeper slab (ST-48)", "views": [
  {"id": "plan", "type": "plan", "image": 1, "title": "NORTHBOUND APPROACH AND SLEEPER REINFORCEMENT", "scale": "NOT TO SCALE",
   "elements": [
     el("approach", "Concrete approach slab", "concreteNew", "new", outline((*J0, S), (22, 0, L), (22 + J1[0], H8, S), (*J1, L)), note="ITEM 557.2009"),
     {"id": "sleeper", "name": "Sleeper slab", "material": "concreteNew", "phase": "new", "band": {"path": [V(*J0, S), V(*J1, S)], "width": 4, "side": "left"}},
   ],
   "annotations": [
     {"id": "joint", "kind": "edge", "label": "Joint line", "path": line(J0, J1)},
     {"id": "bl", "kind": "centerline", "label": "NB STATION LINE, HCL, TGL & POR", "path": line((-15, 20 + FT(10)), (30, 20 + FT(10)))},
     {"id": "top-edge", "kind": "edge", "label": "Slab edge", "path": line((J1[0] - 6, H8), (J1[0] + 30, H8))},
   ],
   "dimensions": [
     dim("len", "u", [(-T8 * (20 + FT(10)), 20 + FT(10)), (22 - T8 * (20 + FT(10)), 20 + FT(10))], [22], ["22'-0\""], conf=L, line=25),
     dim("w", "v", [(22, 0), (22 - T8 * (20 + FT(10)), 20 + FT(10)), (22 + J1[0], H8)], [20 + FT(10), 32 + FT(3.75)], ["20'-10\"", "32'-3¾\""],
         overall={"value": 53 + FT(1.25), "label": "53'-1¼\""}, conf=L, line=26),
   ],
   "flags": [
     {"id": "f-thk", "text": "Approach slab thickness isn't on this sheet (see ST-49); drawn flat.", "at": P(0, 10)},
     {"id": "f-start", "text": "The sleeper's near end is drawn square to the joint line; the plan cuts it along the slab edge.", "at": P(-1, 0)},
   ],
   "callouts": [co("22'-0\"", "labeled", "len"), co("20'-10\"", "labeled", "w"), co("32'-3¾\"", "labeled", "w"),
                co("NB STATION LINE, HCL, TGL & POR", "labeled", "bl"), co("PAY LIMITS FOR ITEMS 557.2009, 558.02 AND 559.01", "labeled", "w"), co("53'-1¼\"", "labeled", "w")],
   "references": [{"id": "r-st49", "text": "NOTE: FOR ADDITIONAL DETAILS & DIMENSIONS SEE ST-49", "target": "Approach and sleeper slab details, DWG ST-49", "flag": "f-thk"}]},
  {"id": "a-a", "type": "section", "image": 2, "title": "SECTION A-A SLEEPER SLAB", "scale": "NOT TO SCALE", "anchor": {"ref": "joint", "endCut": "top-edge"},
   "elements": [el("sleeper", "Sleeper slab", "concreteNew", "new", outline((-4, -1.0, S), (0, -1.0, S), (0, 0), (-4, 0)))],
   "dimensions": [dim("top", "u", [(-4, 0), (-2, 0), (0, 0)], [2, 2], ["2'-0\"", "2'-0\""], conf=L, line=0.6)],
   "flags": [{"id": "f-depth", "text": "Sleeper slab depth: see ST-49; drawn at a scaled 1'-0\".", "at": P(-2, -1.4)},
             {"id": "f-joint", "text": "Modular joint details: see DWG ST-50.", "at": P(0, 0.5)}],
   "callouts": [co("2'-0\"", "labeled", "top"), co("SEE DWG. ST-50 FOR MODULAR JOINT DETAILS", "flagged", "f-joint"),
                co("NOTE: FOR ADDITIONAL DETAILS & DIMENSIONS SEE ST-49", "flagged", "f-depth")],
   "references": [{"id": "r-st50", "text": "SEE DWG. ST-50 FOR MODULAR JOINT DETAILS", "target": "Modular joint details, DWG ST-50", "flag": "f-joint"}]},
]})

# ---------------------------------------------------------------- 9. ST-57 temporary tie-down, Section A-A
# v = 0 at the top of the existing bridge seat; u = 0 at its front face.
T = FT(0.5)
write('st57-tie-down', {"title": "Temporary tie-down, Section A-A (ST-57)", "views": [{
  "id": "a-a", "type": "section", "image": 1, "title": "SECTION A-A", "scale": "NOT TO SCALE",
  "elements": [
    el("seat", "Existing bridge seat", "concrete", "existing", rect(-3, -2, 0, 0, S), continues="both"),
    el("angle", "L6\"x4\"x½\" angle", "steel", "temporary", outline((0, -0.5), (T, -0.5), (T, 0), (T, T), (-FT(4) + T, T), (-FT(4) + T, 0), (0, 0))),
    el("plate", "1\"x4\"x1'-5\" steel plate", "steel", "temporary", rect(-FT(4) + T, T, T, T + FT(1))),
  ],
  "bars": [{"id": "anchors", "label": "Concrete anchors (typ.)", "points": [P(T, -0.25), P(-0.6, -0.25)], "phase": "temporary"}],
  "dimensions": [dim("leg", "v", [(T, -0.5), (T, 0)], [0.5], ["6\""], conf=L, line=0.6)],
  "flags": [{"id": "f-anchor", "text": "Anchor size and capacity: Temporary tie-down Notes 3–4 on ST-57.", "at": P(-0.3, -0.6)}],
  "callouts": [co("L6\"x4\"x½\"", "modeled", "angle"), co("1\"x4\"x1'-5\" STEEL PLATE", "modeled", "plate"),
               co("CONC. ANCHORS (TYP.)", "labeled", "anchors"),
               co("TOP OF EXISTING BRIDGE SEAT", "modeled", "seat")],
  "references": [{"id": "r-notes", "text": "CONC. ANCHORS (TYP.)", "target": "Temporary tie-down notes on ST-57", "flag": "f-anchor"}],
}]})

# ---------------------------------------------------------------- 10. ST-32 partial transverse bridge section
# v = 0 at the profile grade (crown); u = 0 at the median barrier toe. 2% slopes each way from the crown.
CROWN = 19 + FT(5.25) + 12
top10 = lambda u: -0.02 * abs(u - CROWN)
SL = FT(9.5)
U0, U1 = -1.5, 53 + FT(5.25) + 1.5
GIRDERS = [1.5 + 8.5 * i for i in range(7)]
DEPTH, FW, FT_, TW = 3.5, 1.0, FT(1), FT(0.625)

def girder(i, x):
    t = min(top10(x - FW / 2), top10(x + FW / 2)) - SL
    b = t - DEPTH
    w, f = FW / 2, TW / 2
    return el(f"g{8 + i}", f"Existing girder G{8 + i}", "steel", "existing", outline(
        (x - w, b, S), (x + w, b, S), (x + w, b + FT_, S), (x + f, b + FT_, S), (x + f, t - FT_, S), (x + w, t - FT_, S),
        (x + w, t, S), (x - w, t, S), (x - w, t - FT_, S), (x - f, t - FT_, S), (x - f, b + FT_, S), (x - w, b + FT_, S)))

lanes = [0, 19 + FT(5.25), CROWN, CROWN + 12, CROWN + 22]
write('st32-transverse', {"title": "Partial transverse bridge section (ST-32)", "views": [{
  "id": "x", "type": "section", "image": 1, "title": "PARTIAL TRANSVERSE BRIDGE SECTION", "scale": "3/16\" = 1'",
  "elements": [
    el("deck", "9 1/2\" superstructure slab", "concreteNew", "new", outline(
      (U0, top10(U0) - SL, D), (CROWN, -SL, D), (U1, top10(U1) - SL, D), (U1, top10(U1), D), (CROWN, 0, D), (U0, top10(U0), S)), note="ITEM 557.0109"),
    el("barrier-m", "Single slope (half-section) concrete bridge barrier", "concreteNew", "new", outline(
      (U0, top10(U0), S), (0, top10(0), S), (-0.6, top10(0) + 3.5, S), (U0, top10(0) + 3.5, S))),
    *[girder(i, x) for i, x in enumerate(GIRDERS)],
  ],
  "annotations": [{"id": "por", "kind": "centerline", "label": "HCL, TCL, STATION LINE (NB)", "path": line((CROWN, 0), (CROWN, 4))}],
  "dimensions": [
    dim("lanes", "u", [(u, top10(u)) for u in lanes], [lanes[i + 1] - lanes[i] for i in range(4)], ["19'-5¼\"", "12'-0\"", "12'-0\"", "10'-0\""],
        overall={"value": CROWN + 22, "label": "53'-5¼\""}, conf=L, line=6),
    dim("girders", "u", [(x, min(top10(x - FW / 2), top10(x + FW / 2)) - SL - DEPTH) for x in GIRDERS], [8.5] * 6, ["8'-6\""] * 6,
        overall={"value": 51, "label": "6 SPACES @ 8'-6\" = 51'-0\""}, conf=L, line=-5.5),
  ],
  "flags": [
    {"id": "f-girders", "text": "Girder depth and flange sizes are not given on this sheet; drawn at scaled sizes.", "at": P(25, -5)},
    {"id": "f-drip", "text": "Drip groove: see the drip groove detail on ST-32.", "at": P(U0, -1.5)},
  ],
  "callouts": [
    co("MEDIAN", "labeled", "lanes"), co("TRAVEL LANE", "labeled", "lanes"), co("SHOULDER", "labeled", "lanes"),
    co("19'-5¼\"", "labeled", "lanes"), co("12'-0\"", "labeled", "lanes"), co("10'-0\"", "labeled", "lanes"), co("2% SLOPE", "labeled", "deck"),
    co("ITEM 557.0109 9 1/2\" SUPERSTRUCTURE SLAB WITH INTEGRAL WEARING SURFACE", "modeled", "deck"),
    co("SINGLE SLOPE (HALF-SECTION) CONCRETE BRIDGE BARRIER (TYP)", "modeled", "barrier-m"),
    co("6 SPACES @ 8'-6\" = 51'-0\"", "labeled", "girders"), co("G8", "modeled", "g8"), co("G14", "modeled", "g14"),
    co("HCL, TCL, STATION LINE (NB)", "labeled", "por"), co("SEE \"DRIP GROOVE\" DETAIL (TYP. BOTH SIDES)", "flagged", "f-drip"),
  ],
  "references": [{"id": "r-drip", "text": "SEE \"DRIP GROOVE\" DETAIL", "target": "Drip groove detail on ST-32", "flag": "f-drip"}],
}]})

print('wrote', sorted(os.listdir(OUT)))
