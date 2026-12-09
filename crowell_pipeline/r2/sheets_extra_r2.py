"""Crowell r2: cover, interior elevations, building section, wall-section details, 3D views.
All geometry comes from crowell_model_r2."""
import numpy as np
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon, Rectangle, Circle
from mpl_toolkits.mplot3d.art3d import Poly3DCollection
from crowell_model_r2 import G, WIN, OPEN, ASSUME, ftin, ft, rnd, proj, roof_main_z, grade_south, grade_north
from draw_r2 import *

L, D, T = G['L'], G['D'], G['t_icf']
CONC, EPS, WOOD = '#9a9a9a', '#e9e4d2', '#e3c99a'

def overlay(fig):
    ov = fig.add_axes([0, 0, 1, 1]); ov.set_xlim(0, 17); ov.set_ylim(0, 11); ov.axis('off'); ov._fpi = 1.0
    return ov

# ================================================================= A-00 cover
def cover():
    fig = new_sheet('A-00', 'COVER, INDEX AND NOTES', 'as noted'); ov = overlay(fig)
    t = lambda x, y, s, **k: ov.text(x, y, s, va=k.pop('va', 'top'), fontsize=k.pop('fs', 7), linespacing=1.45, **k)
    t(0.6, 10.3, 'CROWELL RESIDENCE', fs=24, weight='bold'); t(0.6, 9.72, 'Visual views, revision r2   |   redrawn from the permit set dated 11/23/2026', fs=10.5)
    ov.plot([0.6, 14.1], [9.3, 9.3], color=BLK, lw=1.2)
    t(0.6, 9.05, 'SHEET INDEX', fs=8.5, weight='bold')
    idx = [('A-00', 'Cover, index and notes'), ('A-01', 'Basement plan'), ('A-02', 'First floor plan'), ('A-03', 'Second floor plan'), ('A-04', 'South elevation'),
           ('A-05', 'West elevation'), ('A-06', 'North elevation'), ('A-07', 'East elevation'), ('A-08', 'Interior elevations: kitchen wall, fireplace wall'),
           ('A-09', 'Building section A-A'), ('A-10', 'Wall section details (from Sheet 05)'), ('A-11', '3D exterior views (illustrative)')]
    for i, (n, s) in enumerate(idx):
        t(0.6, 8.72 - i * 0.235, n, weight='bold'); t(1.25, 8.72 - i * 0.235, s)
    t(0.6, 5.7, 'HOW TO READ THESE SHEETS', fs=8.5, weight='bold')
    t(0.6, 5.4, 'BLACK is information taken from the permit set. Each black value carries its sheet: S-00 to S-05 are\n'
      'permit Sheets 00 to 05; "S-03 v4" is Sheet 03, view 4 (First Floor - Dimensioning).')
    t(0.6, 4.88, 'DARK BLUE is assumed or scaled, pending an answer from the architect. Each blue value carries its\n'
      'Assumptions_Log ID: A-xx (r1 RFI assumptions), D-xx (new in r2: positions scaled from permit linework,\n'
      'open questions) and "Log S-xx" (builder/owner defaults).', color=BLU)
    t(0.6, 4.13, 'GREY is the permit linework itself, reproduced under the plans, or an element beyond the view plane.', color=GRY)
    t(0.6, 3.82, 'Written dimensions govern. Nothing on these sheets was scaled where a written dimension exists.\n'
      'Dimensions run to the face of stud or ICF insulation (Sheet 03 General Note 2).')
    t(0.6, 3.2, 'ILLUSTRATIVE ONLY (NOT ON THE PLANS)', fs=8.5, weight='bold', color=RED)
    t(0.6, 2.9, 'The following are graphic choices made to help the drawings read. They are not permit information and\n'
      'must not be priced or built from: siding lines and their spacing (Sheet 05 says only "exterior siding");\n'
      'shingle course lines; all colours and tints; glass tint; shadows and the sun angle behind them; garage door\n'
      'section lines; deck baluster pattern; earth and grade fill; every surface and shade on the 3D views (A-11).\n'
      'No landscaping, people, vehicles or furniture are shown.')
    t(0.6, 1.75, 'NOT DRAWN IN r2', fs=8.5, weight='bold')
    t(0.6, 1.45, 'Bath interior elevations (r1 sheet A-09) are withdrawn: the permit set has no bath elevations, fixture heights\n'
      'or finishes (D-12). Fireplace insert, hearth and mantel sizes are not given (Sheet 05 view 5) and are noted, not drawn.\n'
      'Interior partitions are not redrawn; they appear only in the grey Sheet 03 underlay. True north is not shown (D-19).')
    x = 7.65
    t(x, 9.05, 'ASSUMED VALUES THAT SHAPE THESE VIEWS (Assumptions_Log)', fs=8.5, weight='bold', color=BLU)
    rows = [('A-01a', 'Main roof pitch', '6:12'), ('A-01b', 'North cross-gable pitch; ridge level with main ridge', '8:12'), ('A-01c', 'Eave and rake overhang', "1'-6\""),
            ('A-01d', 'Top of roof above Top of Blocks at the wall face', "1'-0\""), ('A-01', 'Ridge height that results', ftin(G['z_ridge'])),
            ('A-02a', 'Garage top of footing', ftin(G['tof_garage'])), ('A-02b', 'Walkout top of footing', ftin(G['tof_walkout'])),
            ('A-02c', 'Footing steps on the north and south walls', 'see A-01'), ('A-02d', 'Garage/basement wall: 8" core ICF to 0\'-0"', 'D-07'),
            ('A-03a', 'Second-floor finished floor', ftin(G['z_2f'])), ('A-03b', 'Second-floor flat ceiling', "8'-0\""), ('A-03d', 'First-floor flat ceiling', ftin(G['clg_1f'])),
            ('A-06a', 'Finished grade profile between -5\'-0" and -10\'-0"', 'scaled, S-04'), ('A-12', 'Chase 6\'-0" x 1\'-0", top / flue', "18'-0\" / 22'-0\""),
            ('A-16', 'Beam line over the basement bearing wall', 'see D-10'), ('Log S-03', 'Deck stair risers', '8'), ('Log S-05', 'Kitchen base cabinet / backsplash', '36" / 18"'),
            ('D-01..05', 'Opening positions scaled from Sheet 03 linework', '5 groups'), ('D-06', 'Cross-gable outside faces (scaled)', rnd(G['xg1'] - G['xg0'])),
            ('D-09', 'Deck posts (4, evenly spaced) and 36" guard', 'diagram')]
    for i, (a, b, c) in enumerate(rows):
        y = 8.72 - i * 0.235
        t(x, y, a, color=BLU, weight='bold'); t(x + 0.85, y, b, color=BLU); t(x + 5.05, y, c, color=BLU)
    t(x, 3.85, 'SOURCE CONFLICTS RECORDED, NOT RESOLVED', fs=8.5, weight='bold')
    t(x, 3.55, "D-10  South string 16'-0\" + 20'-1\" (S-03 v4) is the mirror of the bearing line (S-02, S-03 Basement).\n"
      "D-14  East patio 46'-4\" written; the parts add to 46'-3 1/2\" (S-03 Basement).\n"
      'D-15  Exterior wall 14 3/4" on S-03 linework; 13 1/4" + 1/2" GWB on S-05.\n'
      'D-16  Slab strength and footing dowel notes (S-02) differ from log entries A-07 and Log S-01.\n'
      'D-17  2x12 ledger with LUS210 hangers (S-05) against 18" TJI 560 joists (S-02).\n'
      'Also: lintel schedule marks WIN F and G are not in the window schedule (A-18); second-floor exterior\n'
      'walls are drawn 7 3/4" thick on S-03 while Top of Blocks is 13\'-8" (bears on A-03a, A-03c).', fs=6.6)
    t(x, 1.75, 'FILES', fs=8.5, weight='bold')
    t(x, 1.45, 'phase1_audit.md: audit of r1.   CHANGELOG_r2.md: every change from r1 with its sheet reference.\n'
      'Assumptions_Log tab of the r2 workbook: rows D-01 to D-19 added; no existing row changed.', fs=6.6)
    return ('A-00_cover', fig)

# ================================================================= A-08 interior elevations
def interiors():
    fig = new_sheet('A-08', 'INTERIOR ELEVATIONS', SCALE_NAME[4])
    yN, yS = G['y_n_in'], G['y_s_in']; clg = G['clg_1f']
    # ---- 1: east wall, looking east.  u = feet south of the inside north face
    ax = axs(fig, (-6, 40), (-6.2, 11.6), 4, cy=8.2)
    ax.add_patch(Rectangle((0, 0), 36.0, clg, fc='#faf9f6', ec='none', zorder=1))
    ax.plot([-1.2, 37.2], [0, 0], color=BLK, lw=LW['cut'], zorder=5)
    for u in (0, 36.0): ax.plot([u, u], [0, clg + 1.2], color=BLK, lw=LW['profile'], zorder=5)
    ax.plot([0, 36.0], [clg, clg], color=BLU, lw=0.7, ls=(0, (6, 3)), zorder=5)
    note(ax, 18, clg + 0.35, f"flat ceiling height {ftin(clg)} where the ceiling is flat (A-03d). Vaulted ceiling profile is by the truss manufacturer (S-05) and is not drawn.", c=BLU, ha='center', va='bottom', fs=5.8)
    ops = [o for o in OPEN if o['id'] in ('E-E', 'E-C')]
    for o in ops:
        u0 = yN - o['c'] - o['w'] / 2
        window(ax, u0, o['z0'], o['w'], o['h'], cols=3 if o['mark'] == 'E' else 1, mark=o['mark'])
    s2u = lambda s: 36.0 - s
    pen, rng, snk, dw = G['k_pen'], G['k_range'], G['k_sink'], G['k_dw']; cb, sp = G['cab_base'], G['cab_splash']
    ax.add_patch(Rectangle((s2u(pen[1]), 0), pen[1], cb, fc='#eef0f6', ec=BLU, lw=LW['obj'], zorder=6))
    ax.plot([s2u(pen[1]), 36.0], [0.33, 0.33], color=BLU, lw=LW['fine'], zorder=7)
    for a, b_, lab in ((rng[0], rng[1], 'RANGE'), (dw[0], dw[1], 'DW'), (pen[0], pen[1], 'PENINSULA\n(toward viewer)')):
        ax.add_patch(Rectangle((s2u(b_), 0), b_ - a, cb, fc='white', ec=BLU, lw=LW['obj'], zorder=7))
        ax.text(s2u((a + b_) / 2), cb / 2, lab, ha='center', va='center', fontsize=5.4, color=BLU, zorder=8)
    ax.plot([s2u(snk[1]), s2u(snk[0])], [cb, cb], color=BLU, lw=2.0, zorder=8)
    note(ax, s2u((snk[0] + snk[1]) / 2), cb / 2, 'SINK', c=BLU, ha='center', fs=5.4)
    cE = next(o for o in ops if o['mark'] == 'E'); cC = next(o for o in ops if o['mark'] == 'C')
    e0, e1 = yN - cE['c'] - cE['w'] / 2, yN - cE['c'] + cE['w'] / 2; c0, c1 = yN - cC['c'] - cC['w'] / 2, yN - cC['c'] + cC['w'] / 2
    chain(ax, [(0, e0, "5'-5\"", BLK), (e0, e1, "8'-10 1/2\"  WIN E", BLK), (e1, c0, rnd(c0 - e1), BLK), (c0, c1, "3'-5\"  C", BLK), (c1, 36.0, "3'-11\"", BLK)], -1.5, label='S-03 v4')
    chain(ax, [(0, 36.0, "36'-0\" inside face to inside face (S-03 v4)", BLK)], -2.7)
    chain(ax, [(s2u(pen[1]), s2u(pen[0]), None, BLU), (s2u(pen[0]), s2u(rng[1]), None, BLU), (s2u(rng[1]), s2u(rng[0]), None, BLU), (s2u(rng[0]), s2u(snk[1]), None, BLU),
               (s2u(snk[1]), s2u(snk[0]), None, BLU), (s2u(snk[0]), s2u(dw[1]), None, BLU), (s2u(dw[1]), s2u(dw[0]), None, BLU), (s2u(dw[0]), 36.0, None, BLU)], -3.9, label='scaled (D-11)')
    chain(ax, [(0, 3.0, None, BLK), (3.0, 3.0 + cE['h'], None, BLK)], e0 - 1.0, orient='v')
    chain(ax, [(0, cC['z0'], None, BLK), (cC['z0'], cC['z0'] + cC['h'], None, BLK)], 37.6, orient='v', flip=True)
    chain(ax, [(0, cb, '3\'-0" (Log S-05)', BLU)], s2u(pen[1]) - 1.0, orient='v')
    note(ax, -5.5, 10.6, 'NORTH', fs=5.6, c=GRY); note(ax, 39.5, 10.6, 'SOUTH', fs=5.6, c=GRY, ha='right')
    title(ax, -5.0, -5.3, 1, 'EAST WALL: GREAT ROOM AND KITCHEN, LOOKING EAST', SCALE_NAME[4]); scalebar(ax, 27, -5.4, unit=2.0)
    # ---- 2: north wall at the fireplace, looking north.  u = feet east of the partition
    w = ft(14, 0.5); x0 = G['x_e_in'] - w
    ax = axs(fig, (-6, 22), (-6.2, 11.6), 4, cx=4.2, cy=3.1)
    ax.add_patch(Rectangle((0, 0), w, clg, fc='#faf9f6', ec='none', zorder=1))
    ax.plot([-1.2, w + 1.2], [0, 0], color=BLK, lw=LW['cut'], zorder=5)
    for u in (0, w): ax.plot([u, u], [0, clg + 1.2], color=BLK, lw=LW['profile'], zorder=5)
    ax.plot([0, w], [clg, clg], color=BLU, lw=0.7, ls=(0, (6, 3)), zorder=5)
    segs, x = [], 0.0
    for i in ('N-D4', 'N-D5'):
        o = next(o for o in OPEN if o['id'] == i); u0 = o['c'] - o['w'] / 2 - x0
        window(ax, u0, o['z0'], o['w'], o['h'], mark='D')
        if i == 'N-D4': segs += [(0, u0, None, BLK), (u0, u0 + o['w'], None, BLK)]; x = u0 + o['w']
        else: segs += [(x, G['chase_x0'] - x0, None, BLU), (G['chase_x0'] - x0, G['chase_x1'] - x0, "6'-0\" chase (A-12)", BLU), (G['chase_x1'] - x0, u0, None, BLU), (u0, u0 + o['w'], None, BLK), (u0 + o['w'], w, '6 3/4"', BLK)]
    c0, c1 = G['chase_x0'] - x0, G['chase_x1'] - x0
    ax.add_patch(Rectangle((c0, 0), c1 - c0, clg, fc='#eef0f6', ec=BLU, lw=LW['obj'], ls=(0, (5, 2)), zorder=4))
    ax.text((c0 + c1) / 2, 5.0, 'FIREPLACE (S-05 view 5)\nwood-burning insert,\nflue up through roof.\nHearth: non-combustible.\nMantel optional; if\ncombustible, min. 27"\nclear above the insert.\n\nInsert, hearth and mantel\nsizes are not given\nand are not drawn.', ha='center', va='center', fontsize=5.4, color=BLK, zorder=8, linespacing=1.35)
    chain(ax, segs, -1.5, label='S-03 v4')
    chain(ax, [(0, w, "14'-0 1/2\" partition to east wall (S-03 v4)", BLK)], -3.4)
    chain(ax, [(0, 3.0, None, BLK), (3.0, 3.0 + WIN['D'][1], None, BLK)], -1.0, orient='v')
    note(ax, w / 2, clg + 0.35, f"{ftin(clg)} flat ceiling height (A-03d); vault not drawn", c=BLU, ha='center', va='bottom', fs=5.8)
    title(ax, -5.0, -5.3, 2, 'NORTH WALL AT FIREPLACE, LOOKING NORTH', SCALE_NAME[4]); scalebar(ax, 12, -5.4, unit=2.0, n=3)
    ov = overlay(fig)
    ov.text(8.3, 4.9, 'NOTES', fontsize=8.5, weight='bold', va='top')
    ov.text(8.3, 4.6, '1.  Window sizes and sills: Sheet 03 window schedule. Window positions: Sheet 03 view 4 strings.\n'
            '2.  Kitchen: Sheet 03 shows the range, sink, dishwasher (DW), refrigerator (REF, on the south wall,\n     not in this view) and a peninsula with four stools as plan symbols only. Their positions here are\n     scaled from those symbols (D-11). The 36" counter height is the takeoff default (Log S-05).\n'
            '     No cabinet elevations, uppers, hood, backsplash or finishes are given in the permit set, so\n     none are drawn.\n'
            '3.  Fireplace: only the notes on Sheet 05 view 5 are available. Chase width per A-12.\n'
            '4.  Ceilings: the permit set gives no ceiling heights. Sheet 05 calls vaulted trusses by the\n     manufacturer.\n'
            '5.  Bath elevations are withdrawn (D-12).', fontsize=6.4, va='top', linespacing=1.5)
    return ('A-08_interior_elevations', fig)

# ================================================================= A-09 section
def icf(ax, x0, z0, z1, ec=BLK, z=6):
    """cut ICF wall: EPS / concrete core / EPS (S-05)"""
    e, c = G['t_eps'], G['t_core']
    ax.add_patch(Rectangle((x0, z0), e, z1 - z0, fc=EPS, ec=ec, lw=LW['fine'], zorder=z)); ax.add_patch(Rectangle((x0 + e + c, z0), e, z1 - z0, fc=EPS, ec=ec, lw=LW['fine'], zorder=z))
    ax.add_patch(Rectangle((x0 + e, z0), c, z1 - z0, fc=CONC, ec=ec, lw=LW['fine'], zorder=z, hatch='....'))
    ax.add_patch(Rectangle((x0, z0), T, z1 - z0, fc='none', ec=ec, lw=LW['cut'], zorder=z + 0.5))

def ftg(ax, xc, ztop, ec=BLU, z=6):
    ax.add_patch(Rectangle((xc - G['ftg_w'] / 2, ztop - G['ftg_d']), G['ftg_w'], G['ftg_d'], fc=CONC, ec=ec, lw=LW['cut'], zorder=z, hatch='....'))

def section():
    fig = new_sheet('A-09', 'BUILDING SECTION A-A', SCALE_NAME[8]); ax = axs(fig, (-16, L + 32), (-30, 30), 8)
    xs0, xi, xe = G['x_sep0'], G['x_sep1'], G['x_e_in']; xb0, xb1 = G['xbw0'], G['xbw1']; st = G['slab_t']
    Y = 10.0; zr = roof_main_z(Y); jd = G['joist_1f'] + 0.0625
    # earth
    ax.add_patch(Polygon([(-16, -5), (0, -5), (0, -16), (-16, -16)], closed=True, fc='#ece7dc', ec='none', zorder=1))
    ax.add_patch(Polygon([(T, -5 - st), (xb0, -5 - st), (xb0, -16), (T, -16)], closed=True, fc='#ece7dc', ec='none', zorder=1))
    ax.add_patch(Polygon([(xb1, -10 - st), (L + 20, -10 - st), (L + 20, -16), (xb0, -16), (xb0, -11.5), (xb1, -11.5)], closed=True, fc='#ece7dc', ec='none', zorder=1))
    ax.add_patch(Rectangle((0, -16), T, 16 + G['tof_garage'] - G['ftg_d'], fc='#ece7dc', ec='none', zorder=1))
    for x_ in (0, xe + T - 0.5):
        ax.add_patch(Rectangle((x_, G['z_tob']), 0.5, zr - 0.75 - G['z_tob'], fc=WOOD, ec=BLU, lw=LW['profile'], zorder=6))
    note(ax, -1.2, 17.2, 'frame gable wall\nabove T/Blocks (A-09)', c=BLU, fs=5.4, ha='right', to=(0.25, 16.6))
    ax.plot([-16, 0], [-5, -5], color=BLK, lw=2.2, zorder=9); ax.plot([L + G['patio_e'][0], L + 20], [-10, -10], color=BLK, lw=2.2, zorder=9)
    # walls and footings
    icf(ax, 0, G['tof_garage'], G['z_tob']); ftg(ax, T / 2, G['tof_garage'])
    e04 = next(o for o in OPEN if o['id'] == 'E-E04')
    icf(ax, xe, G['tof_walkout'], -10.0); icf(ax, xe, -10 + e04['h'], G['z_tob']); ftg(ax, xe + T / 2, G['tof_walkout'])
    ax.add_patch(Rectangle((xe, -10), T, e04['h'], fc='white', ec=BLK, lw=LW['fine'], zorder=6))
    note(ax, L + 1.2, -6.6, 'E04 in the cut', fs=5.4, to=(xe + T / 2, -6.6))
    icf(ax, xb0, G['z_bfdn'], 0.0, ec=BLU); ftg(ax, (xb0 + xb1) / 2, G['z_bfdn'], ec=BLK)
    ax.add_patch(Rectangle((xs0, 0), G['t_sep'], zr - 0.75, fc=WOOD, ec=BLK, lw=LW['profile'], zorder=6))
    # slabs
    ax.add_patch(Rectangle((T, -5 - st), xb0 - T, st, fc=CONC, ec=BLK, lw=LW['cut'], zorder=6, hatch='....'))
    ax.add_patch(Rectangle((xb1, -10 - st), xe - xb1, st, fc=CONC, ec=BLK, lw=LW['cut'], zorder=6, hatch='....'))
    ax.add_patch(Rectangle((L, -10 - st), G['patio_e'][0], st, fc=CONC, ec=BLK, lw=LW['obj'], zorder=6, hatch='....'))
    # first floor: 18" TJI + sheathing (S-02)
    ax.add_patch(Rectangle((xb1, -jd), xe - xb1, jd, fc=WOOD, ec=BLK, lw=LW['cut'], zorder=6))
    for x in np.arange(xb1 + 1.333, xe, 1.333): ax.plot([x, x], [-jd, -0.0625], color='#b08f55', lw=0.3, zorder=6.2)
    # basement bearing wall and beam line
    ax.add_patch(Rectangle((G['x_brg0'], -10), G['x_brg1'] - G['x_brg0'], 10 - jd, fc=WOOD, ec=BLU, lw=LW['profile'], zorder=6))
    # suite floor (assumed level) and ceilings
    z2 = G['z_2f']; ax.add_patch(Rectangle((T, z2 - 0.83), xs0 - T, 0.83, fc=WOOD, ec=BLU, lw=LW['profile'], zorder=6))
    ax.plot([T, xs0], [G['z_clg2']] * 2, color=BLU, lw=0.7, ls=(0, (6, 3)), zorder=6)
    # roof at the cut (y = 10 ft) and ridge beyond
    oh = G['oh_rake']
    ax.add_patch(Polygon([(-oh, zr), (L + oh, zr), (L + oh, G['z_ridge']), (-oh, G['z_ridge'])], closed=True, fc='#dcdcde', ec=GRY, lw=LW['beyond'], zorder=2))
    ax.add_patch(Rectangle((-oh, zr - 0.75), L + 2 * oh, 0.75, fc='white', ec=BLU, lw=LW['cut'], zorder=6))
    for x in np.arange(2.0, L, 2.0): ax.plot([x, x], [zr - 0.75, zr], color=BLU, lw=0.25, zorder=6.1)
    # north wall beyond: openings in grey
    for o in OPEN:
        if o['face'] == 'N': window(ax, o['c'] - o['w'] / 2, o['z0'], o['w'], o['h'], z=3, beyond=True)
    for x0_, x1_, zz, name, c in ((T, xb0, -2.2, 'GARAGE', BLK), (xb1, G['x_brg0'], -6.2, 'BASEMENT', BLK), (G['x_brg1'], xe, -6.2, 'BASEMENT', BLK), (T, xs0, z2 + 5.6, 'SUITE (level A-03a)', BLU), (xi, xe, 9.6, 'FIRST FLOOR', BLK)):
        ax.text((x0_ + x1_) / 2, zz, name, ha='center', va='center', fontsize=FS['room'], color=c, zorder=41, bbox=WB)
    note(ax, 44, 6.2, 'Interior partitions, stair and ceiling profile over the\nfirst floor are not drawn: no sections in the permit set.', c=GRY, fs=5.4, ha='center')
    datum(ax, L + 14, L + 19, G['z_ridge'], f"RIDGE beyond {ftin(G['z_ridge'])} (A-01)", BLU)
    datum(ax, L + 14, L + 19, zr, f"ROOF AT CUT {ftin(zr)} (A-01)", BLU)
    datum(ax, L + 14, L + 19, G['z_tob'], "TOP OF BLOCKS 13'-8\" (S-04)"); datum(ax, L + 14, L + 19, z2, f"SECOND FLOOR {ftin(z2)} (A-03a)", BLU)
    datum(ax, L + 14, L + 19, 0, "FIRST FLOOR 0'-0\" (S-04)"); datum(ax, L + 14, L + 19, -5, "GARAGE -5'-0\" (S-04)"); datum(ax, L + 14, L + 19, -10, "BASEMENT -10'-0\" (S-04)")
    chain(ax, [(0, T, '13 1/4"', BLK), (T, xs0, "24'-1\"", BLK), (xs0, xi, '6 3/4"', BLK), (xi, xe, "36'-1\"", BLK), (xe, L, '13 1/4"', BLK), (L, L + G['patio_e'][0], "12'-1\" patio", BLK)], -18.6, label='S-03')
    chain(ax, [(xb0, xb1, None, BLU), (xb1, G['x_brg1'], rnd(G['x_brg1'] - xb1), BLU), (G['x_brg1'], xe, "16'-0\" (D-10)", BLU)], -21.0, label='scaled')
    chain(ax, [(0, L, f"{ftin(L)} out-to-out", BLK)], -23.4)
    chain(ax, [(-5.0, 0.0, None, BLK), (0.0, G['z_tob'], None, BLK)], -5.5, orient='v')
    chain(ax, [(-5.0, z2, rnd(z2 + 5) + ' (A-03a)', BLU), (z2, G['z_clg2'], "8'-0\" (A-03b)", BLU)], 2.7, orient='v')
    chain(ax, [(-10.0, -jd, rnd(10 - jd), BLK), (-jd, 0, '1\'-6 3/4"', BLK)], xe - 4.0, orient='v')
    note(ax, 8, -8.6, f"T/FTG {ftin(G['tof_garage'])} (A-02a)", c=BLU, fs=5.4, to=(T / 2 + 0.9, G['tof_garage'] - 0.2))
    note(ax, L + 3.0, -14.6, f"T/FTG {ftin(G['tof_walkout'])} (A-02b)", c=BLU, fs=5.4, to=(xe + T / 2, G['tof_walkout'] - 0.3))
    note(ax, 14.5, -12.6, "garage/basement wall: 8\" core ICF, T/FTG -10'-10\" (S-04) to 0'-0\" (A-02d, D-07)", c=BLU, fs=5.4, to=(xb0 + T / 2, -9.0))
    note(ax, 33, -3.4, 'TJI 560 joists 18" deep @ 16", T&G sheathing (S-02)', fs=5.4, to=(36, -0.8))
    note(ax, 50, -13.2, '5" slab on 2" rigid insulation, 6 mil VB, 6" #2 stone (S-05)', fs=5.4, to=(52, -10.2))
    note(ax, 3.2, -6.9, '5" garage slab, (2) layers 2" rigid (S-02)', fs=5.4, to=(8, -5.2))
    note(ax, G['x_brg1'] + 1.0, -8.4, 'bearing wall (S-03 Basement)', c=BLU, fs=5.4, to=(G['x_brg1'], -8.4))
    note(ax, xs0 - 1.0, 4.4, '2x6 studs @ 16" to roof (S-02)', fs=5.4, ha='right', to=(xs0 + 0.2, 4.4))
    note(ax, 20, zr + 1.6, 'Roof system per S-05: shingles, 5/8" ZIP, trusses @ 24" by manufacturer, R-49. Slope and height assumed (A-01).', c=BLU, fs=5.6)
    note(ax, 2.0, z2 - 1.6, 'suite floor framing: 2x10 @ 16" (S-02)', c=BLU, fs=5.4)
    title(ax, -14, -26.6, 'A', "SECTION A-A   east-west, 10'-0\" north of the south face, looking north", SCALE_NAME[8]); scalebar(ax, 50, -27.0)
    return ('A-09_section_AA', fig)

# ================================================================= A-10 details
def key(ax, n, x, y, to):
    ax.plot([x, to[0]], [y, to[1]], color=BLK, lw=0.4, zorder=39); ax.add_patch(Circle(to, 0.02, fc=BLK, ec=BLK, zorder=39))
    ax.text(x, y, str(n), ha='center', va='center', fontsize=6.3, weight='bold', zorder=41, bbox=dict(boxstyle='circle,pad=0.18', fc='white', ec=BLK, lw=0.6))

def wall_piece(ax, z0, z1, gwb=True):
    e, c = G['t_eps'], G['t_core']
    ax.add_patch(Rectangle((0, z0), e, z1 - z0, fc=EPS, ec=BLK, lw=LW['obj'], zorder=5)); ax.add_patch(Rectangle((e + c, z0), e, z1 - z0, fc=EPS, ec=BLK, lw=LW['obj'], zorder=5))
    ax.add_patch(Rectangle((e, z0), c, z1 - z0, fc=CONC, ec=BLK, lw=LW['cut'], zorder=5, hatch='....'))
    if gwb: ax.add_patch(Rectangle((T, z0), G['t_gwb'], z1 - z0, fc='white', ec=BLK, lw=LW['fine'], zorder=5))
    for x in (0, T): ax.plot([x - 0.12, x + 0.12 + (0 if x else 0)], [z1, z1], color='white', lw=0)

def details():
    fig = new_sheet('A-10', 'WALL SECTION DETAILS', SCALE_NAME[1]); ov = overlay(fig)
    e, c = G['t_eps'], G['t_core']
    # ---- 1 base of wall
    ax = axs(fig, (-2.3, 2.3), (-12.35, -8.35), 1, cx=2.85, cy=8.3)
    zt = G['z_bfdn']; fw, fd = G['ftg_w'], G['ftg_d']; fx = T / 2 - fw / 2
    ax.add_patch(Rectangle((-2.3, -12.35), 2.3, 4.0, fc='#ece7dc', ec='none', zorder=1)); ax.add_patch(Rectangle((0, -12.35), 2.3, 12.35 - 10 - G['slab_t'], fc='#ece7dc', ec='none', zorder=1))
    ax.add_patch(Rectangle((fx - 0.25, zt - fd - 0.5), fw + 0.5, 0.5, fc='#d8d2c4', ec='#8a8577', lw=LW['fine'], hatch='ooo', zorder=3, alpha=0.99))
    ax.add_patch(Rectangle((fx, zt - fd), fw, fd, fc=CONC, ec=BLK, lw=LW['cut'], hatch='....', zorder=5))
    wall_piece(ax, zt, -8.35, gwb=False); ax.add_patch(Rectangle((T, -10), G['t_gwb'], 1.65, fc='white', ec=BLK, lw=LW['fine'], zorder=5))
    s0 = T; ax.add_patch(Rectangle((s0, -10 - G['slab_t']), 2.3 - s0, G['slab_t'], fc=CONC, ec=BLK, lw=LW['cut'], hatch='....', zorder=5))
    ax.add_patch(Rectangle((s0, -10 - G['slab_t'] - G['ins_t']), 2.3 - s0, G['ins_t'], fc=EPS, ec=BLK, lw=LW['obj'], zorder=5))
    ax.add_patch(Rectangle((fx + fw, -10 - G['slab_t'] - G['ins_t'] - 0.5), 2.3 - fx - fw, 0.5, fc='#d8d2c4', ec=BLK, lw=LW['fine'], hatch='ooo', zorder=4))
    ax.add_patch(Rectangle((fx - 1.0, zt - fd), 1.0, 1.0, fc='#d8d2c4', ec=BLK, lw=LW['fine'], hatch='ooo', zorder=4)); ax.add_patch(Circle((fx - 0.5, zt - fd + 0.5), 1 / 6, fc='white', ec=BLK, lw=LW['obj'], zorder=5))
    ax.plot([-0.03, -0.03], [zt, -8.35], color=BLK, lw=2.0, ls=(0, (3, 1.5)), zorder=6)
    for x in (fx + 0.45, fx + fw - 0.45): ax.add_patch(Circle((x, zt - fd / 2), 0.035, fc=BLK, ec=BLK, zorder=7))
    ax.plot([T / 2, T / 2], [zt - fd + 0.2, -9.0], color=BLK, lw=1.3, zorder=7); ax.plot([T / 2, T / 2 + 0.35], [zt - fd + 0.2, zt - fd + 0.2], color=BLK, lw=1.3, zorder=7)
    chain(ax, [(fx, 0, None, BLU), (0, T, '13 1/4"', BLK), (T, fx + fw, None, BLU)], -12.15, flip=True)
    chain(ax, [(zt - fd, zt, '7"', BLK), (zt, -10.0, '10"', BLK)], -1.9, orient='v')
    ax.text(2.25, -9.93, "BASEMENT -10'-0\"", ha='right', va='bottom', fontsize=5.6); ax.text(-2.25, zt + 0.04, "FDN -10'-10\" (S-04)", ha='left', va='bottom', fontsize=5.6)
    for n, x, y, to in ((1, 1.9, -8.7, (e + c / 2, -8.9)), (2, -1.5, -8.7, (-0.03, -9.2)), (3, 1.9, -9.5, (1.6, -10.2)), (4, 2.0, -11.45, (1.7, -10.5)), (5, 2.0, -11.95, (1.9, -10.85)),
                        (6, -2.0, -11.0, (fx - 0.5, zt - fd + 0.5)), (7, -0.9, -9.6, (fx + 0.3, zt - 0.25)), (8, -1.3, -11.75, (fx + 0.45, zt - fd / 2)), (9, 1.3, -9.15, (T / 2, -9.5)), (10, -2.0, -12.1, (fx + 0.1, zt - fd - 0.25))):
        key(ax, n, x, y, to)
    title(ov, 0.75, 5.95, 1, 'BASE OF WALL', SCALE_NAME[1])
    # ---- 2 first floor at wall
    ax = axs(fig, (-1.3, 3.3), (-2.6, 1.4), 1, cx=7.45, cy=8.3)
    wall_piece(ax, -2.6, 1.4); jd = G['joist_1f']; x0 = T + G['t_gwb']
    ax.add_patch(Rectangle((T, -11.25 / 12 - 0.06), 1.5 / 12, 11.25 / 12, fc=WOOD, ec=BLK, lw=LW['cut'], zorder=7))
    ax.add_patch(Rectangle((T + 0.125, -jd - 0.06), 3.3 - T - 0.125, jd, fc='#f3e6cc', ec=BLK, lw=LW['obj'], zorder=6))
    for z in (-0.06 - 0.115, -jd - 0.06 + 0.115): ax.plot([T + 0.125, 3.3], [z, z], color=BLK, lw=LW['fine'], zorder=6.5)
    ax.add_patch(Rectangle((T + 0.125, -0.06), 3.3 - T - 0.125, 0.06, fc=WOOD, ec=BLK, lw=LW['obj'], zorder=7))
    ax.add_patch(Rectangle((x0, -jd - 0.06 - 0.085), 3.3 - x0, 0.042, fc='white', ec=BLK, lw=LW['fine'], zorder=6))
    ax.plot([e + c - 5 / 12, T + 0.125], [-0.5, -0.5], color=BLK, lw=1.3, zorder=8)
    chain(ax, [(-jd - 0.06, -0.06, '18" (S-02)', BLK)], 2.9, orient='v', flip=True)
    chain(ax, [(-11.25 / 12 - 0.06, -0.06, '11 1/4"', BLK)], 1.75, orient='v', flip=True)
    ax.text(3.25, 0.04, "FIRST FLOOR 0'-0\"", ha='right', va='bottom', fontsize=5.6)
    for n, x, y, to in ((11, 2.9, 1.15, (T + G['t_gwb'] / 2, 0.8)), (12, -0.8, 0.9, (e / 2, 0.7)), (13, -0.8, -0.5, (T + 0.06, -0.75)), (14, -0.8, -1.4, (e + c - 0.2, -0.5)),
                        (15, 2.4, -2.2, (2.5, -1.0)), (16, 2.0, 0.85, (2.0, -0.03)), (17, 1.6, -2.3, (2.0, -jd - 0.12))):
        key(ax, n, x, y, to)
    title(ov, 5.45, 5.95, 2, 'FIRST FLOOR AT WALL', SCALE_NAME[1])
    # ---- 3 top of wall / eave
    ax = axs(fig, (-2.3, 2.3), (12.3, 16.3), 1, cx=12.05, cy=8.3)
    zt = G['z_tob']; wall_piece(ax, 12.3, zt)
    ax.add_patch(Rectangle((e + c / 2 - 7.25 / 24, zt), 7.25 / 12, 1.5 / 12, fc=WOOD, ec=BLK, lw=LW['cut'], zorder=6))
    ax.plot([e + c / 2] * 2, [zt - 7 / 12, zt + 0.22], color=BLK, lw=1.3, zorder=7)
    sm, oh = G['sm'], G['oh_eave']; zw = G['z_roof_wall']; rz = lambda x: zw + sm * x
    ax.add_patch(Polygon([(-oh, rz(-oh)), (2.3, rz(2.3)), (2.3, rz(2.3) - 0.62), (-oh, rz(-oh) - 0.62)], closed=True, fc='#f3e6cc', ec=BLU, lw=LW['profile'], zorder=4))
    ax.plot([-oh, 2.3], [rz(-oh) + 0.05, rz(2.3) + 0.05], color=BLU, lw=1.6, zorder=4.2)
    ax.add_patch(Rectangle((-oh - 0.06, rz(-oh) - 0.62), 0.06, 0.67, fc='white', ec=BLU, lw=LW['obj'], zorder=5))
    ax.plot([-oh, 0], [rz(-oh) - 0.62] * 2, color=BLU, lw=LW['obj'], zorder=5)
    ax.plot([T, 2.3], [zt + 0.125, zt + 0.125 + 0.25 * (2.3 - T)], color=BLU, lw=0.7, ls=(0, (5, 2)), zorder=4.5)
    chain(ax, [(-oh, 0, '1\'-6" (A-01c)', BLU)], 12.75)
    chain(ax, [(zt, zw, '1\'-0" (A-01d)', BLU)], -0.35, orient='v')
    ax.plot([0.7, 1.7, 1.7], [15.6, 15.6, 16.1], color=BLU, lw=0.8); ax.text(1.2, 15.55, '12', fontsize=5.6, color=BLU, ha='center', va='top'); ax.text(1.76, 15.85, '6 (A-01a)', fontsize=5.6, color=BLU, va='center')
    ax.text(2.3, 12.9, "TOP OF BLOCKS 13'-8\" (S-04)", ha='right', va='top', fontsize=5.0); ax.plot([T, 2.25], [zt, zt], color=GRY, lw=0.4, ls=(0, (6, 3)))
    for n, x, y, to in ((18, 2.0, 13.4, (e + c / 2 + 0.25, zt + 0.06)), (19, -1.2, 13.3, (e + c / 2, zt - 0.4)), (20, -2.0, 14.9, (-0.9, rz(-0.9) + 0.05)), (21, -2.0, 13.6, (-0.8, rz(-oh) - 0.62)),
                        (22, 1.9, 14.35, (1.6, rz(1.6) - 0.3)), (23, 1.9, 13.75, (1.9, zt + 0.125 + 0.25 * (1.9 - T)))):
        key(ax, n, x, y, to)
    title(ov, 10.05, 5.95, 3, 'TOP OF WALL AND EAVE', SCALE_NAME[1])
    # ---- keynote legends
    leg = [(0.6, 'BASE OF WALL', ['1   8" concrete core ICF wall, 2.625" EPS Type II each side (S-05)', '2   Waterproofing membrane below grade, one of the types\n     listed on S-05',
            '3   5" concrete slab, 6x6 wire mesh on chairs, radiant tube\n     on the mesh (S-05). 2,500 psi basement, 3,500 psi garage (S-02)', '4   (1) layer 2" rigid insulation on 6 mil vapor barrier (S-05)',
            '5   #2 crushed stone 6" deep min. (S-05)', '6   4" perforated drain pipe with filter fabric in #2 stone,\n     12" x 12" min. (S-05)', '7   21" x 7" min. continuous footing, 3,500 psi (S-02)',
            '8   2-#4 horizontal bars (S-02). Bar positions diagrammatic', '9   #5 vertical dowels @ 3\'-0" lapped into the wall (S-02).\n     Wall bars are not specified (Log S-01)', '10  #2 crushed stone 6" deep under the footing (S-05).\n     Footing centred on the wall: scaled from S-05 (D-13)']),
           (5.3, 'FIRST FLOOR AT WALL', ['11  1/2" GWB, primed and painted (S-05)', '12  Weather barrier and exterior siding (S-05). Siding type\n     not given', '13  Continuous 2x12 PT ledger on the concrete core (S-05)',
            '14  Simpson ICFVL brackets @ 16" max., or 1/2" anchor bolts\n     embedded 5" @ 16" with 2"x2"x3/16" plate washers (S-05)', '15  TJI 560 I-joists, 18" deep @ 16", web stiffeners at\n     bearing (S-02)',
            '16  Min. 48/24 T&G floor sheathing, subfloor adhesive (S-02)', '17  Resilient channel @ 16" and 1/2" Type C GWB (S-02)', 'D-17: a 2x12 ledger with LUS210 hangers (S-05) does not\n     match 18" I-joists (S-02). Drawn as noted; not resolved']),
           (9.9, 'TOP OF WALL AND EAVE', ['18  2x8 sleeper (S-05)', '19  1/2" anchor bolts @ 6\'-0", embedded 7" min.; 32" o.c. at\n     gable-end overhangs and high-uplift zones (S-02, S-05)',
            '20  Architectural shingles on 5/8" ZIP sheathing (S-05).\n     Alternate: insulated standing-seam metal', '21  Vented soffit (S-05). Overhang assumed (A-01c)',
            '22  Vaulted trusses by manufacturer @ 24" (S-05). Heel and\n     pitch assumed (A-01a, A-01d); truss shape not drawn', '23  R-49 batt or spray foam with baffles; 1/2" ceiling GWB\n     (S-05). Ceiling line shown dashed is schematic'])]
    for x, head, items in leg:
        y = 5.3
        for s in items:
            blue = 'assumed' in s or 'D-13' in s or 'Log S-01' in s
            ov.text(x, y, s, fontsize=6.0, va='top', linespacing=1.35, color=BLK); y -= 0.21 + 0.2 * s.count('\n')
    ov.text(0.6, 0.95, 'Redrawn from Sheet 05 view 4 (Wall Section, 1/2" = 1\'-0") and the Sheet 02 notes. Thicknesses are the written ones. Sheet 05 gives no dimension strings on this section;\n'
            'anything positioned by eye from its graphic is blue. Stepped footings: if required, the architect issues a site-specific detail (S-05 note); none is drawn here.', fontsize=6.0, va='top', linespacing=1.4)
    return ('A-10_wall_section_details', fig)

# ================================================================= A-11 3D views (illustrative)
def faces3d():
    F = []
    def add(p, col, edge='#3a3a3a', lw=0.5, n=None): F.append((p, col, edge, lw, n))
    oh = G['oh_eave']; zr = G['z_ridge']; ze = G['z_eave']; zw = G['z_eave'] - 0.6; yr = G['y_ridge']
    wall, roof, trim, glass = '#efe9dc', '#9c9ea1', '#ffffff', '#a9c1cf'
    def zg(x, y):
        s = min(max(y / D, 0), 1); xx = min(max(x, 0), L)
        return grade_south(xx) * (1 - s) + grade_north(xx) * s
    # ground mesh
    xs = np.linspace(-18, L + 18, 14); ys = np.linspace(-26, D + 18, 10)
    for i in range(len(xs) - 1):
        for j in range(len(ys) - 1):
            x0, x1, y0, y1 = xs[i], xs[i + 1], ys[j], ys[j + 1]
            if x0 >= 0 and x1 <= L and y0 >= 0 and y1 <= D: continue
            add([(x0, y0, zg(x0, y0)), (x1, y0, zg(x1, y0)), (x1, y1, zg(x1, y1)), (x0, y1, zg(x0, y1))], '#d9d6c6', '#c9c5b3', 0.2)
    # walls in strips so depth sorting behaves
    def strip_wall(p0, p1, top, n=8):
        for k in range(n):
            a = [p0[0] + (p1[0] - p0[0]) * k / n, p0[1] + (p1[1] - p0[1]) * k / n]; b = [p0[0] + (p1[0] - p0[0]) * (k + 1) / n, p0[1] + (p1[1] - p0[1]) * (k + 1) / n]
            add([(a[0], a[1], zg(*a)), (b[0], b[1], zg(*b)), (b[0], b[1], top(b)), (a[0], a[1], top(a))], wall, None, 0.3)
    strip_wall((0, 0), (L, 0), lambda p: zw); strip_wall((0, D), (L, D), lambda p: zw)
    gz = lambda p: G['z_roof_wall'] - 0.75 + G['sm'] * (yr - abs(p[1] - yr))
    strip_wall((0, 0), (0, D), gz); strip_wall((L, 0), (L, D), gz)
    # main roof, in strips
    n = 8
    for k in range(n):
        xa, xb = -oh + (L + 2 * oh) * k / n, -oh + (L + 2 * oh) * (k + 1) / n
        add([(xa, -oh, ze), (xb, -oh, ze), (xb, yr, zr), (xa, yr, zr)], roof, '#85878a', 0.2)
        add([(xa, D + oh, ze), (xb, D + oh, ze), (xb, yr, zr), (xa, yr, zr)], roof, '#85878a', 0.2)
    # cross gable
    xg0, xg1, xgc = G['xg0'], G['xg1'], G['xgc']; zge, zgw, yv = G['z_geave'], G['z_gwall'] - 0.75, G['y_valley']
    add([(xgc, yr, zr), (xgc, D + oh, zr), (xg0 - oh, D + oh, zge), (xg0 - oh, yv, zge)], roof, '#85878a', 0.3)
    add([(xgc, yr, zr), (xgc, D + oh, zr), (xg1 + oh, D + oh, zge), (xg1 + oh, yv, zge)], roof, '#85878a', 0.3)
    add([(xg0, D + 0.02, zw), (xg1, D + 0.02, zw), (xg1, D + 0.02, zgw), (xgc, D + 0.02, zr - 0.75), (xg0, D + 0.02, zgw)], wall, '#3a3a3a', 0.5, (0, 1, 0))
    # chase
    c0, c1, cp = G['chase_x0'], G['chase_x1'], G['chase_proj']; ct = G['chase_top']
    for p in ([(c0, D + cp, -10), (c1, D + cp, -10), (c1, D + cp, ct), (c0, D + cp, ct)], [(c0, D, -10), (c0, D + cp, -10), (c0, D + cp, ct), (c0, D, ct)],
              [(c1, D, -10), (c1, D + cp, -10), (c1, D + cp, ct), (c1, D, ct)], [(c0, D, ct), (c1, D, ct), (c1, D + cp, ct), (c0, D + cp, ct)]): add(p, '#f5f1e8', n=(0, 1, 0))
    fx = (c0 + c1) / 2
    add([(fx - 0.35, D + 0.5, ct), (fx + 0.35, D + 0.5, ct), (fx + 0.35, D + 0.5, G['flue_top']), (fx - 0.35, D + 0.5, G['flue_top'])], '#bdbdbd', n=(0, 1, 0))
    # deck, guard, stair, posts
    x0, dd = G['x_sep0'], G['deck_d']
    add([(x0, -dd, 0), (L, -dd, 0), (L, 0, 0), (x0, 0, 0)], '#d9c39a'); add([(x0, -dd, -0.95), (L, -dd, -0.95), (L, -dd, 0), (x0, -dd, 0)], '#c9b184')
    add([(L, -dd, -0.95), (L, 0, -0.95), (L, 0, 0), (L, -dd, 0)], '#c9b184'); add([(x0, -dd, -0.95), (x0, 0, -0.95), (x0, 0, 0), (x0, -dd, 0)], '#c9b184')
    sx = G['x_stair0']; gh = G['guard_h']
    for a, b in (((x0, -dd), (sx, -dd)), ((sx + 5, -dd), (L, -dd)), ((L, -dd), (L, 0)), ((x0, -dd), (x0, 0))):
        F.append(([(a[0], a[1], 0), (b[0], b[1], 0), (b[0], b[1], gh), (a[0], a[1], gh)], (0.85, 0.85, 0.85, 0.35), '#555555', 0.4, None))
    add([(sx, -dd, 0), (sx + 5, -dd, 0), (sx + 5, -dd - 5.83, -5), (sx, -dd - 5.83, -5)], '#c9b184')
    for i in range(G['deck_posts']):
        xp = x0 + 0.5 + i * (L - x0 - 1.0) / (G['deck_posts'] - 1)
        add([(xp - 0.23, -dd + 0.4, zg(xp, -dd)), (xp + 0.23, -dd + 0.4, zg(xp, -dd)), (xp + 0.23, -dd + 0.4, -0.95), (xp - 0.23, -dd + 0.4, -0.95)], '#c9b184')
    # patios
    pn, pe = G['patio_n'], G['patio_e']
    add([(L - pn[0] + pe[0], D, -9.97), (L, D, -9.97), (L, D + pn[1], -9.97), (L - pn[0] + pe[0], D + pn[1], -9.97)], '#c4c4c4', '#aaaaaa', 0.3)
    add([(L, 0, -9.97), (L + pe[0], 0, -9.97), (L + pe[0], pe[1], -9.97), (L, pe[1], -9.97)], '#c4c4c4', '#aaaaaa', 0.3)
    # openings, set 0.06 ft outside the wall faces
    for o in OPEN:
        a, b = o['c'] - o['w'] / 2, o['c'] + o['w'] / 2; z0, z1 = o['z0'], o['z0'] + o['h']; d = 0.08
        col = glass if (o['kind'] == 'win' or o['mark'] == 'E04') else ('#cbc3b2' if o['mark'] == 'E02' else '#b9a98a')
        p = {'S': [(a, -d, z0), (b, -d, z0), (b, -d, z1), (a, -d, z1)], 'N': [(a, D + d, z0), (b, D + d, z0), (b, D + d, z1), (a, D + d, z1)],
             'W': [(-d, a, z0), (-d, b, z0), (-d, b, z1), (-d, a, z1)], 'E': [(L + d, a, z0), (L + d, b, z0), (L + d, b, z1), (L + d, a, z1)]}[o['face']]
        F.append((p, col, '#ffffff', 1.1, {'S': (0, -1, 0), 'N': (0, 1, 0), 'W': (-1, 0, 0), 'E': (1, 0, 0)}[o['face']]))
    return F

def shade3d(col, poly, light):
    import matplotlib.colors as mc
    p = np.array(poly, float); nrm = np.cross(p[1] - p[0], p[2] - p[0]); nn = np.linalg.norm(nrm)
    if nn == 0: return col
    k = 0.72 + 0.28 * abs(float(np.dot(nrm / nn, light)))
    r = mc.to_rgba(col); return (r[0] * k, r[1] * k, r[2] * k, r[3])

def views3d():
    fig = new_sheet('A-11', '3D EXTERIOR VIEWS (ILLUSTRATIVE)', 'not to scale')
    F = faces3d()
    for i, (az, name, light) in enumerate(((-58, 'VIEW FROM THE SOUTH-EAST', (0.5, -0.6, 0.62)), (122, 'VIEW FROM THE NORTH-WEST', (-0.5, 0.6, 0.62)), (-128, 'VIEW FROM THE SOUTH-WEST', (-0.5, -0.6, 0.62)), (52, 'VIEW FROM THE NORTH-EAST', (0.5, 0.6, 0.62)))):
        cx, cy = (0.35 + 3.5 + 7.0 * (i % 2)), (10.65 - 2.75 - 5.0 * (i // 2))
        ax = fig.add_axes([(cx - 3.5) / 17, (cy - 2.45) / 11, 7.0 / 17, 4.9 / 11], projection='3d', computed_zorder=False)
        lv = np.array(light) / np.linalg.norm(light)
        el = np.radians(20); a_ = np.radians(az); vd = (np.cos(el) * np.cos(a_), np.cos(el) * np.sin(a_), np.sin(el))
        for grp in ([f for f in F if f[4] is None], [f for f in F if f[4] is not None and np.dot(f[4], vd) > 0.05]):
            fc = [shade3d(f[1], f[0], lv) for f in grp]
            ax.add_collection3d(Poly3DCollection([f[0] for f in grp], facecolors=fc, edgecolors=[f[2] or c_ for f, c_ in zip(grp, fc)], linewidths=[f[3] for f in grp]))
        ax.set_xlim(-12, L + 12); ax.set_ylim(D / 2 - L / 2 - 12, D / 2 + L / 2 + 12); ax.set_zlim(-22, 40)
        ax.set_box_aspect((L + 24, L + 24, 62), zoom=1.55); ax.view_init(elev=20, azim=az); ax.set_proj_type('ortho'); ax.set_axis_off()
        fig.text(cx / 17, (cy - 2.2) / 11, name, ha='center', fontsize=8.5, weight='bold')
    fig.text(0.6 / 17, 0.42 / 11, 'Massing generated from the same model as sheets A-01 to A-10. Roof pitch, overhangs, ridge, cross gable, chase height, grades and deck posts are assumed (A-01, A-06a, A-12, D-06, D-09). '
             'All colours, shading and surfaces are illustrative (D-18).', fontsize=6.0, color=BLU)
    return ('A-11_3d_views', fig)
