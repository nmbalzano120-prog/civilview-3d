"""Builds the synthetic golden models (tests/fixtures/synthetic/*.json): drawing types the hand-read set lacks,
written as models first and then rendered into sheets by scripts/synth/ (see tests/fixtures/README.md).
Run from the repo root: python3 -I tests/fixtures/gen_synthetic.py

The model is the answer: the rendered sheet is drawn from it, so every label is exact by construction.
Dimensions and labels only: no names or seals.
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'synthetic')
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

def write(name, model):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name + '.json'), 'w') as f:
        json.dump(model, f, indent=1, ensure_ascii=False)
        f.write('\n')

# ---------------------------------------------------------------- 1. Roadway typical section
# u = 0 at the crown (℄ construction and P.G.L.), v = 0 at the finished grade there. Looking up station:
# left, a 10' shoulder at 4%, then a 1:4 foreslope to a 2' flat-bottomed ditch and a 1:2 backslope;
# right, the other shoulder ends at a concrete curb with a 6" reveal.
LANE, SHLD = 12.0, 10.0
EDGE = LANE + SHLD                                   # 22': edge of shoulder
LANE_SLOPE, SHLD_SLOPE = 0.02, 0.04
surf = lambda u: -LANE_SLOPE * min(abs(u), LANE) - SHLD_SLOPE * max(abs(u) - LANE, 0)
SH_V = surf(EDGE)                                    # -0.64 at either edge of shoulder
LAYERS = [  # id, name, material, thickness (in), callout as written
    ("top", "Asphalt top course", "asphalt", 1.5, '1½" ASPHALT TOP COURSE'),
    ("binder", "Asphalt binder course", "binder", 2.5, '2½" ASPHALT BINDER COURSE'),
    ("base", "Asphalt base course", "base", 6.0, '6" ASPHALT BASE COURSE'),
    ("subbase", "Subbase course", "subbase", 12.0, '12" SUBBASE COURSE'),
]
DEPTH_LABELS = ['1½"', '2½"', '6"', "1'-0\""]
BREAKS = [-EDGE, -LANE, 0, LANE, EDGE]               # where the surface changes slope
depths = [0.0]
for _, _, _, t, _ in LAYERS:
    depths.append(depths[-1] + FT(t))

def layer(i):
    lid, name, mat, _, _ = LAYERS[i]
    top = [(u, surf(u) - depths[i], D) for u in BREAKS]
    bot = [(u, surf(u) - depths[i + 1], D) for u in reversed(BREAKS)]
    return el(lid, name, mat, "new", outline(*top, *bot))

CURB_W, REVEAL, CURB_H = FT(8), FT(6), FT(20)
CURB_U1, CURB_TOP = EDGE + CURB_W, SH_V + REVEAL
CURB_BOT = CURB_TOP - CURB_H
DITCH_D, FORE, BACK, BOTTOM_W, BACK_RISE = 3.0, 4.0, 2.0, 2.0, 4.0
DITCH_V = SH_V - DITCH_D
FS_TOE = -EDGE - FORE * DITCH_D                      # -34: toe of foreslope
BS_TOE = FS_TOE - BOTTOM_W                           # -36: toe of backslope
BS_TOP = BS_TOE - BACK * BACK_RISE                   # -44: top of backslope
BS_V = DITCH_V + BACK_RISE

write('roadway-typical', {"title": "Roadway typical section (synthetic)", "views": [{
  "id": "typ", "type": "section", "image": 1, "title": "TYPICAL SECTION", "scale": '3/8" = 1\'-0"',
  "elements": [
    *[layer(i) for i in range(len(LAYERS))],
    el("curb", "Concrete curb", "concreteNew", "new",
       outline((EDGE, CURB_BOT), (CURB_U1, CURB_BOT), (CURB_U1, CURB_TOP), (EDGE, CURB_TOP))),
  ],
  "annotations": [
    {"id": "cl", "kind": "centerline", "label": "℄ CONSTRUCTION AND P.G.L.", "path": line((0, -2.5), (0, 4.5))},
    {"id": "grading", "kind": "groundLine", "label": "Graded ditch",
     "path": line((-EDGE, SH_V), (FS_TOE, DITCH_V), (BS_TOE, DITCH_V), (BS_TOP, BS_V), (BS_TOP - 3, BS_V))},
    {"id": "ground-r", "kind": "groundLine", "label": "Ground behind curb", "path": line((CURB_U1, CURB_TOP), (CURB_U1 + 4, CURB_TOP))},
  ],
  "dimensions": [
    dim("widths", "u", [(u, surf(u)) for u in BREAKS], [SHLD, LANE, LANE, SHLD],
        ["10'-0\"", "12'-0\"", "12'-0\"", "10'-0\""], overall={"value": 2 * EDGE, "label": "44'-0\""}, conf=L, line=3.5),
    dim("depths", "v", [(-EDGE, SH_V - d) for d in depths], [FT(t) for *_, t, _ in LAYERS], DEPTH_LABELS,
        overall={"value": depths[-1], "label": "1'-10\""}, conf=L, line=-EDGE - 0.5),
    dim("ditch", "u", [(BS_TOP, BS_V), (BS_TOE, DITCH_V), (FS_TOE, DITCH_V), (-EDGE, SH_V)], [BACK * BACK_RISE, BOTTOM_W, FORE * DITCH_D],
        ["8'-0\"", "2'-0\"", "12'-0\""], conf=L, line=DITCH_V - 1.5),
    dim("ditch-depth", "v", [(FS_TOE, DITCH_V), (-EDGE, SH_V)], [DITCH_D], ["3'-0\""], conf=L, line=FS_TOE - 1),
    dim("curb-w", "u", [(EDGE, CURB_TOP), (CURB_U1, CURB_TOP)], [CURB_W], ['8"'], conf=L, line=CURB_TOP + 1.2),
    dim("reveal", "v", [(EDGE, SH_V), (EDGE, CURB_TOP)], [REVEAL], ['6"'], conf=L, line=EDGE - 1.2),
    dim("curb-h", "v", [(CURB_U1, CURB_BOT), (CURB_U1, CURB_TOP)], [CURB_H], ["1'-8\""], conf=L, line=CURB_U1 + 1.2),
  ],
  "callouts": [
    *[co(c, "modeled", lid) for lid, _, _, _, c in LAYERS],
    co("CONCRETE CURB", "modeled", "curb"),
    co("TRAVEL LANE", "labeled", "widths"), co("SHOULDER", "labeled", "widths"),
    co("10'-0\"", "labeled", "widths"), co("12'-0\"", "labeled", "widths", "ditch"), co("44'-0\"", "labeled", "widths"),
    co("2%", "labeled", "top"), co("4%", "labeled", "top"),
    co("℄ CONSTRUCTION AND P.G.L.", "labeled", "cl"),
    co('1½"', "labeled", "depths"), co('2½"', "labeled", "depths"), co('6"', "labeled", "depths", "reveal"),
    co("1'-0\"", "labeled", "depths"), co("1'-10\"", "labeled", "depths"),
    co("1:4", "labeled", "grading"), co("1:2", "labeled", "grading"), co("DITCH", "labeled", "grading"),
    co("8'-0\"", "labeled", "ditch"), co("2'-0\"", "labeled", "ditch"), co("3'-0\"", "labeled", "ditch-depth"),
    co('8"', "labeled", "curb-w"), co("1'-8\"", "labeled", "curb-h"),
  ],
}]})
