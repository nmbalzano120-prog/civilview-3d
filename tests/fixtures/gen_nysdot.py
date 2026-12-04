"""Builds the NYSDOT standard-sheet golden models (tests/fixtures/nysdot/*.json) from the user's uploads in
fixtures/nysdot/ (git-ignored): one detail per sheet set. Run from the repo root: python3 -I tests/fixtures/gen_nysdot.py

These are standard sheets: they carry designer placeholders ("INDICATE BARS", "EL.", blank dimension
strings, "X" in a batter, an empty haunch table). A faithful model flags each one and never fills it in;
where a size is needed to draw at all, it is scaled off the sheet, marked "scaled" and flagged.
None of these details states a scale. Dimensions and labels only: no seals or names.

UNVERIFIED: every model here is a first draft from reading the sheet; it stays out of the score until the
user checks it against the sheet in the app (tests/fixtures/README.md).
"""
import json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'nysdot')
FT = lambda inch: inch / 12
r6 = lambda x: round(x, 6)
P = lambda u, v: [r6(u), r6(v)]
L, D, S = 'labeled', 'derived', 'scaled'

def V(u, v, c=L):
    return {"at": P(u, v), "conf": c}

def outline(*pts):
    return [V(*p) for p in pts]

def line(*pts):
    return [{"at": P(u, v)} for (u, v) in pts]

def el(id, name, material, phase, ol, **kw):
    return {"id": id, "name": name, "material": material, "phase": phase, "outline": ol, **kw}

def dim(id, axis, pts, values, labels, **kw):
    return {"id": id, "axis": axis, "points": [P(*p) for p in pts], "values": [r6(x) for x in values], "labels": labels, **kw}

def co(text, status, *ids):
    return {"text": text, "status": status, "ids": list(ids)}

def flag(id, text, at=None):
    return {"id": id, "text": text, **({"at": P(*at)} if at else {})}

def bar(id, pts, **kw):
    return {"id": id, "points": [P(*p) for p in pts], **kw}

def write(name, model):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name + '.json'), 'w') as f:
        json.dump(model, f, indent=1, ensure_ascii=False)
        f.write('\n')

# ---------------------------------------------------------------- 1. 606-13 precast single-slope half section barrier
# Section showing precast single-slope concrete half section barrier, and its bar list (same sheet).
# Inches in the sheet, feet in the model. u = 0 at the traffic face below grade, v = 0 at finished grade.
# The traffic face rises 4 in 21 from finished grade to the top: 3'-6" x 4/21 = 8", so 8" + 8" = 1'-4" (the sheet agrees with itself).
I = FT
RISE = 42.0
face = lambda v: v * 4 / 21                       # traffic face, inches
COVER_H = 2 * math.hypot(1, 4 / 21)               # 2" square to the sloped face, measured across
st_u = lambda v: face(v) + COVER_H                 # stirrup leg along the face
V_LOW = (2 - COVER_H) * 21 / 4                     # where the sloped leg meets the vertical leg 2" in from the buried face
ssb_bars = [
  bar("st", [(I(2), I(-6)), (I(2), I(V_LOW)), (I(st_u(40)), I(40)), (I(st_u(40) + 4), I(40)), (I(st_u(40) + 4), I(30))],
      mark="4SM1H", size=4, decoded="#4 stirrup, 10 per unit, 5'-6\" (A 10\", B 3'-10\", C 1½\", D 4\"): 4 at each end of the unit, 2 dividing the rest into 3 equal parts"),
  bar("sm1-top", [(I(9.8), I(38)), (I(13.65), I(38))], endOn=True, mark="5SM1", size=5,
      decoded="#5 stringer, 3 per unit (2 in top, 1 in bottom), L-4\" long, L = nominal length of section in inches"),
  bar("sm1-bot", [(I(2.35), I(-6))], mark="5SM1", size=5,
      decoded="#5 stringer, 3 per unit (2 in top, 1 in bottom), L-4\" long, L = nominal length of section in inches"),
  bar("sm2", [(I(8.75), I(33)), (I(7.47), I(27))], endOn=True, mark="4SM2", size=4, decoded="#4 straight, 4 per unit, 2'-6\": 2 at each end of the unit"),
  bar("s4", [(I(13.65), I(38)), (I(13.65), I(22))], mark="6S4", size=6, decoded="#6 stirrup, 2 per unit, 5'-4\": 1 on each side of the expansion joint"),
]
TOP_FRONT = face(41)
write('606-13-precast-barrier', {"title": "Precast single-slope concrete half section barrier (606-13)", "views": [
  {"id": "sec", "type": "section", "image": 1, "title": "SECTION SHOWING PRECAST SINGLE-SLOPE CONCRETE HALF SECTION BARRIER (SHOWN AT EXPANSION JOINT)",
   "elements": [el("barrier", "Precast single-slope concrete half section barrier", "concreteNew", "new", outline(
     (0, I(-9)), (I(16), I(-9)), (I(16), I(41), D), (I(15), I(42)), (I(9), I(42), D), (I(TOP_FRONT), I(41), D), (0, 0, D)))],
   "annotations": [
     {"id": "fg-l", "kind": "groundLine", "label": "FINISHED GRADE", "path": line((-1.5, 0), (0, 0))},
     {"id": "fg-r", "kind": "groundLine", "label": "FINISHED GRADE", "path": line((I(16), 0), (I(16) + 1.5, 0))},
     {"id": "corners", "kind": "edge", "label": "Faces carried to the corners (the 1\" chamfers taken off)",
      "path": line((I(TOP_FRONT), I(41)), (I(8), I(42)), (I(16), I(42)), (I(16), I(41)))},
   ],
   "bars": ssb_bars,
   "dimensions": [
     dim("top", "u", [(I(8), I(42)), (I(16), I(42))], [I(8)], ['8"'], conf=L, line=I(48)),
     dim("base", "u", [(0, I(-9)), (I(16), I(-9))], [I(16)], ["1'-4\""], conf=L, line=I(-15)),
     dim("h", "v", [(I(16), 0), (I(16), I(42))], [I(42)], ["3'-6\""], conf=L, line=I(28)),
     dim("emb", "v", [(I(16), I(-9)), (I(16), 0)], [I(9)], ['9"'], conf=L, line=I(28)),
     dim("rows", "v", [(I(16), I(42)), (I(16), I(38)), (I(16), I(33)), (I(16), I(27))], [I(4), I(5), I(6)], ['4"', '5"', '6"'], conf=L, line=I(21)),
     dim("bot", "v", [(I(2), I(-9)), (I(2), I(-6))], [I(3)], ['3"'], conf=L, line=I(-4)),
   ],
   "flags": [
     flag("f-chamfer", "Top corners: 1\" x 1\" chamfers from the Typical Chamfer Detail (all barriers) on 606-13, not on this crop.", (I(12), I(44))),
     flag("f-L", "5SM1 is L-4\" long, L = the nominal length of the precast section in inches (20', or 10' to 24' to fit): the length is the designer's or contractor's, so the section is drawn as a typical slice.", (I(11), I(36))),
     flag("f-6s4", "6S4 is drawn dashed: it is only at the ends of a unit, one each side of the expansion joint (bar list).", (I(15), I(24))),
   ],
   "references": [{"id": "r-chamfer", "text": "Typical chamfer detail (all barriers)", "target": "Typical chamfer detail on 606-13", "flag": "f-chamfer"}],
   "callouts": [
     co('8"', "labeled", "top"), co("1'-4\"", "labeled", "base"), co("3'-6\"", "labeled", "h"), co('9"', "labeled", "emb"),
     co('4"', "labeled", "rows"), co('5"', "labeled", "rows"), co('6"', "labeled", "rows"), co('3"', "labeled", "bot"),
     co("4", "labeled", "barrier"), co("21", "labeled", "barrier"),
     co("5SM1", "labeled", "sm1-top"), co("5SM1", "labeled", "sm1-bot"), co("4SM2", "labeled", "sm2"), co("4SM1H", "labeled", "st"), co("6S4", "labeled", "s4", "f-6s4"),
     co('2" COVER (TYP.)', "labeled", "st"),
     co('BEND LOWER 6" OF BAR TO LIE PARALLEL TO SURFACE (SEE NOTE 5)', "labeled", "st"),
     co("FINISHED GRADE", "labeled", "fg-l", "fg-r"),
   ]},
  {"id": "bars", "type": "barList", "image": 2, "title": "Bar list, precast barrier (606-13)",
   "callouts": [
     co("4SM1H #4 10 5'-6\" STIRRUP 10\" 3'-10\" 1½\" 4\" 4 AT EACH END OF BARRIER UNIT 2 STIRRUPS TO APPROXIMATELY DIVIDE REMAINING SPACE INTO 3 EQUAL PARTS", "labeled", "st"),
     co("5SM1 #5 3 L-4\" STRINGER LONGITUDINAL - 1 IN BOTTOM, 2 IN TOP", "flagged", "sm1-top", "sm1-bot", "f-L"),
     co("4SM2 #4 4 2'-6\" STRAIGHT 2 AT EACH END OF THE BARRIER UNIT", "labeled", "sm2"),
     co("6S4 #6 2 5'-4\" STIRRUP 1 ON EACH SIDE OF EXPANSION JOINT", "labeled", "s4"),
     co("L = NOMINAL LENGTH OF SECTION IN INCHES", "flagged", "f-L"),
     co("NOTE: THE NOMINAL LENGTH OF PRECAST SECTIONS IS 20' BUT MAY BE MODIFIED TO A MINIMUM OF 10' AND A MAXIMUM OF 24' TO FIT CONDITIONS.", "flagged", "f-L"),
   ]},
]})

# ---------------------------------------------------------------- 2. BD-EE2 Section A-A, no existing abutment (earthwork)
# u = 0 at the back face of the stem (the drain line), v = 0 at the bottom of footing = bottom of structure
# excavation. Nothing here states a scale; unlabeled values are scaled off the sheet (about 3/8" = 1'-0" as
# printed) and the MIN./MAX. values are drawn at their limit. Fills are named from their hatch in the BD-EE1 legend.
HEEL, TOE, FTG_T = -2.5, 4.625, 1.75
STEM_F, SEAT, BW_T, BW_TOP = 3.625, 6.4, 1.125, 10.8
SUBG = 10.13
PAY_L, PAY_R = HEEL - 3, TOE + 3                  # 3'-0" MIN. (NOTE 10 - TYP.) beyond the footing
BERM_V = 4.0                                       # 4'-0" MIN. above the bottom of footing
BERM_EDGE = STEM_F + 3                             # 3'-0" inspection berm
SP_T = 1.0                                         # 1'-0" MIN. slope protection under the berm
FG_SLOPE = 0.5                                     # finished slope, about 1 on 2 (scaled, not labeled)
X_END, X_START = 17.3, -16.2
fg = lambda u: BERM_V - FG_SLOPE * (u - BERM_EDGE)
slope_l = lambda u: (PAY_L - u) / 1.5              # 1 on 1.5 layback from the bottom corner
EG = [(-17.5, slope_l(-17.5)), (-13.8, 7.73), (-9.5, 6.99), (-5.6, 6.24), (-1.8, 5.79), (0.1, 5.33), (3.8, 4.27),
      (6.9, 2.8), (PAY_R, 2.7), (11.8, 0.4), (16.6, -2.08)]
C_TOP = fg(PAY_R) - SP_T                            # front fill meets the underside of the slope protection
write('bd-ee2-section-aa', {"title": "Section A-A, no existing abutment (BD-EE2)", "views": [
  {"id": "sec", "type": "section", "image": 1, "title": "SECTION A-A NO EXISTING ABUTMENT",
   "elements": [
     el("ftg", "Abutment footing", "concreteNew", "new", outline((HEEL, 0, D), (TOE, 0, S), (TOE, FTG_T, S), (HEEL, FTG_T, S))),
     el("stem", "Abutment stem and backwall", "concreteNew", "new", outline(
       (0, FTG_T, S), (STEM_F, FTG_T, S), (STEM_F, SEAT, S), (BW_T, SEAT, S), (BW_T, BW_TOP, S), (0, BW_TOP, S))),
     el("emb", "Embankment in place (behind the payment line)", "earthFill", "new", outline(
       (X_START, SUBG, S), (PAY_L, SUBG, S), (PAY_L, 0, L), (X_START, slope_l(X_START), D)), continues="start", note="ITEM 203.03"),
     el("emb6", "Embankment in place (6\" topsize)", "earthFill", "new", outline(
       (PAY_L, 0, L), (HEEL, 0, S), (HEEL, FTG_T, S), (0, FTG_T, S), (0, SUBG, S), (PAY_L, SUBG, S)), note="ITEM 203.03, compacted to 95% of standard Proctor maximum density"),
     el("emb-front", "Embankment in place (in front of the footing)", "earthFill", "new", outline(
       (STEM_F, FTG_T, S), (TOE, FTG_T, S), (TOE, 0, L), (PAY_R, 0, S), (PAY_R, C_TOP, S), (BERM_EDGE, BERM_V - SP_T, L), (STEM_F, BERM_V - SP_T, L)), note="ITEM 203.03"),
     el("sp", "Slope protection", "slope protection (as specified by the designer)", "new", outline(
       (STEM_F, BERM_V - SP_T, L), (BERM_EDGE, BERM_V - SP_T, S), (X_END, fg(X_END) - SP_T, S), (X_END, fg(X_END), S), (BERM_EDGE, BERM_V, L), (STEM_F, BERM_V, L)), continues="end"),
   ],
   "annotations": [
     {"id": "eg", "kind": "groundLine", "label": "Existing ground surface", "phase": "existing", "path": line(*EG)},
     {"id": "pay", "kind": "limit", "label": "Payment lines for structure excavation (ITEM 206.01)",
      "path": line(*EG[:9], (PAY_R, 0), (PAY_L, 0), EG[0])},
     {"id": "vpay", "kind": "limit", "label": "Vertical payment line", "path": line((PAY_L, 0), (PAY_L, SUBG))},
     {"id": "subg", "kind": "edge", "label": "SUBGRADE OF ROADWAY", "path": line((X_START, SUBG), (0, SUBG))},
     {"id": "pcsd", "kind": "other", "label": "Prefabricated composite structural drain (PCSD)", "path": line((0, FTG_T), (0, BW_TOP))},
     {"id": "fg", "kind": "groundLine", "label": "FINISHED GROUND SURFACE", "path": line((STEM_F, BERM_V), (BERM_EDGE, BERM_V), (X_END, fg(X_END)))},
   ],
   "dimensions": [
     dim("zero", "v", [EG[1], EG[1]], [0], ['0" (TYP.)'], conf=L, line=-12.5),
     dim("heel", "u", [(PAY_L, 0), (HEEL, 0)], [3], ["3'-0\" MIN."], conf=L, line=-2),
     dim("cover", "v", [(STEM_F, 0), (STEM_F, BERM_V)], [4], ["4'-0\" MIN."], conf=L, line=1.6),
     dim("sp-t", "v", [(5, BERM_V - SP_T), (5, BERM_V)], [1], ["1'-0\" MIN."], conf=L, line=5),
     dim("berm", "u", [(STEM_F, BERM_V), (BERM_EDGE, BERM_V)], [3], ["3'-0\" INSPECTION BERM"], conf=L, line=7.5),
   ],
   "flags": [
     flag("f-max", "5'-0\" (MAX.) (SEE NOTE 18) is a limit, not a size: structure excavation deeper than 5'-0\" is laid back 1 on 1.5. Its witness lines are drawn oblique and the face drawn is about 2'-8\" deep, so no dimension string is modeled for it.", (PAY_R + 1, 2)),
     flag("f-sp", "Slope protection: \"shall be as specified by the designer\" (Note 4; Note G on BD-EE5): material and thickness are the designer's. Drawn 1'-0\" thick, the minimum under the berm.", (12, fg(12) - 0.5)),
     flag("f-pcsd", "PCSD: stops 1'-0\" below the weephole invert, or runs to the top of footing if a weephole is within 4'-0\" of it (Note 15); top at the bottom of the approach slab (Note 17). Drawn full height of the stem.", (-0.5, 5)),
     flag("f-pay", "3'-0\" MIN. is footing projection + 3'-0\", or per the Foundation Design Report; 2'-0\" for precast units (Note 10).", (PAY_L, -0.6)),
     flag("f-berm", "Inspection berm: only where the Bridge Manual, Section 22 requires one (designer note).", (BERM_EDGE, BERM_V + 0.8)),
     flag("f-hatch", "The fills are not named on the section: they are read from their hatch against the BD-EE1 legend.", (-8, 3)),
     flag("f-scale", "No scale is stated: values without a dimension are scaled off the sheet.", (-12, 12)),
   ],
   "references": [
     {"id": "r-notes", "text": "SEE NOTES 4 & G", "target": "Designer notes 1-22 and legend on BD-EE1; Note G on BD-EE5", "flag": "f-sp"},
     {"id": "r-18", "text": "SEE NOTE 18", "target": "Designer note 18 on BD-EE1", "flag": "f-max"},
   ],
   "callouts": [
     co("SUBGRADE OF ROADWAY", "labeled", "subg"),
     co("MATERIALS ON BOTH SIDES OF THIS VERTICAL PAYMENT LINE SHALL BE PLACED AT THE SAME TIME.", "labeled", "vpay"),
     co('0" (TYP.)', "labeled", "zero"),
     co("1", "labeled", "pay"), co("1.5", "labeled", "pay"),
     co("PREFABRICATED COMPOSITE STRUCTURAL DRAIN (PCSD) (SEE NOTES 15 & 17)", "flagged", "pcsd", "f-pcsd"),
     co("3'-0\" MIN. (SEE NOTE 10 - TYP.)", "labeled", "heel", "f-pay"),
     co("4'-0\" MIN.", "labeled", "cover"),
     co("1'-0\" MIN.", "labeled", "sp-t"),
     co("3'-0\" INSPECTION BERM (SEE DESIGNER NOTE)", "labeled", "berm", "f-berm"),
     co("5'-0\" (MAX.) (SEE NOTE 18)", "flagged", "f-max"),
     co("SLOPE PROTECTION (SEE NOTES 4 & G)", "modeled", "sp", "f-sp"),
     co("FINISHED GROUND SURFACE", "labeled", "fg"),
   ]},
  {"id": "legend", "type": "legend", "image": 2, "title": "LEGEND (BD-EE1)",
   "callouts": [
     co("EXISTING GROUND SURFACE", "labeled", "eg"),
     co("EMBANKMENT IN PLACE(ITEM 203.03)", "modeled", "emb", "emb-front", "f-hatch"),
     co("EMBANKMENT IN PLACE (6\" TOPSIZE), COMPACTED TO 95% OF STANDARD PROCTOR MAXIMUM DENSITY(ITEM 203.03)", "modeled", "emb6", "f-hatch"),
     co("PREFABRICATED COMPOSITE STRUCTURAL/INTEGRAL ABUTMENT DRAIN(ITEM 207.26/27)", "labeled", "pcsd"),
     co("AREA ENCLOSED WITHIN THESE LINES DESIGNATES PAYMENT LINES FOR STRUCTURE EXCAVATION (ITEM 206.01)", "labeled", "pay"),
     co("ALL ITEMS IN LEGEND ARE INCLUDED IN BRIDGE ESTIMATE, EXCEPT AS NOTED.", "labeled", "pay"),
   ]},
]})

# ---------------------------------------------------------------- 3. BD-PR9 Section B-B, round column
# u, v across the column, centre at the origin. The diameter is a placeholder ("INDICATE DIAMETER SIZE OF
# COLUMN"): drawn at 4'-0" (scaled) and flagged. Spiral at 2" cover (sheet note); 20 bars as drawn.
RC = 2.0
R_SP = RC - FT(2) - FT(0.25)
R_BAR = R_SP - FT(0.25) - FT(0.5)
NB = 20
ring = [(R_BAR * math.cos(math.radians(90 - 360 * k / NB)), R_BAR * math.sin(math.radians(90 - 360 * k / NB))) for k in range(NB)]
spiral = [(R_SP * math.cos(math.radians(10 * k)), R_SP * math.sin(math.radians(10 * k))) for k in range(37)]
write('bd-pr9-column-bb', {"title": "Round column, Section B-B (BD-PR9)", "views": [
  {"id": "bb", "type": "section", "image": 1, "title": "SECTION B-B",
   "elements": [el("col", "Round column", "concreteNew", "new", [
     {"at": P(RC * math.cos(math.radians(a)), RC * math.sin(math.radians(a))), "arcMid": P(RC * math.cos(math.radians(a - 45)), RC * math.sin(math.radians(a - 45))), "conf": S}
     for a in (180, 90, 0, -90)])],
   "bars": [
     bar("spiral", spiral, label="INDICATE SPIRAL BAR"),
     bar("long", ring, endOn=True, label="INDICATE BARS @ 8\" MAX. SPACING", spacing={"value": r6(FT(8)), "label": '8" MAX. SPACING'}),
   ],
   "flags": [
     flag("f-dia", "Column diameter is a placeholder (INDICATE DIAMETER SIZE OF COLUMN): drawn at a scaled 4'-0\".", (-RC - 0.3, RC)),
     flag("f-spiral", "Spiral bar size and pitch are placeholders (INDICATE SPIRAL BAR); placed at the 2\" cover of the sheet notes.", (RC + 0.3, RC)),
     flag("f-long", f"Longitudinal bars: size and number are placeholders; {NB} are drawn, at 8\" maximum spacing round the cage.", (RC + 0.3, -RC)),
     flag("f-illus", "Bar placement is illustrative only (designer note): the bar count and positions are not a design.", (0, -RC - 0.4)),
     flag("f-table", "Concrete table: the quantity and item number for placement 3 are blank, for the designer to fill in.", (0, 0.4)),
   ],
   "callouts": [
     co("INDICATE DIAMETER SIZE OF COLUMN", "flagged", "col", "f-dia"),
     co("INDICATE SPIRAL BAR", "flagged", "spiral", "f-spiral"),
     co("INDICATE BARS @ 8\" MAX. SPACING", "flagged", "long", "f-long"),
     co("3", "modeled", "col"),
   ]},
  {"id": "notes", "type": "notes", "image": 2, "title": "Notes, designer notes and concrete table (BD-PR9)",
   "callouts": [
     co("COVER FOR STEEL REINFORCEMENT IN FOOTING SHALL BE 3\" UNLESS OTHERWISE NOTED. ALL OTHER COVER SHALL BE 2\" UNLESS OTHERWISE NOTED.", "labeled", "spiral"),
     co("BAR PLACEMENT SHOWN IS FOR ILLUSTRATIVE PURPOSES ONLY AND DOES NOT REPRESENT AN ACTUAL PROJECT.", "flagged", "f-illus"),
     co("MAXIMUM BAR SPACING IS 1'-0\", UNLESS OTHERWISE NOTED.", "labeled", "long"),
     co("CONCRETE TABLE: PLACEMENT 3, QUANTITY (CY), ITEM NO.", "flagged", "f-table"),
     co("NO. INDICATES CONCRETE PLACEMENT NUMBER", "labeled", "col"),
   ]},
]})

# ---------------------------------------------------------------- 4. BD-SS8 reinforced girder haunch detail and haunch table
# u = 0 at the left edge of the top flange, v = 0 at the top of flange; inches on the sheet, feet here.
# The slab is broken off both sides and cross-sloped (scaled, no % on this detail); the bar legs are level.
SL = 0.043
VB = 6.75                                          # bar legs (inches above the flange); "A" = VB - 2 is a placeholder
B0 = VB - 1.5 - SL * 24                            # slab underside at u = 0, so the 1½" (MIN.) cover holds at u = 24"
vb = lambda u: B0 + SL * u                         # slab underside, inches
T = VB + 3.5 - vb(-6)                              # slab thickness, so the 3½" (MIN.) cover holds at u = -6"
vt = lambda u: vb(u) + T
UL, UR, FW, FT_, WEB = -20, 42, 18, 1.4, 0.625
hb = [(I(-7), I(VB)), (I(2), I(VB)), (I(2), I(2)), (I(16), I(2)), (I(16), I(VB)), (I(25), I(VB))]
write('bd-ss8-girder-haunch', {"title": "Reinforced girder haunch detail and haunch table (BD-SS8)", "views": [
  {"id": "haunch", "type": "section", "image": 1, "title": "REINFORCED GIRDER HAUNCH DETAIL",
   "elements": [
     el("slab", "Concrete deck slab", "concreteNew", "new", outline(
       (I(UL), I(vb(UL)), S), (0, I(vb(0)), S), (I(FW), I(vb(FW)), S), (I(UR), I(vb(UR)), S), (I(UR), I(vt(UR)), S), (I(UL), I(vt(UL)), S)), continues="both"),
     el("haunch", "Haunch", "concreteNew", "new", outline((0, 0, S), (I(FW), 0, S), (I(FW), I(vb(FW)), S), (0, I(vb(0)), S))),
     el("flange", "Girder top flange", "steel", "new", outline((0, I(-FT_), S), (I(FW), I(-FT_), S), (I(FW), 0, S), (0, 0, S))),
     el("web", "Girder web", "steel", "new", outline((I(9 - WEB / 2), I(-9)), (I(9 + WEB / 2), I(-9)), (I(9 + WEB / 2), I(-FT_)), (I(9 - WEB / 2), I(-FT_))), continues="start"),
   ],
   "bars": [bar("hb", hb, label="#4(E) BARS @ 1'-6\"", size=4, spacing={"value": 1.5, "label": "1'-6\""})],
   "dimensions": [
     dim("top-cov", "v", [(I(-6), I(VB)), (I(-6), I(vt(-6)))], [I(3.5)], ['3½" (MIN.) COV.'], conf=L, line=I(-12)),
     dim("leg", "u", [(I(-7), I(VB)), (I(2), I(VB))], [I(9)], ['9" (TYP.)'], conf=L, line=I(vt(-2) - 2)),
     dim("a", "v", [(I(2), I(2)), (I(2), I(VB))], [I(VB - 2)], ["A"], conf=S, line=I(6)),
     dim("bot-cov", "v", [(I(24), I(vb(24))), (I(24), I(VB))], [I(1.5)], ['1½" (MIN.) COV.'], conf=L, line=I(29)),
     dim("flange-cov", "v", [(I(15), 0), (I(15), I(2))], [I(2)], ['2" COV.'], conf=L, line=I(22)),
     dim("edge-cov", "u", [(0, I(3)), (I(2), I(3))], [I(2)], ['2" COV.'], conf=L, line=I(-6)),
   ],
   "flags": [
     flag("f-a", "\"A\" is the designer's: set so the same bar serves where the haunch depth varies (designer note). Drawn at a scaled 4¾\".", (I(9), I(4))),
     flag("f-use", "Used only where the concrete part of the haunch is deeper than 4\" (designer note).", (I(9), I(-5))),
     flag("f-table", "Haunch table: every cell is blank (begin abutment, 0.1 L1 to 0.9 L1, pier, 0.1 L2 ...): the contractor completes it before setting the deck formwork. No haunch depth (E) is read from it.", (I(9), I(1))),
     flag("f-slope", "The slab's cross slope and thickness are not stated here: scaled (thickness set so the 3½\" (MIN.) cover holds where it is dimensioned).", (I(-14), I(14))),
   ],
   "callouts": [
     co('3½" (MIN.) COV.', "labeled", "top-cov"), co('9" (TYP.)', "labeled", "leg"), co("A", "flagged", "a", "f-a"),
     co("#4(E) BARS @ 1'-6\"", "labeled", "hb"), co('1½" (MIN.) COV.', "labeled", "bot-cov"),
     co('2" COV.', "labeled", "flange-cov"), co('2" COV.', "labeled", "edge-cov"),
   ]},
  {"id": "table", "type": "notes", "image": 2, "title": "HAUNCH TABLE",
   "callouts": [
     co("A REQ'D BOTTOM OF SLAB ELEVATION", "flagged", "f-table"),
     co("B TOP OF STEEL EL. (FIELD MEASURE)", "flagged", "f-table"),
     co("C = A - B", "flagged", "f-table"),
     co("D CONCRETE + S.D.L. DEFLECTION", "flagged", "f-table"),
     co("E DEPTH OF HAUNCH REQ'D = C + D (ft.)", "flagged", "haunch", "f-table"),
     co("NOTE: THE CONTRACTOR SHALL PROVIDE THE ENGINEER WITH THE COMPLETED HAUNCH TABLE PRIOR TO SETTING THE BOTTOM FORMWORK OF THE DECK.", "flagged", "f-table"),
   ]},
]})

# ---------------------------------------------------------------- 5. BD-AB6 abutment section (pile foundation shown)
# u = 0 at the back face of the stem, v = 0 at the bottom of footing. Almost nothing here has a value: the
# footing and seat dimension strings are drawn blank, the levels read "EL.", bars read "INDICATE BAR(S)" and
# the batter is "X : 1". Sizes are scaled off the sheet (about 1'-0" to 1" as printed, from the two 1'-0" values).
FH, FT2, FTOP = -3.87, 7.93, 2.61
KEY = (1.09, 2.32, 0.29)
SF, SEATB, SEATF = 3.5, 10.45, 10.37
BWT, BWTOP, HDR = 1.5, 17.2, 16.2
MAT_B, MAT_T, PILE_TOP = 0.64, 2.37, 0.64 - FT(2)
SEAT_BAR = 10.17
BATTER = 6.2                                       # "X" : 1, scaled
LP, RP = -2.38, 6.39                               # pile centres at their tops
rp = lambda v: RP + (PILE_TOP - v) / BATTER        # right pile centre at level v
WH = lambda u: 6.28 - 0.04 * u                     # weephole at 4% down to the front
write('bd-ab6-abutment-section', {"title": "Abutment section, pile foundation (BD-AB6)", "views": [
  {"id": "sec", "type": "section", "image": 1, "title": "ABUTMENT SECTION",
   "elements": [
     el("ftg", "Footing", "concreteNew", "new", outline(
       (FH, 0, S), (FT2, 0, S), (FT2, FTOP, S), (KEY[1], FTOP, S), (KEY[1], FTOP + KEY[2], S), (KEY[0], FTOP + KEY[2], S), (KEY[0], FTOP, S), (FH, FTOP, S))),
     el("stem", "Stem", "concreteNew", "new", outline(
       (0, FTOP, S), (KEY[0], FTOP, S), (KEY[0], FTOP + KEY[2], S), (KEY[1], FTOP + KEY[2], S), (KEY[1], FTOP, S), (SF, FTOP, S),
       (SF, SEATF, S), (BWT, SEATB, D), (0, SEATB, S))),
     el("bw", "Backwall", "concreteNew", "new", outline(
       (0, SEATB, S), (BWT, SEATB, S), (BWT, BWTOP, S), (0.5, BWTOP, S), (0.5, HDR, S), (0, HDR, S))),
     el("pile-l", "Pile", "pile (see pile details)", "new", outline((LP - 0.5, -1.8, S), (LP + 0.5, -1.8, S), (LP + 0.5, 0, S), (LP - 0.5, 0, S)), continues="start"),
     el("pile-r", "Battered pile", "pile (see pile details)", "new", outline(
       (rp(0) - 0.5, 0, S), (rp(0) + 0.5, 0, S), (rp(-1.8) + 0.5, -1.8, S), (rp(-1.8) - 0.5, -1.8, S)), continues="start"),
   ],
   "annotations": [
     {"id": "pile-l-top", "kind": "other", "label": "Pile embedded in the footing (hidden)", "path": line((LP - 0.5, 0), (LP - 0.5, PILE_TOP), (LP + 0.5, PILE_TOP), (LP + 0.5, 0))},
     {"id": "pile-r-top", "kind": "other", "label": "Pile embedded in the footing (hidden)", "path": line((rp(0) - 0.5, 0), (RP - 0.5, PILE_TOP), (RP + 0.5, PILE_TOP), (rp(0) + 0.5, 0))},
     {"id": "cl-pl", "kind": "centerline", "label": "℄ pile", "path": line((LP, -2), (LP, PILE_TOP))},
     {"id": "cl-pr", "kind": "centerline", "label": "℄ pile", "path": line((RP, PILE_TOP), (rp(-2), -2))},
     {"id": "cl-brg", "kind": "centerline", "label": "℄ OF BRGS.", "path": line((2.47, 9.5), (2.47, 13.5))},
     {"id": "cj", "kind": "constructionJoint", "label": "Construction joint", "path": line((0, SEATB), (BWT, SEATB))},
     {"id": "ws", "kind": "waterstop", "label": "TYPE \"D\" WATERSTOP", "path": line((0.05, SEATB - 0.15), (0.05, SEATB + 0.15))},
     {"id": "weep", "kind": "other", "label": "6\" dia. weephole @ 4% slope", "path": line((0, WH(0)), (SF, WH(SF)))},
   ],
   "bars": [
     bar("ftg-top", [(FH + 0.3, MAT_T), (FT2 - 0.3, MAT_T)], label="INDICATE BAR"),
     bar("ftg-bot", [(FH + 0.3, MAT_B), (FT2 - 0.3, MAT_B)], label="INDICATE BAR"),
     bar("ftg-top-x", [(u, MAT_T - 0.09) for u in (-3.6, -2.36, -1.12, 0.16, 1.23, 2.23, 3.29, 4.65, 6.12, 7.59)], endOn=True,
         label="#5 BARS @ 1'-6\" MAX. SPACING (TOP)", size=5, spacing={"value": 1.5, "label": "1'-6\" MAX. SPACING"}),
     bar("ftg-bot-x", sorted([(u, MAT_B + 0.09) for u in (-3.6, -2.36, -1.12, 1.23, 2.23, 4.65, 6.12, 7.59)]
                           + [(u, MAT_B + 0.24) for u in (0.16, 3.29)]), endOn=True,  # 10 as drawn: two sit in the dowel hooks
         label="#5 BARS @ 1'-0\" MAX. SPACING (BOT.) *", size=5, spacing={"value": 1.0, "label": "1'-0\" MAX. SPACING"}),
     bar("dowel-b", [(0.11, 4.75), (0.11, MAT_B), (0.96, MAT_B)], label="INDICATE BAR"),
     bar("dowel-f", [(3.33, 4.6), (3.33, MAT_B), (2.33, MAT_B)], label="INDICATE BAR"),
     bar("stem-b", [(0.11, 3.6), (0.11, 10.3)], label="INDICATE BAR"),
     bar("stem-f", [(3.33, 3.6), (3.33, 9.17)], label="INDICATE BAR"),
     bar("stem-b-x", [(0.21, v) for v in (2.87, 4.35, 5.8, 7.27, 8.73)], endOn=True, label="#5 BARS @ 1'-6\" MAX. SPACING", size=5, spacing={"value": 1.5, "label": "1'-6\" MAX. SPACING"}),
     bar("stem-f-x", [(3.25, 9.0 - 0.9 * k) for k in range(8)], endOn=True,  # 8 as drawn, the lowest just above the footing
         label="INDICATE BARS @ 1'-0\" MAX. SPACING", spacing={"value": 1.0, "label": "1'-0\" MAX. SPACING"}),
     bar("seat", [(0.23, SEAT_BAR), (3.29, SEAT_BAR), (3.29, SEAT_BAR - 1)], label="INDICATE BAR"),
     bar("seat-x", [(u, SEAT_BAR + 0.06) for u in (1.49, 1.91, 2.31, 2.72, 3.15)], endOn=True,
         label="#8 BARS @ 6\" MAX. SPACING FOR STEEL GIRDERS AND 8\" MAX. SPACING FOR PRESTRESSED BEAMS AND SLAB UNITS", size=8),
     bar("bw-b", [(0.17, 8.37), (0.17, HDR - 0.2)], label="INDICATE BARS"),
     bar("bw-f", [(1.29, 8.37), (1.29, BWTOP - 0.25)], label="INDICATE BARS"),
     bar("bw-b-x", [(0.27, v) for v in (10.71, 12.17, 13.67, 15.17)], endOn=True, label="#5 BARS @ 1'-6\" MAX. SPACING", size=5, spacing={"value": 1.5, "label": "1'-6\" MAX. SPACING"}),
     bar("bw-f-x", [(1.19, v) for v in (10.71, 12.17, 13.67, 15.17, 16.57)], endOn=True, label="INDICATE BARS @ 1'-6\" MAX. SPACING", spacing={"value": 1.5, "label": "1'-6\" MAX. SPACING"}),
   ],
   "levels": [
     {"id": "el-top", "at": P(0.5, BWTOP), "label": "EL. VARIES"},
     {"id": "el-seat", "at": P(0, SEATB), "label": "EL."},
     {"id": "el-ftg", "at": P(FH, FTOP), "label": "EL."},
     {"id": "el-bot", "at": P(FH, 0), "label": "EL."},
     {"id": "el-inv", "at": P(SF, WH(SF)), "label": "INV. EL."},
   ],
   "dimensions": [
     dim("seat-hook", "v", [(3.29, SEAT_BAR - 1), (3.29, SEAT_BAR)], [1], ["1'-0\""], conf=L, line=4.1),
     dim("seat-max", "v", [(3.29, SEAT_BAR - 1), (3.29, SEAT_BAR)], [1], ["1'-0\" (MAX.)"], conf=L, line=8.8),
     dim("pile-cov", "v", [(LP + 0.4, PILE_TOP), (LP + 0.4, MAT_B)], [FT(2)], ['2" COV. (TYP.)'], conf=L, line=LP + 0.8),
     dim("hook-zero", "v", [(2.6, MAT_B), (2.6, MAT_B)], [0], ['0" (TYP.)'], conf=L, line=2.8),
     dim("lap-dowel", "v", [(0.11, FTOP), (0.11, 4.75)], [4.75 - FTOP], ["LAP"], conf=S, line=-1.0),
     dim("lap-bw", "v", [(0.17, SEATB), (0.17, 12.57)], [12.57 - SEATB], ["LAP (MIN.)"], conf=S, line=-1.0),
     dim("embed-bw", "v", [(0.17, 8.37), (0.17, SEATB)], [SEATB - 8.37], ["EMBED. (MIN.)"], conf=S, line=-1.0),
     dim("seat-w", "u", [(BWT, SEATB), (2.47, 11.0), (SF, SEATF)], [2.47 - BWT, SF - 2.47], ["", ""], conf=S, line=11.5),
     dim("ftg-w", "u", [(FH, FTOP), (0, FTOP), (SF, FTOP), (FT2, FTOP)], [-FH, SF, FT2 - SF], ["", "", ""],
         overall={"value": r6(FT2 - FH), "label": ""}, conf=S, line=3.0),
     dim("piles", "u", [(FH, 0), (LP, 0), (rp(0), 0), (FT2, 0)], [LP - FH, rp(0) - LP, FT2 - rp(0)], ["", "", ""], conf=S, line=-2.7),
   ],
   "flags": [
     flag("f-blank", "Blank dimension strings (footing heel / stem / toe and overall, seat to ℄ bearings to front, pile layout): the designer fills them in. Drawn at scaled sizes.", (2, -3.4)),
     flag("f-el", "Every level is a placeholder (EL., EL. VARIES, INV. EL.): no elevations are read.", (FH - 0.5, 1.3)),
     flag("f-bars", "INDICATE BAR(S): bar sizes, marks and most spacings are the designer's; drawn where the sheet shows them, as #4 where no size is given.", (5, 6)),
     flag("f-batter", "Pile batter is \"X : 1\": a placeholder, drawn at a scaled 6.2 : 1.", (rp(-1), -1)),
     flag("f-seat", "#8 seat bars: 6\" maximum spacing for steel girders, 8\" for prestressed beams and slab units; the girder type isn't on this sheet.", (2.3, 10.9)),
     flag("f-weep", "Weephole: shown only if required (designer note; Bridge Manual).", (SF + 0.3, WH(SF))),
     flag("f-pile", "Piles: type and size not shown (pile details on BD-MS5).", (LP, -1)),
     flag("f-hdr", "Placement 5 is the header at the top of the backwall (see header detail); its limit isn't drawn in this section.", (0.75, BWTOP + 0.4)),
     flag("f-ws", "Type \"D\" waterstop: detailed on BD-MS3; drawn as a line.", (-0.4, SEATB)),
     flag("f-cover", "Footing cover is 3\" unless noted; the 2\" (TYP.) here is noted, between the bottom bars and the pile tops.", (LP, 0.3)),
     flag("f-star", "* #5 BARS @ 1'-6\" MAX. SPACING REQUIRED FOR SPREAD FOOTINGS (designer note): the bottom bars change with the foundation type.", (3, -0.4)),
   ],
   "references": [
     {"id": "r-hdr", "text": "SEE HEADER DETAIL", "target": "Header detail on BD-AB6", "flag": "f-hdr"},
     {"id": "r-ws", "text": "TYPE \"D\" WATERSTOP", "target": "Type D waterstop details, BD-MS3", "flag": "f-ws"},
     {"id": "r-pile", "text": "Piles", "target": "Pile details, BD-MS5", "flag": "f-pile"},
   ],
   "callouts": [
     co("SEE HEADER DETAIL", "flagged", "f-hdr"), co("5", "flagged", "f-hdr"),
     co("EL. VARIES", "flagged", "el-top", "f-el"), co("EL.", "flagged", "el-seat", "f-el"), co("EL.", "flagged", "el-ftg", "f-el"), co("EL.", "flagged", "el-bot", "f-el"),
     co("INV. EL.", "flagged", "el-inv", "f-el"),
     co("3", "modeled", "bw"), co("2", "modeled", "stem"), co("1", "modeled", "ftg"),
     co("#5 BARS @ 1'-6\" MAX. SPACING", "labeled", "bw-b-x"), co("#5 BARS @ 1'-6\" MAX. SPACING", "labeled", "stem-b-x"),
     co("INDICATE BARS", "flagged", "bw-b", "f-bars"),
     co("INDICATE BARS @ 1'-6\" MAX. SPACING", "flagged", "bw-f-x", "bw-f", "f-bars"),
     co("℄ OF BRGS.", "labeled", "cl-brg"),
     co("LAP (MIN.)", "flagged", "lap-bw", "f-bars"), co("EMBED. (MIN.)", "flagged", "embed-bw", "f-bars"),
     co("TYPE \"D\" WATERSTOP", "flagged", "ws", "f-ws"),
     co("#8 BARS @ 6\" MAX. SPACING FOR STEEL GIRDERS AND 8\" MAX. SPACING FOR PRESTRESSED BEAMS AND SLAB UNITS", "flagged", "seat-x", "f-seat"),
     co("1'-0\"", "labeled", "seat-hook"), co("4% WASH", "labeled", "stem"), co("1'-0\" (MAX.)", "labeled", "seat-max"),
     co("INDICATE BAR", "flagged", "seat", "f-bars"),
     co("6\" DIA. WEEPHOLE @ 4% SLOPE", "labeled", "weep", "f-weep"),
     co("INDICATE BAR", "flagged", "stem-f", "f-bars"), co("INDICATE BAR", "flagged", "stem-b", "f-bars"),
     co("INDICATE BARS @ 1'-0\" MAX. SPACING", "flagged", "stem-f-x", "f-bars"),
     co("LAP", "flagged", "lap-dowel", "f-bars"), co("LAP", "flagged", "dowel-f", "f-bars"),
     co("INDICATE BAR", "flagged", "ftg-bot", "f-bars"), co("INDICATE BAR", "flagged", "dowel-b", "f-bars"),
     co("INDICATE BAR", "flagged", "dowel-f", "f-bars"), co("INDICATE BAR", "flagged", "ftg-top", "f-bars"),
     co('2" COV. (TYP.)', "labeled", "pile-cov"), co('0" (TYP.)', "labeled", "hook-zero"),
     co("X", "flagged", "f-batter", "pile-r"), co("1", "flagged", "f-batter", "pile-r"),
     co("#5 BARS @ 1'-6\" MAX. SPACING (TOP)", "labeled", "ftg-top-x"),
     co("#5 BARS @ 1'-0\" MAX. SPACING (BOT.) *", "labeled", "ftg-bot-x", "f-star"),
   ]},
  {"id": "notes", "type": "notes", "image": 2, "title": "Notes and designer notes (BD-AB6)",
   "callouts": [
     co("COVER FOR STEEL REINFORCEMENT IN FOOTING SHALL BE 3\" UNLESS OTHERWISE NOTED. ALL OTHER COVER SHALL BE 2\" UNLESS OTHERWISE NOTED.", "flagged", "f-cover", "pile-cov"),
     co("NO. INDICATES CONCRETE PLACEMENT NUMBER", "labeled", "ftg", "stem", "bw"),
     co("SHOW WEEPHOLES IF REQUIRED. REFER TO THE NYSDOT BRIDGE MANUAL.", "flagged", "f-weep"),
     co("BARS TO BE PROVIDED WITH HOOK IF NECESSARY FOR DEVELOPMENT.", "flagged", "f-bars"),
     co("FOR TYPE \"D\" WATERSTOP DETAILS, SEE BD-MS3.", "flagged", "f-ws"),
     co("* #5 BARS @ 1'-6\" MAX. SPACING REQUIRED FOR SPREAD FOOTINGS.", "flagged", "f-star"),
   ]},
]})

# ---------------------------------------------------------------- 6. 604-02 drainage structure Type A through P (sheet 2 of 6)
# Section through a rectangular drainage structure "shown with curb box, formed invert, and a monolithically
# cast floor slab". u = 0 at the inside face of the left wall, v = 0 at the bottom of the floor slab.
# Only 10" MIN. (top slab) and 8" MIN. (floor) carry values; WIDTH, RISER HEIGHT, HEIGHT "A" and PAY LIMITS
# are the designer's and are scaled off the sheet (10" top slab = 0.1625" as printed). The wall is 8" from the
# reinforcement table on the same sheet. The floor is drawn at its 8" minimum (the sheet draws about 10"), so
# levels above it are measured from the top of the floor. The riser joint's tongue and groove is drawn square.
DW, DWIDTH, DFL, DTS = FT(8), 3.0, FT(8), FT(10)
D_RT = DFL + 9.64                                   # riser height, scaled
D_ST = D_RT + DTS                                   # top of top slab
D_TP = D_ST + 0.64                                  # top of pavement at the frame, scaled
D_JV = DFL + 5.36                                   # riser joint, scaled
D_OPEN = 2.15                                       # right edge of the top slab opening, scaled
PC, PRO, PRI = (1.52, DFL + 0.97), 0.875, 0.71      # outlet pipe beyond: centre, outside and inside radii (scaled)
pc = lambda r, deg: (PC[0] + r * math.cos(math.radians(deg)), PC[1] + r * math.sin(math.radians(deg)))
def circle(r):
    pts = [pc(r, a) for a in (0, 90, 180, 270)]
    mids = [pc(r, a) for a in (45, 135, 225, 315)]
    return [{"at": P(*pts[i]), "arcMid": P(*mids[i])} for i in range(4)] + [{"at": P(*pts[0])}]
INV_L, INV_R, INV_W = pc(PRO, 205), pc(PRO, 335), DFL + 0.885   # formed invert: slopes from the walls to the pipe
RUNGS = [2.28, 3.33, 4.39, 5.44, 6.49, 7.54, 8.58, 9.63]           # manhole steps as drawn (about 12.6" apart)
write('604-02-drainage-structure', {"title": "Drainage structure Type A through P, with curb box (604-02)", "views": [
  {"id": "sec", "type": "section", "image": 1,
   "title": "DRAINAGE STRUCTURE TYPE A THROUGH P SHOWN WITH CURB BOX, FORMED INVERT, AND A MONOLITHICALLY CAST FLOOR SLAB",
   "elements": [
     el("base", "Floor slab and lower riser (cast monolithically)", "concreteNew", "new", outline(
       (-DW, 0, D), (DWIDTH + DW, 0, D), (DWIDTH + DW, D_JV, S), (DWIDTH, D_JV, S), (DWIDTH, DFL, L), (0, DFL, L), (0, D_JV, S), (-DW, D_JV, S))),
     el("riser-l", "Riser (left wall)", "concreteNew", "new", outline((-DW, D_JV, S), (0, D_JV, S), (0, D_RT, S), (-DW, D_RT, D))),
     el("riser-r", "Riser (right wall)", "concreteNew", "new", outline((DWIDTH, D_JV, S), (DWIDTH + DW, D_JV, S), (DWIDTH + DW, D_RT, D), (DWIDTH, D_RT, S))),
     el("slab-l", "Top slab", "concreteNew", "new", outline((-DW, D_RT, D), (0, D_RT, S), (0, D_ST, S), (-DW, D_ST, L))),
     el("slab-r", "Top slab", "concreteNew", "new", outline((D_OPEN, D_RT, S), (DWIDTH + DW, D_RT, D), (DWIDTH + DW, D_ST, L), (D_OPEN, D_ST, S))),
     el("frame", "Cast frame and grate", "castIron", "new", outline((0.56, D_ST, S), (2.48, D_ST, S), (2.16, D_TP, S), (0.56, D_ST + 0.56, S))),
     el("curb", "Curb box", "castIron", "new", outline((-0.12, D_ST, S), (0.06, D_ST, S), (0.06, D_ST + 1.08, S), (-0.12, D_ST + 1.08, S))),
     el("invert", "Formed invert", "concreteNew", "new", [
       V(0, DFL), V(DWIDTH, DFL), V(DWIDTH, INV_W, S), {"at": P(*INV_R), "conf": S, "arcMid": P(*pc(PRO, 270))}, V(*INV_L, S), V(0, INV_W, S)]),
   ],
   "annotations": [
     {"id": "tp", "kind": "edge", "label": "TOP OF PAVEMENT", "path": line((0.56, D_ST + 0.56), (2.16, D_TP))},
     {"id": "joint-l", "kind": "constructionJoint", "label": "Riser joint", "path": line((-DW, D_JV), (0, D_JV))},
     {"id": "joint-r", "kind": "constructionJoint", "label": "Riser joint", "path": line((DWIDTH, D_JV), (DWIDTH + DW, D_JV))},
     {"id": "pipe-o", "kind": "other", "label": "Outlet pipe, outside (beyond, end flush with the inside of the wall)", "path": circle(PRO)},
     {"id": "pipe-i", "kind": "other", "label": "Outlet pipe, inside (beyond)", "path": circle(PRI)},
     *[{"id": f"step{i + 1}", "kind": "other", "label": "Manhole step", "path": line((0, v), (0.4, v), (0.4, v - 0.08))} for i, v in enumerate(RUNGS)],
   ],
   "dimensions": [
     dim("ts", "v", [(-DW, D_RT), (-DW, D_ST)], [DTS], ['10" MIN.'], conf=L, line=-2.3),
     dim("floor", "v", [(-DW, 0), (-DW, DFL)], [DFL], ['8" MIN.'], conf=L, line=-2.3),
     dim("width", "u", [(0, 7.99), (DWIDTH, 7.99)], [DWIDTH], ["WIDTH"], conf=S, line=7.99),
     dim("riser", "v", [(DWIDTH, DFL), (DWIDTH + DW, D_RT)], [D_RT - DFL], ["RISER HEIGHT"], conf=S, line=4.86),
     dim("ha", "v", [(DWIDTH, DFL), (2.16, D_TP)], [D_TP - DFL], ['HEIGHT "A"'], conf=S, line=6.26),
     dim("pay", "v", [(-DW, 0), (-DW, D_ST)], [D_ST], ["PAY LIMITS"], conf=S, line=-3.83),
   ],
   "flags": [
     flag("f-size", "WIDTH, RISER HEIGHT and HEIGHT \"A\" are the designer's (by structure type and site): drawn scaled off the sheet, never read as values.", (DWIDTH / 2, 7.5)),
     flag("f-pay", "PAY LIMITS: the payment extent, top of the top slab to the bottom of the floor slab. No value is given.", (-DW - 1.5, 5.5)),
     flag("f-wall", "The wall thickness is not dimensioned on this detail: 8\" from the Rectangular Drainage Structure Reinforcement table (8\" for every height up to 21'-0\").", (DWIDTH + DW, 3.5)),
     flag("f-floor", "8\" MIN. is drawn at its limit; the sheet draws the floor about 10\" thick.", (DWIDTH / 2, DFL / 2)),
     flag("f-frame", "Frame, grate and curb box: see Standard Sheets 655 (Note 3). Shape drawn as the section shows, scaled.", (1.3, D_TP + 0.5)),
     flag("f-invert", "Formed invert: flush with the flow line of the outlet pipe (Note 2); its shape is in the FORMED INVERT DETAIL, drawn here as the section shows.", (0.3, 1.2)),
     flag("f-pipe", "Outlet pipe size and type are not shown: drawn about 21\" outside diameter, scaled. Pipe ends are flush with the inside of the wall (Notes 4 & 6).", (PC[0], PC[1] + 1.1)),
     flag("f-steps", "Manhole steps are not labeled on this detail: required where HEIGHT \"A\" is more than 4'-0\" (Note 7); 16\" MAX. spacing per the next detail. Positions as drawn.", (0.6, 6.0)),
     flag("f-scale", "No scale is stated: values without a dimension are scaled off the sheet.", (-DW - 1.5, 9.5)),
   ],
   "references": [
     {"id": "r-note3", "text": "SEE NOTE 3", "target": "Note 3 (frames and grates) on 604-02 sheet 2; Standard Sheets 655", "flag": "f-frame"},
     {"id": "r-invert", "text": "SEE \"FORMED INVERT DETAIL\"", "target": "Formed invert detail, 604-02 sheet 2", "flag": "f-invert"},
   ],
   "callouts": [
     co("CAST FRAME WITH CURB BOX (SEE NOTE 3)", "modeled", "frame", "curb", "f-frame"),
     co("TOP OF PAVEMENT", "labeled", "tp"),
     co('10" MIN.', "labeled", "ts"),
     co('8" MIN.', "labeled", "floor", "f-floor"),
     co("WIDTH", "flagged", "width", "f-size"),
     co("RISER HEIGHT", "flagged", "riser", "f-size"),
     co('HEIGHT "A"', "flagged", "ha", "f-size"),
     co("PAY LIMITS", "flagged", "pay", "f-pay"),
     co('SEE "FORMED INVERT DETAIL"', "modeled", "invert", "f-invert"),
   ]},
]})
