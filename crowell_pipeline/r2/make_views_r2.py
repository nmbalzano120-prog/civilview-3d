#!/usr/bin/env python3
"""Crowell Residence visual views, revision r2.

Every view is generated from crowell_model_r2 (one geometry model).  Sheets are drawn at an
exact scale on 17 x 11.  BLACK = permit set, DARK BLUE = Assumptions_Log, GREY = permit
linework underlay or elements beyond.  Output: outputs/crowell_visual_views_r2.pdf + PNGs.

usage: python3 make_views_r2.py [permit.pdf]
"""
import sys, os, glob
import numpy as np
import fitz
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon, Rectangle, Circle
from matplotlib.backends.backend_pdf import PdfPages
from crowell_model_r2 import (G, WIN, OPEN, ftin, ft, rnd, proj, face_len, roof_main_z, grade_south, grade_north,
                              tof_south, tof_north)
from draw_r2 import *

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'outputs')
L, D, T = G['L'], G['D'], G['t_icf']
PT = 9.0                                   # 1/8" = 1'-0" on the permit sheets: 9 pt per foot
# registration of the Sheet 03 plans (rotated-page points of the outside SW corner), found from the
# heavy wall linework and checked in verify_r2.py against the written dimensions
REG = {'first': (1561.7, 533.5), 'second': (704.3, 1299.6), 'basement': (1270.2 - L * PT, 533.0)}
BAND = {'basement': lambda z: z < -5, 'first': lambda z: -5 <= z < 9, 'second': lambda z: z >= 9}
WALLC, ROOFC, ROOFL = '#f3efe6', '#a9abad', '#8b8d90'
SIDL = '#d6d0c2'

def find_pdf(arg=None):
    if arg: return arg
    c = sorted(glob.glob(os.path.join(HERE, '..', 'inputs', '*Permit_Drawings*.pdf')))
    if not c: sys.exit('permit PDF not found - pass its path as the first argument')
    return c[0]

def face_ops(face, band):
    return sorted((o for o in OPEN if o['face'] == face and band(o['z0'])), key=lambda o: o['c'])

def opening_segs(face, band, a0, a1, flip=False):
    """gap / opening / gap along a face.  Opening widths are schedule sizes (black).  A gap is
    black when the openings on both sides are fixed by written dimensions, blue otherwise."""
    ops = [o for o in face_ops(face, band) if o['c'] - o['w'] / 2 >= a0 - 0.01 and o['c'] + o['w'] / 2 <= a1 + 0.01]
    if not ops: return []
    segs, x, prev = [], a0, 'written'
    for o in ops:
        a, b = o['c'] - o['w'] / 2, o['c'] + o['w'] / 2
        if a - x > 0.04: segs.append((x, a, None, BLK if (prev == 'written' and o['basis'] == 'written') else BLU))
        segs.append((a, b, None, BLK)); x, prev = b, o['basis']
    if a1 - x > 0.02: segs.append((x, a1, None, BLK if prev == 'written' else BLU))
    if flip:
        fl = face_len(face); segs = [(fl - b, fl - a, t_, c) for a, b, t_, c in reversed(segs)]
    return segs

# ================================================================= plans
def underlay(ax, page, key, box, tone=0.42):
    """grey raster of the permit plan inside box = (x0, y0, x1, y1) model feet"""
    ox, oy = REG[key]
    clip = fitz.Rect(ox + box[0] * PT, oy - box[3] * PT, ox + box[2] * PT, oy - box[1] * PT)
    pm = page.get_pixmap(dpi=300, clip=clip, colorspace=fitz.csGRAY)
    img = np.frombuffer(pm.samples, dtype=np.uint8).reshape(pm.height, pm.width).astype(float)
    img = 255 - (255 - img) * tone
    ax.imshow(img, cmap='gray', vmin=0, vmax=255, extent=[box[0], box[2], box[1], box[3]], interpolation='lanczos', zorder=0, aspect='auto')

def plan_wall(ax, face, band, a0, a1, ec=BLK):
    """poche the cut ICF wall of one face between a0 and a1, leaving the openings"""
    def rect(a, b, **k):
        if face == 'S': ax.add_patch(Rectangle((a, 0), b - a, T, **k))
        elif face == 'N': ax.add_patch(Rectangle((a, D - T), b - a, T, **k))
        elif face == 'W': ax.add_patch(Rectangle((0, a), T, b - a, **k))
        else: ax.add_patch(Rectangle((L - T, a), T, b - a, **k))
    x = a0
    for o in face_ops(face, band) + [None]:
        a, b = (o['c'] - o['w'] / 2, o['c'] + o['w'] / 2) if o else (a1, a1)
        if a < a0 - 0.01 or b > a1 + 0.01: continue
        if a - x > 0.01: rect(x, a, fc='#5a5a5a', ec=ec, lw=LW['cut'], zorder=3)
        if o:
            rect(a, b, fc='white', ec=BLK, lw=LW['fine'], zorder=3)
            if o['kind'] == 'win':
                m = T / 2
                if face in 'SN':
                    y = m if face == 'S' else D - m
                    for dy in (-0.12, 0.12): ax.plot([a, b], [y + dy] * 2, color=BLK, lw=LW['fine'], zorder=4)
                else:
                    xx = m if face == 'W' else L - m
                    for dx in (-0.12, 0.12): ax.plot([xx + dx] * 2, [a, b], color=BLK, lw=LW['fine'], zorder=4)
        x = b

def tags(ax, key, off=2.0):
    for o in OPEN:
        if not BAND[key](o['z0']): continue
        f = o['face']; c = o['c']
        x, y = {'S': (c, -off), 'N': (c, D + off), 'W': (-off, c), 'E': (L + off, c)}[f]
        ax.text(x, y, o['mark'], ha='center', va='center', fontsize=5.3, color=BLK, zorder=35,
                bbox=dict(boxstyle='round,pad=0.14' if o['kind'] == 'door' else 'circle,pad=0.14', fc='white', ec=BLK, lw=0.4))

def section_mark(ax, x0, x1, y=10.0):
    ax.plot([x0, x0 + 5], [y, y], color=RED, lw=1.4, zorder=25); ax.plot([x1 - 5, x1], [y, y], color=RED, lw=1.4, zorder=25)
    for x in (x0, x1):
        ax.add_patch(Polygon([(x - 0.9, y), (x + 0.9, y), (x, y + 1.9)], closed=True, fc=RED, ec=RED, zorder=26))
        ax.text(x, y - 1.3, 'A', ha='center', va='center', fontsize=9, weight='bold', color=RED, zorder=27)
    ax.text(x0 + 1.4, y + 0.35, 'A-09', ha='left', va='bottom', fontsize=5.5, color=RED, zorder=27)

def plan_sheet(page, key, num, name):
    fig = new_sheet(num, name, SCALE_NAME[8])
    box = {'basement': (G['xbw0'] - 4.5, -1.6, L + 12.6, D + 8.6), 'first': (-2.6, -19.0, L + 2.6, D + 3.4), 'second': (-2.6, -1.6, L + 2.6, D + 3.4)}[key]
    lim = {'basement': ((G['xbw0'] - 27, L + 31), (-21, D + 22.5)), 'first': ((-20, L + 22), (-32.6, D + 11.5)), 'second': ((-20, L + 22), (-19, D + 24.5))}[key]
    ax = axs(fig, lim[0], lim[1], 8)
    underlay(ax, page, key, box, tone=0.42 if key != 'second' else 0.6)
    return fig, ax, lim

def sheet_plans(pdf):
    page = fitz.open(pdf)[3]
    figs = []
    xi, xe = G['x_sep1'], G['x_e_in']
    # ---------------------------------------------------------- A-01 basement
    fig, ax, lim = plan_sheet(page, 'basement', 'A-01', 'BASEMENT PLAN')
    b = BAND['basement']; xb0, xb1 = G['xbw0'], G['xbw1']
    for f, a0, a1 in (('S', xb0, L), ('N', xb0, L), ('E', 0, D)): plan_wall(ax, f, b, a0, a1)
    ax.add_patch(Rectangle((xb0, T), xb1 - xb0, D - 2 * T, fc='#7b88b5', ec=BLU, lw=LW['cut'], zorder=3))
    note(ax, xb0 - 1.2, D / 2, 'Garage/basement wall: 8" core ICF, T/FTG -10\'-10" to 0\'-0" (A-02d); plan position scaled (D-07)', c=BLU, rotation=90, ha='right')
    ax.add_patch(Rectangle((G['x_brg0'], T + G['brg_wall'][0]), G['x_brg1'] - G['x_brg0'], G['brg_wall'][1], fc='none', ec=BLU, lw=1.0, zorder=5))
    note(ax, G['x_brg1'] + 0.8, T + 4.3, 'Bearing wall (S-03 Basement).\nEast face 16\'-0" from the east wall:\nscaled, see D-10', c=BLU, fs=5.6, to=(G['x_brg1'], T + G['brg_wall'][0] + 0.8))
    cx0, cx1 = G['chase_x0'], G['chase_x1']
    ax.add_patch(Rectangle((cx0, D), cx1 - cx0, G['chase_proj'], fc='none', ec=BLU, lw=1.0, zorder=5))
    for d_ in (G['n_low'], G['n_low'] + G['n_mid']): ax.plot([L - d_] * 2, [D - 2.4, D + 0.9], color=BLU, lw=1.5, zorder=6)
    for d_ in (G['s_low'], G['s_low'] + G['s_mid']): ax.plot([L - d_] * 2, [-0.9, 2.4], color=BLU, lw=1.5, zorder=6)
    note(ax, L - 14, -3.4, f"Blue bars: footing steps (A-02c). T/FTG {ftin(G['tof_walkout'])} at the east end, {ftin(G['tof_mid'])} mid step, -10'-10\" elsewhere (S-04)", c=BLU, ha='center', fs=5.6)
    chain(ax, opening_segs('N', b, xb0, L), D + 11.0, label='OPENINGS')
    chain(ax, [(L - 30.0, L + G['patio_e'][0], "30'-0\" patio (S-03)", BLK)], D + 13.4)
    chain(ax, [(xb0, xb1, '13 1/4"', BLU), (xb1, xe, rnd(xe - xb1) + ' (D-07)', BLU), (xe, L, '13 1/4"', BLK), (L, L + G['patio_e'][0], "12'-1\" patio", BLK)], D + 15.8)
    chain(ax, opening_segs('E', b, 0, D), L + 15.2, orient='v', label='OPENINGS')
    chain(ax, [(0, T, '13 1/4"', BLK), (T, D - T, "36'-0\" (S-03 v4)", BLK), (D - T, D, '13 1/4"', BLK), (D, D + G['patio_n'][1], "8'-1\"", BLK)], L + 17.6, orient='v')
    chain(ax, [(0, G['patio_e'][1], "46'-4\" patio as written (S-03); adds to 46'-3 1/2\" (D-14)", BLK)], L + 20.0, orient='v')
    section_mark(ax, xb0 - 9, L + 24.5)
    north(ax, xb0 - 20, D + 15.5); title(ax, xb0 - 24, -15.5, 1, "BASEMENT PLAN   T/SLAB -10'-0\"", SCALE_NAME[8]); scalebar(ax, xb0 - 2, -17.0)
    note(ax, xb0 - 24, -19.6, 'Grey: Sheet 03 Basement linework.  Poche: 13 1/4" ICF (S-05).  Opening positions: written on S-03 (black) or scaled (blue, D-03).', fs=5.6)
    figs.append(('A-01_basement_plan', fig))
    # ---------------------------------------------------------- A-02 first floor
    fig, ax, lim = plan_sheet(page, 'first', 'A-02', 'FIRST FLOOR PLAN')
    b = BAND['first']
    for f, a1 in (('S', L), ('N', L), ('W', D), ('E', D)): plan_wall(ax, f, b, 0, a1)
    ax.add_patch(Rectangle((cx0, D), cx1 - cx0, G['chase_proj'], fc='none', ec=BLU, lw=1.0, zorder=5))
    note(ax, cx1 + 1.0, D + 2.6, 'chase (A-12)', c=BLU, fs=5.6, to=(cx1 - 0.3, D + 0.9), ha='left')
    ax.plot([G['x_brg1']] * 2, [T, D - T], color=BLU, lw=0.8, ls=(0, (6, 3)), zorder=6)
    note(ax, G['x_brg1'] + 0.5, D - 6.2, 'beam line over basement\nbearing wall (A-16, D-10)', c=BLU, fs=5.4)
    chain(ax, opening_segs('N', b, 0, L), D + 5.4, label='OPENINGS')
    chain(ax, [(0, T, '13 1/4"', BLK), (T, G['x_sep0'], "24'-1\"", BLK), (G['x_sep0'], xi, '6 3/4"', BLK), (xi, xe, "36'-1\"", BLK), (xe, L, '13 1/4"', BLK)], D + 8.0, label='S-03 v4')
    chain(ax, [(0, L, f"{ftin(L)} out-to-out", BLK)], D + 10.4)
    sy = -G['deck_d'] - 8.6
    chain(ax, opening_segs('S', b, 0, L), sy, label='OPENINGS', flip=True)
    chain(ax, [(G['x_sep0'], xi, None, BLK), (xi, G['x_stair0'], "16'-0\"", BLK), (G['x_stair0'], G['x_stair0'] + 5, "5'-0\" stair", BLK), (G['x_stair0'] + 5, xe, rnd(xe - G['x_stair0'] - 5), BLK), (xe, L, None, BLK)], sy - 2.4, flip=True, label='DECK')
    chain(ax, [(G['x_sep0'], L, "37'-9\" deck (S-03 v4)", BLK)], sy - 4.8, flip=True)
    chain(ax, opening_segs('W', b, 0, D), -5.4, orient='v', label='OPENINGS')
    chain(ax, [(0, T, '13 1/4"', BLK), (T, D - T, "36'-0\"", BLK), (D - T, D, '13 1/4"', BLK)], -8.0, orient='v')
    chain(ax, [(0, D, f"{ftin(D)} out-to-out", BLK)], -10.4, orient='v')
    chain(ax, opening_segs('E', b, 0, D), L + 5.4, orient='v', label='OPENINGS')
    chain(ax, [(-G['deck_d'], 0, "12'-0\" deck", BLK)], L + 8.2, orient='v')
    section_mark(ax, -15.5, L + 12)
    for (x, y, lab, dx, dy) in ((xe - 3.2, T + 9.5, '1', 1, 0), (xe - 7.0, D - T - 4.2, '2', 0, 1)):
        ax.add_patch(Polygon([(x + dx * 1.5, y + dy * 1.5), (x - dy * 0.8 + dx * 0.2, y + dx * 0.8 + dy * 0.2), (x + dy * 0.8 + dx * 0.2, y - dx * 0.8 + dy * 0.2)], closed=True, fc=RED, ec=RED, zorder=36))
        ax.add_patch(Circle((x, y), 0.85, fc='white', ec=RED, lw=0.9, zorder=37))
        ax.text(x, y, lab, ha='center', va='center', fontsize=6, weight='bold', color=RED, zorder=38)
    north(ax, -13, -24.0); title(ax, -3, -29.0, 1, "FIRST FLOOR PLAN   0'-0\"  (garage slab -5'-0\")", SCALE_NAME[8]); scalebar(ax, 42, -29.4)
    note(ax, -18, -31.7, 'Grey: Sheet 03 First Floor linework.  Poche: 13 1/4" ICF (S-05).  Opening positions from the S-03 view 4 strings (black) or scaled (blue: D-01, D-02).  Red 1, 2: interior elevations on A-08.', fs=5.6)
    figs.append(('A-02_first_floor_plan', fig))
    # ---------------------------------------------------------- A-03 second floor
    fig, ax, lim = plan_sheet(page, 'second', 'A-03', 'SECOND FLOOR PLAN')
    b = BAND['second']
    for o in face_ops('N', b): ax.plot([o['c'] - o['w'] / 2, o['c'] + o['w'] / 2], [D + 0.5] * 2, color=BLK, lw=1.6, zorder=6)
    for o in face_ops('W', b): ax.plot([-0.5] * 2, [o['c'] - o['w'] / 2, o['c'] + o['w'] / 2], color=BLK, lw=1.6, zorder=6)
    for x in (G['xg0'], G['xg1']): ax.plot([x, x], [D - 3.0, D + 2.0], color=BLU, lw=1.2, zorder=6)
    ax.plot([G['xgc']] * 2, [G['y_ridge'], D + G['oh_rake']], color=BLU, lw=0.7, ls=(0, (8, 3, 2, 3)), zorder=6)
    ax.plot([-G['oh_rake'], L + G['oh_rake']], [G['y_ridge']] * 2, color=BLU, lw=0.7, ls=(0, (8, 3, 2, 3)), zorder=6)
    note(ax, 50.5, G['y_ridge'] - 1.2, f"main ridge {ftin(G['z_ridge'])} (A-01a, A-01d)", c=BLU, fs=5.6)
    note(ax, G['xgc'] + 0.6, 22.3, 'cross ridge, level with\nmain ridge (A-01b)', c=BLU, fs=5.6)
    chain(ax, opening_segs('N', b, G['xg0'], G['xg1']), D + 7.4, label='OPENINGS (D-05)')
    chain(ax, [(G['xg0'], G['xg1'], f"{rnd(G['xg1'] - G['xg0'])} cross gable out-to-out (scaled, D-06)", BLU)], D + 10.0)
    chain(ax, [(0, G['xg0'], rnd(G['xg0']) + ' (D-06)', BLU), (G['xg0'], G['xg1'], None, BLU), (G['xg1'], L, rnd(L - G['xg1']), BLU)], D + 12.6)
    chain(ax, [(0, L, f"{ftin(L)} out-to-out (S-03 v4)", BLK)], D + 15.2)
    chain(ax, opening_segs('W', b, 0, D), -7.6, orient='v', label='OPENINGS (D-04)')
    chain(ax, [(0, D, f"{ftin(D)} out-to-out (S-03 v4)", BLK)], -10.2, orient='v')
    chain(ax, [(T, xi, "24'-7 3/4\" suite (S-03) = 24'-1\" + 6 3/4\"", BLK)], -5.0, flip=True)
    section_mark(ax, -15.5, L + 12)
    north(ax, -14, D + 17); title(ax, -17, -12.0, 1, f"SECOND FLOOR PLAN   FF {ftin(G['z_2f'])} (A-03a)", SCALE_NAME[8]); scalebar(ax, 34, -12.4)
    note(ax, -18, -15.4, 'Grey: Sheet 03 Second Floor linework, including its written dimensions.  Heavy black bars: window units (S-03 schedule).\n'
         "Blue: cross-gable faces scaled from the linework (D-06); the written 21'-5 1/4\" is the loft interior.  Second-floor level and all roof geometry are assumed.", fs=5.6, va='top')
    figs.append(('A-03_second_floor_plan', fig))
    return figs

# ================================================================= elevations
ZS = lambda: G['z_eave'] - 0.6                      # underside of the fascia / soffit line

def draw_openings(ax, face, beyond=False):
    for o in OPEN:
        if o['face'] != face: continue
        u = proj(face, o['c']) - o['w'] / 2
        if o['kind'] == 'win': window(ax, u, o['z0'], o['w'], o['h'], cols=3 if o['mark'] == 'E' else 1, mark=o['mark'], beyond=beyond)
        else: door(ax, u, o['z0'], o['w'], o['h'], o['mark'], {'E02': 'garage', 'E04': 'fold', 'E01': 'halflite', 'E03': 'solid'}[o['mark']])

def wall_fill(ax, poly, z=2, lines=True, fc=WALLC):
    ax.add_patch(Polygon(poly, closed=True, fc=fc, ec='none', zorder=z))
    if lines: lines_in(ax, poly, 0.5, SIDL, 0.3, z + 0.1)

def roof_fill(ax, poly, z=3, beyond=False):
    ax.add_patch(Polygon(poly, closed=True, fc='#c9cacc' if beyond else ROOFC, ec='none', zorder=z))
    lines_in(ax, poly, 0.45, '#b4b5b7' if beyond else ROOFL, 0.3, z + 0.1)
    ax.add_patch(Polygon(poly, closed=True, fc='none', ec=GRY if beyond else BLU, lw=LW['beyond'] if beyond else LW['profile'], zorder=z + 0.2))

def shade(ax, poly, a=0.16, z=4.5):
    ax.add_patch(Polygon(poly, closed=True, fc='black', ec='none', alpha=a, zorder=z))

def foundation(ax, width, tof, c_of):
    """hidden foundation below grade: wall edges and the 7" footing, dashed"""
    us = np.linspace(0, width, 400); zt = np.array([tof(u) for u in us])
    brk = [0] + [i for i in range(1, len(us)) if abs(zt[i] - zt[i - 1]) > 1e-6] + [len(us) - 1]
    for i0, i1 in zip(brk, brk[1:]):
        a, b_, z = us[i0], us[i1], zt[i0]
        c = c_of(z)
        ax.add_patch(Rectangle((a, z - G['ftg_d']), b_ - a, G['ftg_d'], fc='none', ec=c, lw=0.7, ls=(0, (4, 2)), zorder=10))
        note(ax, (a + b_) / 2, z - G['ftg_d'] - 0.25, 'T/FTG ' + ftin(z), c=c, ha='center', va='top', fs=5.4)
    ax.plot([0, 0], [-5, zt[0]], color=GRY, lw=0.5, ls=(0, (4, 2)), zorder=10); ax.plot([width, width], [-5, zt[-1]], color=GRY, lw=0.5, ls=(0, (4, 2)), zorder=10)

def levels(ax, x0, x1, low=True):
    datum(ax, x0, x1, G['z_ridge'], f"RIDGE {ftin(G['z_ridge'])} (A-01a, A-01d)", BLU)
    datum(ax, x0, x1, G['z_tob'], "TOP OF BLOCKS 13'-8\" (S-04)")
    datum(ax, x0, x1, G['z_2f'], f"SECOND FLOOR {ftin(G['z_2f'])} (A-03a)", BLU)
    datum(ax, x0, x1, 0, "FIRST FLOOR 0'-0\" (S-04)")
    datum(ax, x0, x1, -5, "GARAGE / GRADE -5'-0\" (S-04)")
    if low: datum(ax, x0, x1, -10, "BASEMENT -10'-0\"; FDN -10'-10\" (S-04)")

def elev_dims(ax, face, width, low=-10.0, z0=-16.6, xv=-6.0):
    z = z0; flip = face in 'NW'
    for name, key in (('BELOW 0\'-0"', 'basement'), ('FIRST', 'first'), ('SECOND', 'second')):
        band = BAND[key] if key != 'first' else (lambda z_: 0 <= z_ < 9)
        if key == 'basement': band = lambda z_: z_ < 0
        segs = opening_segs(face, band, 0, face_len(face), flip=flip)
        if segs: chain(ax, segs, z, label=name); z -= 3.4
    chain(ax, [(0, width, f"{ftin(width)} out-to-out (S-03 v4, S-05)", BLK)], z)
    zr = G['z_ridge']
    segs = [(-5.0, 0.0, None, BLK), (0.0, G['z_tob'], None, BLK), (G['z_tob'], zr, rnd(zr - G['z_tob']) + ' (A-01)', BLU)]
    if low < -5: segs.insert(0, (-10.0, -5.0, None, BLK))
    chain(ax, segs, xv, orient='v')
    sizes = sorted({(o['mark'], o['w'], o['h']) for o in OPEN if o['face'] == face})
    note(ax, 0, z - 2.6, 'UNIT SIZES, w x h (S-03 schedules):   ' + '    '.join(f"{m}  {rnd(w_)} x {rnd(h_)}" for m, w_, h_ in sizes), fs=5.6)
    note(ax, 0, z - 3.8, 'Window sills 3\'-0" above the floor served (C: 3\'-4").  Blue string segments: position scaled from Sheet 03 linework, see Assumptions_Log D-01 to D-05.', fs=5.6)
    return z

def deck_front(ax):
    x0, x1 = G['x_sep0'], L; n = G['deck_posts']
    shade(ax, [(x0, -0.95), (x1, -0.95), (x1, -4.2), (x0, -4.2)], a=0.10)
    for i in range(n):
        xp = x0 + 0.5 + i * (x1 - x0 - 1.0) / (n - 1); gz = grade_south(xp)
        ax.add_patch(Rectangle((xp - 0.23, gz), 0.46, -0.95 - gz, fc='white', ec=BLU, lw=LW['obj'], zorder=11))
        ax.add_patch(Rectangle((xp - G['deck_ftg_dia'] / 2, gz - G['deck_ftg_depth']), G['deck_ftg_dia'], G['deck_ftg_depth'], fc='none', ec=BLU, lw=0.6, ls=(0, (4, 2)), zorder=10))
    ax.add_patch(Rectangle((x0, -0.95), x1 - x0, 0.95, fc='white', ec=BLK, lw=LW['profile'], zorder=12))
    sx = G['x_stair0']; gh = G['guard_h']
    for a, b_ in ((x0, sx), (sx + 5, x1)):
        ax.plot([a, b_], [gh, gh], color=BLK, lw=LW['obj'], zorder=12); ax.plot([a, b_], [0.3, 0.3], color=BLK, lw=LW['fine'], zorder=12)
        for xb in np.arange(a, b_ + 0.01, 0.42): ax.plot([xb, xb], [0.3, gh], color=LGRY, lw=0.3, zorder=11.5)
        for xb in np.linspace(a, b_, max(2, round((b_ - a) / 6) + 1)): ax.add_patch(Rectangle((xb - 0.15, 0), 0.3, gh + 0.15, fc='white', ec=BLK, lw=LW['fine'], zorder=12))
    n_r = G['risers_deck']
    ax.add_patch(Rectangle((sx, -5), 5, 5, fc='white', ec=BLK, lw=LW['obj'], zorder=13))
    for i in range(1, n_r): ax.plot([sx, sx + 5], [-5 + 5 * i / n_r] * 2, color=BLU, lw=LW['fine'], zorder=14)

def elev_south():
    fig = new_sheet('A-04', 'SOUTH ELEVATION', SCALE_NAME[8]); ax = axs(fig, (-17, L + 31), (-35.5, 28), 8)
    oh = G['oh_rake']
    roof_fill(ax, [(-oh, G['z_eave']), (L + oh, G['z_eave']), (L + oh, G['z_ridge']), (-oh, G['z_ridge'])])
    ax.add_patch(Rectangle((-oh, ZS()), L + 2 * oh, 0.6, fc='white', ec=BLU, lw=LW['obj'], zorder=4))
    xs = np.linspace(0, L, 120)
    wall = [(x, grade_south(x)) for x in xs] + [(L, ZS()), (0, ZS())]
    wall_fill(ax, wall); shade(ax, [(0, ZS()), (L, ZS()), (L, ZS() - 1.5), (0, ZS() - 1.5)])
    ax.plot([0, 0, L, L], [grade_south(0), ZS(), ZS(), grade_south(L)], color=BLK, lw=LW['profile'], zorder=5)
    draw_openings(ax, 'S'); deck_front(ax)
    xg = np.linspace(-17, L + 9, 160); earth(ax, [(x, grade_south(min(max(x, 0), L))) for x in xg], -15.2)
    foundation(ax, L, tof_south, lambda z: BLK if abs(z - G['z_bfdn']) < 1e-6 else BLU)
    levels(ax, L + 3.5, L + 8.5)
    elev_dims(ax, 'S', L)
    note(ax, 12, 19.3, 'Main roof 6:12, 1\'-6" overhangs (A-01a, A-01c).  Architectural shingles on 5/8" ZIP (S-05)', c=BLU, ha='left')
    note(ax, G['x_stair0'] + 2.5, -5.9, f"{G['risers_deck']} risers (Log S-03)", c=BLU, ha='center', va='top', fs=5.4)
    note(ax, 31.5, -3.0, 'deck posts and guard: D-09', c=BLU, ha='center', fs=5.4)
    title(ax, -15, -33.4, 1, 'SOUTH ELEVATION', SCALE_NAME[8]); scalebar(ax, 16, -33.8)
    return ('A-04_south_elevation', fig)

def cross_gable_side(ax, face):
    """east or west slope of the north cross gable, seen beyond the main roof"""
    un = proj(face, D + G['oh_rake']); uv = proj(face, G['y_valley']); ur = proj(face, G['y_ridge'])
    roof_fill(ax, [(ur, G['z_gridge']), (un, G['z_gridge']), (un, G['z_geave']), (uv, G['z_geave'])], z=1, beyond=True)

def gable_end(ax, face):
    oh = G['oh_eave']; th = 0.75; zr = G['z_ridge']
    cross_gable_side(ax, face)
    # chase on the north side (beyond the wall plane on W, in front of nothing on E: both drawn light)
    uc = sorted((proj(face, D), proj(face, D + G['chase_proj'])))
    ax.add_patch(Rectangle((uc[0], -10), uc[1] - uc[0], G['chase_top'] + 10, fc='#f8f6f1', ec=BLU, lw=LW['beyond'], zorder=1.5))
    ax.plot([(uc[0] + uc[1]) / 2] * 2, [G['chase_top'], G['flue_top']], color=BLU, lw=1.8, zorder=1.5)
    g = (lambda u: -10.0) if face == 'E' else (lambda u: -5.0)
    wall = [(0, g(0)), (D, g(D)), (D, G['z_roof_wall'] - th), (D / 2, zr - th), (0, G['z_roof_wall'] - th)]
    wall_fill(ax, wall)
    shade(ax, [(0, G['z_roof_wall'] - th), (D / 2, zr - th), (D, G['z_roof_wall'] - th), (D, G['z_roof_wall'] - th - 1.3), (D / 2, zr - th - 1.3), (0, G['z_roof_wall'] - th - 1.3)], a=0.14)
    ax.plot([0, 0], [g(0), G['z_roof_wall'] - th], color=BLK, lw=LW['profile'], zorder=5); ax.plot([D, D], [g(D), G['z_roof_wall'] - th], color=BLK, lw=LW['profile'], zorder=5)
    ax.plot([0, D], [G['z_tob']] * 2, color=GRY, lw=0.4, ls=(0, (2, 2)), zorder=4.6)
    rake = [(-oh, G['z_eave']), (D / 2, zr), (D + oh, G['z_eave']), (D + oh, G['z_eave'] - th), (D / 2, zr - th), (-oh, G['z_eave'] - th)]
    ax.add_patch(Polygon(rake, closed=True, fc='white', ec=BLU, lw=LW['profile'], zorder=4.8))
    return uc

def pitch_tag(ax, u, z, rise, flip=False, aid='A-01a'):
    s = -1 if flip else 1
    ax.plot([u, u + s * 3, u + s * 3], [z, z, z + rise / 4], color=BLU, lw=0.8, zorder=30)
    ax.text(u + s * 1.5, z - 0.2, '12', fontsize=5.6, color=BLU, ha='center', va='top', zorder=30)
    ax.text(u + s * 3.3, z + rise / 8, f'{rise:g}', fontsize=5.6, color=BLU, ha='left' if s > 0 else 'right', va='center', zorder=30)
    ax.text(u + s * 1.5, z + rise / 4 + 0.5, aid, fontsize=5.4, color=BLU, ha='center', va='bottom', zorder=30)

def deck_side(ax, u0, sgn, beyond=False):
    """deck seen from the east (sgn=-1, deck to the left of u0=0) or west (sgn=+1, beyond)"""
    dd = G['deck_d']; ec = GRY if beyond else BLK; a, b_ = sorted((u0, u0 + sgn * dd)); gh = G['guard_h']
    ax.add_patch(Rectangle((a, -0.95), dd, 0.95, fc='white', ec=ec, lw=LW['beyond'] if beyond else LW['profile'], zorder=1.6 if beyond else 12))
    ax.plot([a, b_], [gh, gh], color=ec, lw=LW['fine'] if beyond else LW['obj'], zorder=1.6 if beyond else 12)
    if beyond: return
    for xb in np.arange(a, b_ + 0.01, 0.42): ax.plot([xb, xb], [0.3, gh], color=LGRY, lw=0.3, zorder=11.5)
    ax.plot([a, b_], [0.3, 0.3], color=BLK, lw=LW['fine'], zorder=12)
    up = u0 + sgn * (dd - 0.45)
    ax.add_patch(Rectangle((up - 0.23, -5), 0.46, 4.05, fc='white', ec=BLU, lw=LW['obj'], zorder=11))
    ax.add_patch(Rectangle((up - G['deck_ftg_dia'] / 2, -5 - G['deck_ftg_depth']), G['deck_ftg_dia'], G['deck_ftg_depth'], fc='none', ec=BLU, lw=0.6, ls=(0, (4, 2)), zorder=10))
    n = G['risers_deck']; tread = 10 / 12; us, zs = [u0 + sgn * dd], [0.0]
    for i in range(n):
        zs.append(zs[-1] - 5 / n); us.append(us[-1])
        if i < n - 1: us.append(us[-1] + sgn * tread); zs.append(zs[-1])
    ax.plot(us, zs, color=BLU, lw=LW['obj'], zorder=12)
    ax.plot([u0 + sgn * dd, us[-1]], [gh, -5 + gh], color=BLU, lw=LW['obj'], zorder=12)

def elev_east():
    fig = new_sheet('A-07', 'EAST ELEVATION', SCALE_NAME[8]); ax = axs(fig, (-35, D + 38.5), (-35.5, 28), 8)
    gable_end(ax, 'E'); draw_openings(ax, 'E'); deck_side(ax, 0, -1)
    earth(ax, [(-35, -5), (-0.05, -5), (0, -10), (D + 14, -10)], -15.6)
    foundation(ax, D, lambda u: G['tof_walkout'], lambda z: BLU)
    levels(ax, D + 12, D + 17)
    pitch_tag(ax, 5.5, roof_main_z(5.5) + 3.0, 6); pitch_tag(ax, D - 5.5, roof_main_z(D - 5.5) + 3.0, 6, flip=True)
    chain(ax, [(-G['oh_eave'], 0, '1\'-6" (A-01c)', BLU)], G['z_eave'] + 1.7, flip=True)
    elev_dims(ax, 'E', D, xv=-20.0)
    chain(ax, [(-G['deck_d'], 0, "12'-0\" deck (S-03 v4)", BLK)], 5.6)
    note(ax, D + 2.6, 20.5, 'chase and flue (A-12)', c=BLU, fs=5.4, to=(D + 0.5, 19.0))
    note(ax, D + 3.2, G['z_gridge'] + 1.0, 'cross gable beyond, 8:12 (A-01b)', c=BLU, fs=5.4)
    note(ax, -9.6, -6.3, 'grade step -5\'-0" to -10\'-0" (S-04; profile A-06a)', c=BLU, ha='center', va='top', fs=5.4)
    note(ax, -15.5, 1.5, f"stair: {G['risers_deck']} risers (Log S-03)", c=BLU, ha='center', fs=5.4)
    title(ax, -34, -33.4, 1, 'EAST ELEVATION', SCALE_NAME[8]); scalebar(ax, -6, -33.8)
    return ('A-07_east_elevation', fig)

def elev_west():
    fig = new_sheet('A-05', 'WEST ELEVATION', SCALE_NAME[8]); ax = axs(fig, (-35, D + 38.5), (-35.5, 28), 8)
    gable_end(ax, 'W'); deck_side(ax, D, 1, beyond=True); draw_openings(ax, 'W')
    earth(ax, [(-35, -10), (-17, -10), (2, -5), (D + 13, -5)], -15.6)
    foundation(ax, D, lambda u: G['tof_garage'], lambda z: BLU)
    levels(ax, D + 15, D + 20, low=False)
    pitch_tag(ax, 5.5, roof_main_z(5.5) + 3.0, 6); pitch_tag(ax, D - 5.5, roof_main_z(D - 5.5) + 3.0, 6, flip=True)
    chain(ax, [(D, D + G['oh_eave'], '1\'-6" (A-01c)', BLU)], G['z_eave'] + 1.7, flip=True)
    elev_dims(ax, 'W', D, low=-5.0, xv=-20.0)
    note(ax, D + 6, 4.0, 'deck beyond', c=GRY, ha='center', fs=5.4)
    note(ax, -3.2, 20.5, 'chase and flue beyond (A-12)', c=BLU, fs=5.4, ha='right', to=(-0.5, 19.0))
    note(ax, -3.4, G['z_gridge'] + 1.0, 'cross gable beyond, 8:12 (A-01b)', c=BLU, fs=5.4, ha='right')
    note(ax, -9, -8.4, 'grade falls to the north (A-06a)', c=BLU, ha='center', va='top', fs=5.4)
    title(ax, -34, -33.4, 1, 'WEST ELEVATION', SCALE_NAME[8]); scalebar(ax, -6, -33.8)
    return ('A-05_west_elevation', fig)

def elev_north():
    fig = new_sheet('A-06', 'NORTH ELEVATION', SCALE_NAME[8]); ax = axs(fig, (-17, L + 31), (-35.5, 28), 8)
    oh = G['oh_rake']; th = 0.75
    roof_fill(ax, [(-oh, G['z_eave']), (L + oh, G['z_eave']), (L + oh, G['z_ridge']), (-oh, G['z_ridge'])])
    ax.add_patch(Rectangle((-oh, ZS()), L + 2 * oh, 0.6, fc='white', ec=BLU, lw=LW['obj'], zorder=4))
    us = np.linspace(0, L, 120)
    wall_fill(ax, [(u, grade_north(L - u)) for u in us] + [(L, ZS()), (0, ZS())])
    shade(ax, [(0, ZS()), (L, ZS()), (L, ZS() - 1.5), (0, ZS() - 1.5)])
    ax.plot([0, 0, L, L], [grade_north(L), ZS(), ZS(), grade_north(0)], color=BLK, lw=LW['profile'], zorder=5)
    # cross gable front
    ua, ub, uc = L - G['xg1'], L - G['xg0'], L - G['xgc']
    gw = [(ua, ZS() - 0.05), (ub, ZS() - 0.05), (ub, G['z_gwall'] - th), (uc, G['z_gridge'] - th), (ua, G['z_gwall'] - th)]
    wall_fill(ax, gw, z=4.1)
    shade(ax, [(ua, G['z_gwall'] - th), (uc, G['z_gridge'] - th), (ub, G['z_gwall'] - th), (ub, G['z_gwall'] - th - 1.3), (uc, G['z_gridge'] - th - 1.3), (ua, G['z_gwall'] - th - 1.3)], a=0.14, z=4.3)
    ax.plot([ua, ua], [ZS(), G['z_gwall'] - th], color=BLU, lw=LW['obj'], zorder=4.4); ax.plot([ub, ub], [ZS(), G['z_gwall'] - th], color=BLU, lw=LW['obj'], zorder=4.4)
    rake = [(ua - oh, G['z_geave']), (uc, G['z_gridge']), (ub + oh, G['z_geave']), (ub + oh, G['z_geave'] - th), (uc, G['z_gridge'] - th), (ua - oh, G['z_geave'] - th)]
    ax.add_patch(Polygon(rake, closed=True, fc='white', ec=BLU, lw=LW['profile'], zorder=4.8))
    # chase in front of the wall
    c0, c1 = L - G['chase_x1'], L - G['chase_x0']
    ax.add_patch(Rectangle((c0, -10), c1 - c0, G['chase_top'] + 10, fc='#f8f6f1', ec=BLU, lw=LW['profile'], zorder=5.5))
    lines_in(ax, [(c0, -10), (c1, -10), (c1, G['chase_top']), (c0, G['chase_top'])], 0.5, SIDL, 0.3, 5.6)
    shade(ax, [(c1, -10), (c1 + 0.8, -10), (c1 + 0.8, G['chase_top'] - 0.8), (c1, G['chase_top'])], a=0.13, z=5.4)
    ax.add_patch(Rectangle(((c0 + c1) / 2 - 0.35, G['chase_top']), 0.7, G['flue_top'] - G['chase_top'], fc='#d9d9d9', ec=BLU, lw=LW['obj'], zorder=5.5))
    draw_openings(ax, 'N')
    xg = np.linspace(-17, L + 9, 160); earth(ax, [(u, grade_north(L - min(max(u, 0), L))) for u in xg], -15.6)
    foundation(ax, L, lambda u: tof_north(L - u), lambda z: BLK if abs(z - G['z_bfdn']) < 1e-6 else BLU)
    levels(ax, L + 3.5, L + 8.5)
    elev_dims(ax, 'N', L)
    pitch_tag(ax, uc + 13, 19.0, 8, aid='A-01b')
    note(ax, 2, 20.6, 'Main roof 6:12 (A-01a)', c=BLU)
    note(ax, c1 + 1.4, 25.8, f"chase 6'-0\" x {rnd(G['chase_proj'])}, top {ftin(G['chase_top'])}, flue {ftin(G['flue_top'])} (A-12)", c=BLU, fs=5.4, to=((c0 + c1) / 2 + 0.3, G['flue_top'] - 0.3))
    note(ax, ub + 2.2, 17.4, 'cross-gable faces scaled (D-06)', c=BLU, fs=5.4, to=(ub, 15.2))
    title(ax, -15, -33.4, 1, 'NORTH ELEVATION', SCALE_NAME[8]); scalebar(ax, 16, -33.8)
    return ('A-06_north_elevation', fig)

# ================================================================= build
def build(pdf=None):
    from sheets_extra_r2 import cover, interiors, section, details, views3d
    pdf = find_pdf(pdf); os.makedirs(OUT, exist_ok=True)
    figs = [cover()] + sheet_plans(pdf) + [elev_south(), elev_west(), elev_north(), elev_east(), interiors(), section(), details(), views3d()]
    return figs

def main():
    figs = build(sys.argv[1] if len(sys.argv) > 1 else None)
    path = os.path.join(OUT, 'crowell_visual_views_r2.pdf')
    with PdfPages(path) as pp:
        for name, fig in figs:
            pp.savefig(fig, dpi=300); fig.savefig(os.path.join(OUT, name + '_r2.png'), dpi=150)
    print('wrote', path, 'and', len(figs), 'PNGs')
    return figs

if __name__ == '__main__':
    main()
