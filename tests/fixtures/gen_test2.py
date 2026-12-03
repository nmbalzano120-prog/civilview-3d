"""Builds test2-st55.json (Test 2, ST-55) from the sheet's labeled dimensions. Run: python3 tests/fixtures/gen_test2.py"""
import json, math, os
HERE = os.path.dirname(os.path.abspath(__file__))
r6 = lambda x: round(x, 6)
P = lambda u, v: [r6(u), r6(v)]
FT = lambda inch: inch / 12

Rin, Rcl, Rout = 11.75, 14.25, 16.75
Cu = -FT(25)                         # C is 2'-1" left of the radius point's vertical line
Cv = -math.sqrt(Rin**2 - Cu**2)      # ...and on the gutter inner edge (R 11'-9")
C = (Cu, Cv)
B = (C[0] - FT(46), C[1] + FT(17))   # 3'-10" and 1'-5"
A = (B[0] - FT(38), B[1] + FT(32))   # 3'-2" and 2'-8"
D = (FT(58), Cv)                     # 4'-10" right of the radius point line
def arc_mid(r, a0, a1):
    m = math.radians((a0 + a1) / 2); return P(r * math.cos(m), r * math.sin(m))
def ang(p): return math.degrees(math.atan2(p[1], p[0])) % 360
E_cl = (-math.sqrt(Rcl**2 - Cv**2), Cv)
E_out = (-math.sqrt(Rout**2 - Cv**2), Cv)

def unit(a, b):
    d = (b[0]-a[0], b[1]-a[1]); L = math.hypot(*d); return (d[0]/L, d[1]/L), L
BC_dir, BC_len = unit(B, C)
G1 = (B[0] + BC_dir[0]*1.34, B[1] + BC_dir[1]*1.34)    # gap start: scaled from the drawing
G2 = (G1[0] + BC_dir[0]*1.0, G1[1] + BC_dir[1]*1.0)    # 1'-0" GAP
lab = lambda p, c='labeled', **k: dict(at=P(*p), conf=c, **k)

def left_offset(path, t_pt, w):
    # mitred offset to the left at a vertex index for a polyline path
    i = t_pt
    def n(a, b):
        (dx, dy), _ = unit(a, b); return (-dy, dx)
    pts = path
    if i == 0: nn = n(pts[0], pts[1]); m = nn
    elif i == len(pts)-1: nn = n(pts[-2], pts[-1]); m = nn
    else:
        n1, n2 = n(pts[i-1], pts[i]), n(pts[i], pts[i+1]); den = 1 + n1[0]*n2[0] + n1[1]*n2[1]
        m = ((n1[0]+n2[0])/den, (n1[1]+n2[1])/den)
    return (pts[i][0] + m[0]*w, pts[i][1] + m[1]*w)

curb_path = [A, B, C, D]
Bb = left_offset(curb_path, 1, FT(5)); Cb = left_offset(curb_path, 2, FT(5))
plan = {
  "id": "layout", "type": "plan", "title": "LAYOUT OF DRAINAGE CURBING AND STONE GUTTER", "scale": "NOT TO SCALE",
  "elements": [
    {"id": "stone-curb", "name": "Stone curb (Type A)", "note": "ITEM 609.0301", "material": "stone", "phase": "new",
     "band": {"path": [lab(A, 'derived'), lab(B, 'derived'), lab(C), lab(D)], "width": r6(FT(5)), "side": "left"}},
    {"id": "backing-1", "name": "Concrete backing", "material": "concrete", "phase": "new",
     "band": {"path": [lab(A, 'derived'), lab(B, 'derived'), lab(G1, 'scaled')], "width": r6(FT(6)), "side": "left", "offset": r6(FT(5))}},
    {"id": "backing-2", "name": "Concrete backing", "material": "concrete", "phase": "new",
     "band": {"path": [lab(G2, 'scaled'), lab(C), lab(D)], "width": r6(FT(6)), "side": "left", "offset": r6(FT(5))}},
  ],
  "annotations": [
    {"id": "gutter-cl", "kind": "centerline", "label": "℄ of stone gutter",
     "path": [dict(at=P(-Rcl, 0), arcMid=arc_mid(Rcl, 180, ang(E_cl)), conf='labeled'), lab(E_cl, 'derived')]},
    {"id": "gutter-edge-out", "kind": "edge", "label": "Edge of stone gutter",
     "path": [dict(at=P(-Rout, 0), arcMid=arc_mid(Rout, 180, ang(E_out)), conf='labeled'), lab(E_out, 'derived')]},
    {"id": "gutter-edge-in", "kind": "edge",
     "path": [dict(at=P(-Rin, 0), arcMid=arc_mid(Rin, 180, ang(C)), conf='labeled'), lab(C)]},
    {"id": "curb-line", "kind": "other", "path": [lab((-12.6, Cv), 'scaled'), lab(D)]},
    {"id": "radius-point-line", "kind": "other", "path": [lab((0, -1.5), 'scaled'), lab((0, Cv), 'labeled')]},
    {"id": "joint-b", "kind": "constructionJoint", "label": "Curb joint (alternate joint detail)", "path": [lab(B, 'derived'), lab(Bb, 'derived')]},
    {"id": "joint-c", "kind": "constructionJoint", "path": [lab(C), lab(Cb, 'derived')]},
  ],
  "dimensions": [
    {"id": "gutter-width", "axis": "u", "line": 1.4, "points": [P(-Rout, 0), P(-Rcl, 0), P(-Rin, 0)], "values": [2.5, 2.5], "labels": ["2'-6\"", "2'-6\""]},
    {"id": "r-inner", "axis": "radius", "points": [P(0, 0), P(-Rin, 0)], "values": [Rin], "labels": ["R 11'-9\""]},
    {"id": "r-cl", "axis": "radius", "points": [P(0, 0), arc_mid(Rcl, 194.4, 194.4)], "values": [Rcl], "labels": ["R 14'-3\""]},
    {"id": "r-outer", "axis": "radius", "points": [P(0, 0), arc_mid(Rout, 209.1, 209.1)], "values": [Rout], "labels": ["R 16'-9\""]},
    {"id": "curb-x", "axis": "u", "line": -13.94, "points": [P(*A), P(*B), P(*C), P(0, Cv), P(*D)],
     "values": [r6(FT(38)), r6(FT(46)), r6(FT(25)), r6(FT(58))], "labels": ["3'-2\"", "3'-10\"", "2'-1\"", "4'-10\""]},
    {"id": "curb-x-7ft", "axis": "u", "line": -14.97, "points": [P(*A), P(*C)], "values": [7], "labels": ["7'-0\""]},
    {"id": "curb-y", "axis": "v", "line": -9.95, "points": [P(*A), P(*B), P(*C)], "values": [r6(FT(32)), r6(FT(17))], "labels": ["2'-8\"", "1'-5\""],
     "overall": {"value": r6(FT(49)), "label": "4'-1\""}},
    {"id": "stone-length-ab", "axis": "aligned", "line": 1.2, "points": [P(*A), P(*B)], "values": [r6(FT(49))], "labels": ["4'-1\" (TYP.)"]},
    {"id": "stone-length", "axis": "aligned", "line": -1.2, "points": [P(*B), P(*C)], "values": [r6(FT(49))], "labels": ["4'-1\" (TYP.)"]},
    {"id": "curb-width", "axis": "v", "line": -0.545, "points": [P(-0.545, Cv), P(-0.545, Cv + FT(5))], "values": [r6(FT(5))], "labels": ["5\""]},
    {"id": "backing-depth", "axis": "v", "line": 1.56, "points": [P(1.56, Cv), P(1.56, Cv + FT(11))], "values": [r6(FT(11))], "labels": ["11\""]},
  ],
  "image": 1,
  "callouts": [
    {"text": "℄ OF STONE GUTTER", "status": "labeled", "ids": ["gutter-cl"]},
    {"text": "PT", "status": "labeled", "ids": ["gutter-cl"]},
    {"text": "2'-6\" 2'-6\"", "status": "labeled", "ids": ["gutter-width"]},
    {"text": "R 11'-9\"", "status": "labeled", "ids": ["r-inner"]},
    {"text": "R 14'-3\"", "status": "labeled", "ids": ["r-cl"]},
    {"text": "R 16'-9\"", "status": "labeled", "ids": ["r-outer"]},
    {"text": "STONE CURB (TYPE A) ITEM 609.0301", "status": "modeled", "ids": ["stone-curb"]},
    {"text": "CONCRETE BACKING", "status": "modeled", "ids": ["backing-1", "backing-2"]},
    {"text": "1'-0\" GAP", "status": "flagged", "ids": ["gap", "backing-1", "backing-2"]},
    {"text": "11\"", "status": "labeled", "ids": ["backing-depth"]},
    {"text": "5\"", "status": "labeled", "ids": ["curb-width"]},
    {"text": "40°", "status": "modeled", "ids": ["stone-curb"]},
    {"text": "20°", "status": "modeled", "ids": ["stone-curb"]},
    {"text": "4'-1\" (TYP.)", "status": "labeled", "ids": ["stone-length", "stone-length-ab"]},
    {"text": "3'-2\" 3'-10\" 2'-1\" 4'-10\"", "status": "labeled", "ids": ["curb-x"]},
    {"text": "7'-0\"", "status": "labeled", "ids": ["curb-x-7ft"]},
    {"text": "4'-1\" 2'-8\" 1'-5\"", "status": "labeled", "ids": ["curb-y"]},
    {"text": "END OF BARRIER", "status": "flagged", "ids": ["barrier-end"]},
    {"text": "NOTE: TRANSITION RAIL TUBES NOT SHOWN FOR CLARITY.", "status": "flagged", "ids": ["posts"]},
  ],
  "flags": [
    {"id": "beyond-pt", "at": P(-Rcl, 0.6), "text": "The stone gutter continues beyond the PT; that length is not shown on this detail."},
    {"id": "posts", "at": P(-4.16, -10.12), "text": "Guide rail posts are drawn (6) but their size, height and spacing aren't dimensioned here (see ST-52). Transition rail tubes are not shown (sheet note)."},
    {"id": "barrier-end", "at": P(*D), "text": "End of barrier: the barrier is detailed on ST-52 and ST-53, not on this crop."},
    {"id": "gap", "at": P((G1[0]+G2[0])/2, (G1[1]+G2[1])/2 + 0.7), "text": "1'-0\" gap: read as a break in the concrete backing at the first post; its position along the curb is scaled, not dimensioned."},
  ],
}

gutter = json.load(open(os.path.join(HERE, 'test2-gutter-section.json')))['views'][0]
gutter['anchor'] = {"ref": "gutter-cl", "endCut": "curb-line"}
gutter['image'] = 2

s1, s2, s_end = FT(49), FT(98), 8.9
elev = {
  "id": "curb-taper", "type": "elevation", "title": "ELEVATION OF CURB TAPER", "scale": "NOT TO SCALE",
  "anchor": {"ref": "stone-curb"},
  "elements": [
    {"id": "stone-curb", "name": "Stone curb (Type A)", "note": "ITEM 609.0301", "material": "stone", "phase": "new", "continues": "end",
     "outline": [lab((0, 0)), lab((s1, 0.5)), lab((s_end, 0.5), 'scaled'), lab((s_end, -FT(10)), 'scaled'), lab((s1, -FT(10)), 'scaled'), lab((0.16, -1.3), 'scaled')]},
  ],
  "annotations": [
    {"id": "ground", "kind": "groundLine", "label": "Ground line", "path": [lab((-3.2, 0), 'scaled'), lab((s_end, 0), 'scaled')]},
    {"id": "joint-1", "kind": "constructionJoint", "path": [lab((s1, -FT(10)), 'scaled'), lab((s1, 0.5))]},
    {"id": "joint-2", "kind": "constructionJoint", "path": [lab((s2, -FT(10)), 'scaled'), lab((s2, 0.5))]},
  ],
  "dimensions": [
    {"id": "stones", "axis": "u", "line": 1.3, "points": [P(0, 0), P(s1, 0.5), P(s2, 0.5)], "values": [r6(s1), r6(s1)], "labels": ["4'-1\"", "4'-1\""]},
    {"id": "curb-height", "axis": "v", "line": 9.6, "points": [P(s_end, 0), P(s_end, 0.5)], "values": [0.5], "labels": ["6\" (TYP.) (CURB HEIGHT)"]},
  ],
  "image": 3,
  "callouts": [
    {"text": "4'-1\" 4'-1\"", "status": "labeled", "ids": ["stones"]},
    {"text": "6\" (TYP.) (CURB HEIGHT)", "status": "labeled", "ids": ["curb-height"]},
    {"text": "SLOPE LAST SECTION OF CURB TO MEET GROUND LINE", "status": "modeled", "ids": ["stone-curb"]},
    {"text": "GROUND LINE", "status": "labeled", "ids": ["ground"]},
    {"text": "STONE CURB (TYPE A) ITEM 609.0301", "status": "modeled", "ids": ["stone-curb"]},
  ],
  "flags": [
    {"id": "curb-depth", "at": P(2.2, -1.0), "text": "Curb depth below ground is drawn but not dimensioned; scaled at about 1'-4\"."},
  ],
}
out = {"title": "ST-55 Approach drainage: stone curb and stone gutter", "views": [plan, gutter, elev]}
json.dump(out, open(os.path.join(HERE, 'test2-st55.json'), 'w'), indent=2, ensure_ascii=False)
print("wrote", os.path.join(HERE, "test2-st55.json"))
