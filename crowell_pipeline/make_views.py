#!/usr/bin/env python3
"""Part 1 - true-to-scale orthographic views of the Crowell Residence.

Reads the permit PDF with PyMuPDF (plan linework is registered to feet from the
1/8" = 1'-0" vector geometry: 9 pt = 1 ft), builds every other view from
crowell_model.py, and writes outputs/crowell_visual_views.pdf + one PNG per sheet.

BLACK  = dimension / datum written on the permit set.
BLUE   = assumed / inferred, labelled (ASSUMED).
"""
import sys, os, math, glob
import numpy as np
import fitz
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon, Rectangle, Circle, Arc
from matplotlib.backends.backend_pdf import PdfPages
from crowell_model import G, PLANS, ASSUME, WIN, DOOR, OPEN, ftin, ft, roof_main_z, grade_south, grade_north, tof_south, tof_north

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'outputs')
BLK, BLU, GRY = '#000000', '#0b2a8a', '#8a8a8a'
SHEET = (17, 11)
L, D, T = G['L'], G['D'], G['t_icf']
PT_PER_FT = 9.0          # 1/8" = 1'-0" at 72 pt/in

# ---------------------------------------------------------------- helpers
def new_sheet(title, num, scale_note='TRUE TO SCALE (equal axes)'):
    fig = plt.figure(figsize=SHEET)
    fig.patch.set_facecolor('white')
    fig.text(0.985, 0.035, f'CROWELL RESIDENCE  |  27 Reilly Lane, Red Hook NY  |  from permit set 11/23/2026', ha='right', fontsize=8, color=GRY)
    fig.text(0.015, 0.035, f'{num}   {title}', ha='left', fontsize=13, weight='bold')
    fig.text(0.015, 0.012, f'{scale_note}.   BLACK = from permit set.   ', ha='left', fontsize=8, color=BLK)
    fig.text(0.33, 0.012, 'DARK BLUE = (ASSUMED) pending RFI - verify w/ EOR.   Not for construction.', ha='left', fontsize=8, color=BLU, weight='bold')
    fig.add_artist(plt.Line2D([0.01, 0.99], [0.065, 0.065], color=BLK, lw=1.2))
    fig.add_artist(Rectangle((0.006, 0.006), 0.988, 0.988, transform=fig.transFigure, fc='none', ec=BLK, lw=1.6))
    return fig

def ax_full(fig, rect=(0.02, 0.08, 0.96, 0.9)):
    ax = fig.add_axes(rect); ax.set_aspect('equal'); ax.axis('off'); return ax

TICK = 0.5

def dim_h(ax, x0, x1, y, text, c=BLK, off=0.35, fs=7.5, tick=None):
    tick = tick or TICK; sl = tick * 0.56
    ax.plot([x0, x1], [y, y], color=c, lw=0.7, zorder=30)
    for x in (x0, x1):
        ax.plot([x, x], [y - tick, y + tick], color=c, lw=0.7, zorder=30)
        ax.plot([x - sl, x + sl], [y - sl, y + sl], color=c, lw=1.0, zorder=30)
    ax.text((x0 + x1) / 2, y + off, text, ha='center', va='bottom', fontsize=fs, color=c, zorder=31)

def dim_v(ax, x, y0, y1, text, c=BLK, off=0.35, fs=7.5, tick=None, side='left'):
    tick = tick or TICK; sl = tick * 0.56
    ax.plot([x, x], [y0, y1], color=c, lw=0.7, zorder=30)
    for y in (y0, y1):
        ax.plot([x - tick, x + tick], [y, y], color=c, lw=0.7, zorder=30)
        ax.plot([x - sl, x + sl], [y - sl, y + sl], color=c, lw=1.0, zorder=30)
    ax.text(x - off if side == 'left' else x + off, (y0 + y1) / 2, text, ha='right' if side == 'left' else 'left',
            va='center', rotation=90, fontsize=fs, color=c, zorder=31)

WB = dict(fc='white', ec='none', pad=0.5)

def rnd(v):
    """feet-inches text to the nearest 1/4 in"""
    s = ftin(round(v * 48) / 48.0)
    return s[3:] if s.startswith("0'-") else s

def ft_per_char(ax, fs):
    """plot feet taken by one character of text at this axes' current scale"""
    bb = ax.get_position(); fw, fh = ax.figure.get_size_inches()
    xr = abs(ax.get_xlim()[1] - ax.get_xlim()[0]); yr = abs(ax.get_ylim()[1] - ax.get_ylim()[0])
    s = min(bb.width * fw / xr, bb.height * fh / yr)
    return 0.6 * fs / 72.0 / s

def chain(ax, segs, pos, orient='h', fs=5.6, tick=0.3, label=None, char=0.36):
    """running dimension string.  segs = [(a, b, text or None, colour)], end to end.
    Text that does not fit its segment drops to the other side of the line."""
    sl = tick * 0.56; k = 0
    if char == 'auto': char = ft_per_char(ax, fs) * 5.6 / fs
    for a, b, text, c in segs:
        text = text or rnd(b - a)
        if orient == 'h': ax.plot([a, b], [pos, pos], color=c, lw=0.6, zorder=30)
        else: ax.plot([pos, pos], [a, b], color=c, lw=0.6, zorder=30)
        fits = (b - a) >= len(text) * char * fs / 5.6
        if not fits: k += 1
        o = 0.93 * tick if fits else -(tick + 2.5 * tick * ((k + 1) % 2))
        if orient == 'h':
            ax.text((a + b) / 2, pos + o, text, ha='center', va='bottom' if fits else 'top', fontsize=fs, color=c, zorder=41, bbox=WB)
        else:
            ax.text(pos - o, (a + b) / 2, text, ha='right' if fits else 'left', va='center', rotation=90, fontsize=fs, color=c, zorder=41, bbox=WB)
    for e in sorted({s[0] for s in segs} | {s[1] for s in segs}):
        if orient == 'h':
            ax.plot([e, e], [pos - tick, pos + tick], color=BLK, lw=0.6, zorder=30); ax.plot([e - sl, e + sl], [pos - sl, pos + sl], color=BLK, lw=0.9, zorder=30)
        else:
            ax.plot([pos - tick, pos + tick], [e, e], color=BLK, lw=0.6, zorder=30); ax.plot([pos - sl, pos + sl], [e - sl, e + sl], color=BLK, lw=0.9, zorder=30)
    if label:
        a0 = min(s[0] for s in segs)
        if orient == 'h': ax.text(a0 - 2.7 * tick, pos, label, ha='right', va='center', fontsize=fs, color=BLK, zorder=41, bbox=WB)
        else: ax.text(pos, a0 - 0.8, label, ha='center', va='top', rotation=90, fontsize=fs, color=BLK, zorder=41, bbox=WB)

BANDS = (('LOWER LEVEL', lambda z: z < 0), ('FIRST FLOOR', lambda z: 0 <= z < 9), ('SECOND FLOOR', lambda z: z >= 9))

def opening_segs(face, band, start, end, coord=None):
    """gap / opening / gap ... along a face between start and end.
    Opening widths are schedule sizes (black); the spaces between are scaled (blue)."""
    coord = coord or (lambda c: c)
    ops = sorted((coord(o[3]) - o[5] / 2, coord(o[3]) + o[5] / 2) for o in OPEN if o[2] == face and band(o[4]))
    ops = [o for o in ops if o[0] >= start - 0.01 and o[1] <= end + 0.01]
    if not ops: return []
    segs, x = [], start
    for a, b in ops:
        if a - x > 0.02: segs.append((x, a, None, BLU))
        segs.append((a, b, None, BLK)); x = b
    if end - x > 0.02: segs.append((x, end, None, BLU))
    return segs

def dimension_elev(ax, face, width, xv, z0=-18.4, low=-10.0):
    """opening chains under the elevation, storey-height strings at xv, sill and head heights"""
    z = z0
    for name, band in BANDS:
        segs = opening_segs(face, band, 0, width, lambda c: proj(face, c))
        if not segs: continue
        chain(ax, segs, z, label=name); z -= 2.3
        lo = min((o for o in OPEN if o[2] == face and band(o[4])), key=lambda o: proj(face, o[3]))
        if lo[1] == 'win':
            ref = max(l for l in (-10.0, -5.0, 0.0, G['z_2f']) if l <= lo[4] + 1e-6)
            u = proj(face, lo[3]) - lo[5] / 2 - 0.55
            chain(ax, [(ref, lo[4], None, BLK), (lo[4], lo[4] + lo[6], None, BLK)], u, orient='v', fs=5.2, tick=0.2)
    z -= 0.9
    chain(ax, [(0, width, f"{ftin(width)} out-to-out", BLK)], z, fs=6.5)
    ax.text(0, z - 3.0, "Opening widths: S-03 schedules (black).  Spaces between openings: scaled from S-04 linework (blue, verify).", ha='left', va='top', fontsize=5.8, color=BLU, zorder=41)
    # storey heights
    zr = G['z_ridge']
    chain(ax, [(low, -5.0, None, BLK), (-5.0, 0.0, None, BLK), (0.0, G['z_tob'], None, BLK), (G['z_tob'], zr, rnd(zr - G['z_tob']) + ' (ASSUMED)', BLU)] if low < -5 else
              [(-5.0, 0.0, None, BLK), (0.0, G['z_tob'], None, BLK), (G['z_tob'], zr, rnd(zr - G['z_tob']) + ' (ASSUMED)', BLU)], xv, orient='v', fs=6.2)
    chain(ax, [(0.0, G['z_2f'], rnd(G['z_2f']) + ' (ASSUMED)', BLU), (G['z_2f'], G['z_clg2'], "8'-0\" clg (ASSUMED)", BLU)], xv - 2.6, orient='v', fs=6.2)
    chain(ax, [(low, zr, f"{rnd(zr - low)} {'walkout' if low < -5 else 'garage'} grade to ridge (ASSUMED)", BLU)], xv - 5.2, orient='v', fs=6.2)
    for lv in (low, -5.0, 0.0, G['z_2f'], G['z_tob'], G['z_clg2'], zr):
        ax.plot([xv - 5.8, xv + 0.6], [lv, lv], color=GRY, lw=0.3, zorder=29)
    sizes = sorted({(o[0], o[5], o[6]) for o in OPEN if o[2] == face})
    ax.text(0, z - 1.5, 'UNIT SIZES (w x h, S-03):  ' + '   '.join(f"{m} {rnd(w_)} x {rnd(h_)}" for m, w_, h_ in sizes), ha='left', va='top', fontsize=5.8, color=BLK, zorder=41)

def dimension_plan(ax, band, sides, x0=0.0):
    """opening chains around a plan.  sides = {face: offset from the wall face}"""
    for face, off in sides.items():
        if face in 'SN':
            segs = opening_segs(face, band, x0, L)
            if segs: chain(ax, segs, -off if face == 'S' else D + off)
        else:
            segs = opening_segs(face, band, 0, D)
            if segs: chain(ax, segs, -off if face == 'W' else L + off, orient='v')

def level(ax, x0, x1, z, name, c=BLK, fs=7.5):
    ax.plot([x0, x1], [z, z], color=c, lw=0.6, ls=(0, (8, 3, 2, 3)))
    ax.add_patch(Circle((x1 + 0.7, z), 0.55, fc='white', ec=c, lw=0.8))
    ax.plot([x1 + 0.15, x1 + 1.25], [z, z], color=c, lw=0.8); ax.plot([x1 + 0.7, x1 + 0.7], [z - 0.55, z + 0.55], color=c, lw=0.8)
    ax.text(x1 + 1.6, z, name, ha='left', va='center', fontsize=fs, color=c)

def datums(ax, x0, x1, assumed=True):
    level(ax, x0, x1, G['z_tob'], "TOP OF BLOCKS  13'-8\"")
    level(ax, x0, x1, 0, "FIRST FLOOR  0'-0\"")
    level(ax, x0, x1, -5, "GARAGE/GRADE  -5'-0\"")
    level(ax, x0, x1, -10, "BASEMENT  -10'-0\"")
    level(ax, x0, x1, G['z_bfdn'] - 1.2, "BSMT FOUNDATION  -10'-10\"")
    ax.plot([x1 + 0.7, x1 + 0.7], [G['z_bfdn'] - 0.65, G['z_bfdn']], color=BLK, lw=0.5)
    if assumed:
        level(ax, x0, x1, G['z_ridge'], f"RIDGE  {ftin(G['z_ridge'])}  (ASSUMED 6:12)", BLU)
        level(ax, x0, x1, G['z_clg2'], f"2ND FLR CLG  {ftin(G['z_clg2'])}  (ASSUMED 8'-0\")", BLU)
        level(ax, x0, x1, G['z_2f'], f"SECOND FLOOR  {ftin(G['z_2f'])}  (ASSUMED)", BLU)

def window(ax, u0, z0, w, h, mark=None, cols=None, lw=0.9, tag=True):
    ax.add_patch(Rectangle((u0, z0), w, h, fc='white', ec=BLK, lw=lw, zorder=5))
    ax.add_patch(Rectangle((u0 + 0.12, z0 + 0.12), w - 0.24, h - 0.24, fc='#eef3f7', ec=BLK, lw=0.4, zorder=5))
    n = cols or max(1, round(w / 3.0))
    for i in range(1, n): ax.plot([u0 + w * i / n] * 2, [z0, z0 + h], color=BLK, lw=0.8, zorder=6)
    ax.plot([u0, u0 + w], [z0 + h / 2] * 2, color=BLK, lw=0.6, zorder=6)        # meeting rail (double hung)
    if tag and mark:
        ax.text(u0 + w / 2, z0 + h + 0.25, mark, ha='center', va='bottom', fontsize=6.5, color=BLK, zorder=7,
                bbox=dict(boxstyle='circle,pad=0.15', fc='white', ec=BLK, lw=0.5))

def door(ax, u0, z0, w, h, mark, kind='single'):
    ax.add_patch(Rectangle((u0, z0), w, h, fc='white', ec=BLK, lw=0.9, zorder=5))
    if kind == 'garage':
        for i in range(1, 4): ax.plot([u0, u0 + w], [z0 + h * i / 4] * 2, color=BLK, lw=0.5, zorder=6)
    elif kind == 'fold':
        for i in range(3): ax.add_patch(Rectangle((u0 + 0.15 + i * w / 3, z0 + 0.15), w / 3 - 0.3, h - 0.3, fc='#eef3f7', ec=BLK, lw=0.5, zorder=6))
    elif kind == 'lite':
        ax.add_patch(Rectangle((u0 + 0.35, z0 + h * 0.45), w - 0.7, h * 0.47, fc='#eef3f7', ec=BLK, lw=0.5, zorder=6))
        ax.add_patch(Rectangle((u0 + 0.35, z0 + 0.4), w - 0.7, h * 0.3, fc='white', ec=BLK, lw=0.4, zorder=6))
    else:
        ax.add_patch(Rectangle((u0 + 0.35, z0 + 0.4), w - 0.7, h - 0.8, fc='white', ec=BLK, lw=0.4, zorder=6))
    ax.text(u0 + w / 2, z0 + h + 0.25, mark, ha='center', va='bottom', fontsize=6.5, color=BLK, zorder=7,
            bbox=dict(boxstyle='round,pad=0.15', fc='white', ec=BLK, lw=0.5))

def siding(ax, poly, step=0.5):
    p = Polygon(poly, closed=True, fc='white', ec=BLK, lw=1.2, zorder=2); ax.add_patch(p)
    zs = [q[1] for q in poly]; us = [q[0] for q in poly]
    for z in np.arange(min(zs) + step, max(zs), step):
        ln, = ax.plot([min(us), max(us)], [z, z], color='#c9c9c9', lw=0.3, zorder=2.5); ln.set_clip_path(p)

def roofhatch(ax, poly, z=3):
    p = Polygon(poly, closed=True, fc='#ececec', ec=BLK, lw=1.0, zorder=z, hatch='----'); ax.add_patch(p); return p

def earth(ax, pts, zbot):
    us = [p[0] for p in pts]
    ax.add_patch(Polygon(pts + [(us[-1], zbot), (us[0], zbot)], closed=True, fc='#f2efe8', ec='none', zorder=8, alpha=0.55, hatch='..'))
    ax.plot(us, [p[1] for p in pts], color=BLK, lw=2.6, zorder=9, solid_capstyle='round')

def footing(ax, u0, u1, ztop, c=BLU, note=None):
    ax.add_patch(Rectangle((u0, ztop - G['ftg_d']), u1 - u0, G['ftg_d'], fc='none', ec=c, lw=0.9, ls='--', zorder=10))
    if note: ax.text((u0 + u1) / 2, ztop - G['ftg_d'] - 0.3, note, ha='center', va='top', fontsize=6.3, color=c, zorder=11, bbox=dict(fc='white', ec='none', pad=0.6))

def wall_below(ax, u0, u1, ztop, zbot, c=GRY):
    ax.add_patch(Rectangle((u0, zbot), u1 - u0, ztop - zbot, fc='none', ec=c, lw=0.6, ls=':', zorder=10))

def whitebox(ax, zmax=-5.2):
    for t in ax.texts:
        if t.get_position()[1] < zmax and t.get_bbox_patch() is None:
            t.set_bbox(dict(fc='white', ec='none', pad=0.6)); t.set_zorder(40)

# ---------------------------------------------------------------- plans
def find_pdf(arg=None):
    if arg: return arg
    c = sorted(glob.glob(os.path.join(HERE, 'inputs', '*Permit_Drawings*.pdf')) + glob.glob(os.path.join(HERE, '*Permit_Drawings*.pdf')))
    if not c: sys.exit('permit PDF not found - pass its path as the first argument')
    return c[0]

def register_views(page):
    """Locate each 1/8" plan on Sheet 03 from the heavy (1.2 pt) wall linework and
    return {view: (clip rect, origin x pt, origin y pt)} in rotated-page points."""
    M = page.rotation_matrix
    boxes = {'first': (1520, 150, 2180, 560), 'second': (650, 880, 1300, 1320), 'basement': (900, 90, 1440, 580)}
    ext = {k: [1e9, 1e9, -1e9, -1e9] for k in boxes}; thin = {k: [1e9, 1e9, -1e9, -1e9] for k in boxes}
    for g in page.get_drawings():
        w = g.get('width') or 0
        r = g['rect'] * M; r.normalize()
        for k, (x0, y0, x1, y1) in boxes.items():
            if r.x0 >= x0 and r.x1 <= x1 and r.y0 >= y0 and r.y1 <= y1:
                b = ext[k] if abs(w - 1.2) < 0.05 else (thin[k] if abs(w - 0.48) < 0.05 else None)
                if b is not None:
                    b[0] = min(b[0], r.x0); b[1] = min(b[1], r.y0); b[2] = max(b[2], r.x1); b[3] = max(b[3], r.y1)
    reg = {}
    w_pt = ext['first'][2] - ext['first'][0]
    assert abs(w_pt / PT_PER_FT - L) < 0.15, f'first-floor plan width {w_pt/PT_PER_FT:.2f} ft does not match model {L:.2f} ft'
    reg['first'] = ((1490, 110, 2210, 730), ext['first'][0], ext['first'][3], w_pt / PT_PER_FT)
    x_e = ext['second'][2]
    reg['second'] = ((630, 850, 1320, 1340), x_e - L * PT_PER_FT, thin['second'][1] + D * PT_PER_FT, None)
    # basement: west heavy edge is the garage/basement wall; register on the east face = first-floor east face offset
    xw = ext['basement'][0]
    reg['basement'] = ((880, 60, 1460, 610), xw + (G['L'] - G['deck_l'] - 0.2) * 0 + 0, None, None)
    return reg, ext

def plan_underlay(ax, page, clip, ox, oy, dpi=260):
    pm = page.get_pixmap(dpi=dpi, clip=fitz.Rect(*clip), colorspace=fitz.csGRAY)
    img = np.frombuffer(pm.samples, dtype=np.uint8).reshape(pm.height, pm.width)
    ext = [(clip[0] - ox) / PT_PER_FT, (clip[2] - ox) / PT_PER_FT, (oy - clip[3]) / PT_PER_FT, (oy - clip[1]) / PT_PER_FT]
    ax.imshow(img, cmap='gray', vmin=0, vmax=255, extent=ext, interpolation='lanczos', zorder=0)
    ax.set_xlim(ext[0], ext[1]); ax.set_ylim(ext[2], ext[3])
    return ext

def elev_arrow(ax, x, y, direction, name, ref, c=BLK):
    """exterior elevation marker: triangle points in the viewing direction"""
    dx, dy = {'N': (0, 1), 'S': (0, -1), 'E': (1, 0), 'W': (-1, 0)}[direction]
    r = 1.7
    px, py = -dy, dx
    tri = [(x + dx * r * 1.9, y + dy * r * 1.9), (x + px * r * 1.3, y + py * r * 1.3), (x - px * r * 1.3, y - py * r * 1.3)]
    ax.add_patch(Polygon(tri, closed=True, fc=c, ec=c, zorder=20))
    ax.add_patch(Circle((x, y), r, fc='white', ec=c, lw=1.3, zorder=21))
    ax.plot([x - r, x + r], [y, y], color=c, lw=0.8, zorder=22)
    ax.text(x, y + 0.2, ref[0], ha='center', va='bottom', fontsize=8, weight='bold', color=c, zorder=23)
    ax.text(x, y - 0.25, ref[1], ha='center', va='top', fontsize=7, color=c, zorder=23)
    ax.text(x - dx * 3.4 + px * 0, y - dy * 3.2, name, ha='center', va='center', fontsize=10, weight='bold', color=c, zorder=23,
            rotation=90 if dx else 0)

def room_marker(ax, x, y, dirs, sheet, c='#b01515'):
    """interior elevation marker: dirs = {'N': 'K1', ...}"""
    r = 1.05
    for d_, lab in dirs.items():
        dx, dy = {'N': (0, 1), 'S': (0, -1), 'E': (1, 0), 'W': (-1, 0)}[d_]
        px, py = -dy, dx
        ax.add_patch(Polygon([(x + dx * r * 2.0, y + dy * r * 2.0), (x + px * r, y + py * r), (x - px * r, y - py * r)], closed=True, fc=c, ec=c, zorder=30))
        ax.text(x + dx * r * 3.1, y + dy * r * 3.1, lab, ha='center', va='center', fontsize=8, weight='bold', color=c, zorder=33,
                bbox=dict(boxstyle='round,pad=0.12', fc='white', ec=c, lw=0.6))
    ax.add_patch(Circle((x, y), r, fc='white', ec=c, lw=1.2, zorder=31))
    ax.text(x, y, sheet, ha='center', va='center', fontsize=6.5, weight='bold', color=c, zorder=32)

Y_SEC = 10.0     # Section A-A: E-W cut, 10'-0" north of the outside south face, looking north

def section_line(ax, x0, x1, y=Y_SEC, c='#b01515'):
    ax.plot([x0, x1], [y, y], color=c, lw=1.8, ls=(0, (14, 3, 2, 3)), zorder=25)
    for x in (x0, x1):
        ax.add_patch(Polygon([(x - 1.2, y), (x + 1.2, y), (x, y + 2.6)], closed=True, fc=c, ec=c, zorder=26))
        ax.text(x, y - 1.6, 'A', ha='center', va='center', fontsize=13, weight='bold', color=c, zorder=27,
                bbox=dict(boxstyle='circle,pad=0.2', fc='white', ec=c, lw=1.2))
    ax.text(x0 + 3.5, y + 0.5, 'SECTION A-A  (see A-10)', ha='left', va='bottom', fontsize=7.5, color=c, weight='bold', zorder=27)

def plan_sheet(pdf_page, key, reg, title, num):
    fig = new_sheet(title, num, 'Permit linework registered from vector geometry, 9 pt = 1 ft')
    ax = ax_full(fig)
    clip, ox, oy = reg[key][:3]
    ext = plan_underlay(ax, pdf_page, clip, ox, oy)
    ax.set_xlim(ext[0] - 22, ext[1] + 16); ax.set_ylim(ext[2] - 6, ext[3] + 8)
    cx, cy = L / 2, D / 2
    if key == 'basement': cx = G['x_sep0'] + 19
    ax.set_ylim(min(ext[2], -22) - 3, D + 24)
    elev_arrow(ax, 12.5 if key != 'basement' else cx, -11, 'N', 'SOUTH', ('1', 'A-04'))
    elev_arrow(ax, ext[0] - 14 if key != 'basement' else G['x_sep0'] - 9, cy, 'E', 'WEST', ('2', 'A-05'))
    elev_arrow(ax, cx, D + 18.5, 'S', 'NORTH', ('3', 'A-06'))
    elev_arrow(ax, ext[1] + 9, cy, 'W', 'EAST', ('4', 'A-07'))
    xa0 = -13 if key != 'basement' else G['x_sep0'] - 8
    section_line(ax, xa0, L + (16 if key == 'basement' else 11.5))
    return fig, ax

def sheet_plans(pdf):
    doc = fitz.open(pdf); page = doc[3]
    reg, ext = register_views(page)
    # basement registration: its outside east/south faces align with the first floor above
    bx = ext['basement']
    reg['basement'] = (reg['basement'][0], 928.6 + (0) - (G['x_sep1'] - T) * PT_PER_FT + 0.0, 533.0, None)
    # refine: east outside face of basement = heavy-line east extent of wall (found at 341.6 pt from west face)
    reg['basement'] = (reg['basement'][0], 1270.2 - L * PT_PER_FT, 533.0, None)
    figs = []
    # ---- basement
    fig, ax = plan_sheet(page, 'basement', reg, "BASEMENT PLAN - ANNOTATED   (walkout, slab -10'-0\")", 'A-01')
    x0 = G['x_sep1']
    dim_h(ax, x0, G['x_e_in'], -3.2, "36'-1\" clear (S-03 view 4)", off=-1.3)
    ax.text(x0 + 3, 21.5, "BASEMENT  T/SLAB -10'-0\"\n5\" radiant slab (S-02)", fontsize=7.5, color=BLK, bbox=dict(fc='white', ec='none', alpha=0.85))
    ax.text(x0 - T - 1.0, D / 2 + 6, "Garage/basement wall: 8\" core ICF, T/FTG -10'-10\" to 0'-0\" (ASSUMED, A-02)", fontsize=7, color=BLU, rotation=90, ha='right', va='center', bbox=dict(fc='white', ec=BLU, lw=0.5))
    ax.text(L + 1.5, -4.5, f"E wall T/FTG {ftin(G['tof_walkout'])} (ASSUMED 48\" frost cover at walkout)", fontsize=7, color=BLU, rotation=0, bbox=dict(fc='white', ec=BLU, lw=0.5))
    ax.text(L - G['n_low'] - G['n_mid'], D + 10.6, f"N wall footing steps (ASSUMED): east {ftin(G['n_low'])} @ {ftin(G['tof_walkout'])}, next {ftin(G['n_mid'])} @ {ftin(G['tof_mid'])}, then -10'-10\"",
            fontsize=7, color=BLU, ha='center', bbox=dict(fc='white', ec=BLU, lw=0.5))
    for d_, tof in ((G['n_low'], None), (G['n_low'] + G['n_mid'], None)):
        ax.plot([L - d_, L - d_], [D - 2.2, D + 1.2], color=BLU, lw=1.6); ax.text(L - d_, D + 1.4, 'STEP', color=BLU, fontsize=6.5, ha='center')
    for d_ in (G['s_low'], G['s_low'] + G['s_mid']):
        ax.plot([L - d_, L - d_], [-1.2, 2.2], color=BLU, lw=1.6); ax.text(L - d_, -1.9, 'STEP', color=BLU, fontsize=6.5, ha='center')
    lowb = lambda z: z < -5
    dimension_plan(ax, lowb, {'N': 4.6, 'E': 4.8}, x0=G['x_sep1'] - T)
    chain(ax, [(G['x_sep1'] - T, G['x_sep1'], '8" core ICF', BLU), (G['x_sep1'], G['x_e_in'], "36'-1\" clear (S-03)", BLK), (G['x_e_in'], L, '13 1/4"', BLK)], D + 7.2, fs=6.5)
    chain(ax, [(0, T, '13 1/4"', BLK), (T, D - T, "36'-0\" clear (S-03)", BLK), (D - T, D, '13 1/4"', BLK)], L + 19.6, orient='v', fs=6.5)
    chain(ax, [(0, D, f"{ftin(D)} out-to-out", BLK)], L + 22.2, orient='v', fs=6.5)
    figs.append(('A-01_basement_plan', fig))
    # ---- first floor
    fig, ax = plan_sheet(page, 'first', reg, "FIRST FLOOR PLAN - ANNOTATED   (0'-0\"; garage slab -5'-0\")", 'A-02')
    room_marker(ax, 57.3, 8.6, {'E': 'K1', 'S': 'K2'}, 'A-08')
    room_marker(ax, 56.0, 20.6, {'S': 'K3'}, 'A-08')
    room_marker(ax, 54.7, 29.5, {'N': 'G1'}, 'A-08')
    room_marker(ax, 43.4, 27.3, {'W': 'B1', 'E': 'B2'}, 'A-09')
    ax.text(51.0, 24.0, 'GREAT ROOM', fontsize=8, weight='bold', color='#b01515', ha='center')
    ax.text(57.0, 3.3, 'KITCHEN', fontsize=8, weight='bold', color='#b01515', ha='center', bbox=dict(fc='white', ec='none', alpha=0.8))
    ax.text(43.6, 23.0, 'BATH 1', fontsize=7.5, weight='bold', color='#b01515', ha='center', bbox=dict(fc='white', ec='none', alpha=0.8))
    first = lambda z: -5 <= z < 9
    dimension_plan(ax, first, {'N': 5.2, 'S': 4.4, 'W': 4.6, 'E': 4.8})
    chain(ax, [(0, T, '13 1/4"', BLK), (T, G['x_sep0'], "24'-1\" clear", BLK), (G['x_sep0'], G['x_sep1'], '6 3/4"', BLK), (G['x_sep1'], G['x_e_in'], "36'-1\" clear", BLK), (G['x_e_in'], L, '13 1/4"', BLK)], D + 8.0, fs=6.5)
    chain(ax, [(0, L, f"{ftin(L)} out-to-out", BLK)], D + 10.6, fs=7)
    chain(ax, [(0, T, '13 1/4"', BLK), (T, D - T, "36'-0\" clear", BLK), (D - T, D, '13 1/4"', BLK)], -7.4, orient='v', fs=6.5)
    chain(ax, [(0, D, f"{ftin(D)} out-to-out", BLK)], -10.0, orient='v', fs=7)
    chain(ax, [(-G['deck_d'], 0, "12'-0\" deck", BLK)], L + 4.8, orient='v', fs=6.5)
    ax.text(L + 18, -14.5, "Opening widths: S-03 schedules (black).\nSpaces between openings: scaled from\nS-04 linework (blue, verify).", ha='right', va='top', fontsize=5.8, color=BLU, zorder=41)
    dim_h(ax, G['x_sep0'], L, -20.5, "37'-9\" SOUTH DECK (S-03)", off=0.3)
    ax.text(12.5, 14.5, "GARAGE  T/SLAB -5'-0\"", fontsize=7.5, ha='center', bbox=dict(fc='white', ec='none', alpha=0.85))
    ax.text(12.5, 12.6, f"Suite above: FF {ftin(G['z_2f'])} (ASSUMED)", fontsize=7.5, ha='center', color=BLU, bbox=dict(fc='white', ec='none', alpha=0.85))
    ax.text(G['x_sep1'] + ASSUME['lvl_from_sep'], D + 1.6, "LVL line 20'-1\" from garage wall (ASSUMED position, A-16)", fontsize=6.8, color=BLU, ha='center')
    ax.plot([G['x_sep1'] + ASSUME['lvl_from_sep']] * 2, [T, D - T], color=BLU, lw=0.8, ls='--')
    figs.append(('A-02_first_floor_plan', fig))
    # ---- second floor
    fig, ax = plan_sheet(page, 'second', reg, f"SECOND FLOOR PLAN - ANNOTATED   (suite over garage + loft, FF {ftin(G['z_2f'])} ASSUMED)", 'A-03')
    room_marker(ax, 19.4, 32.6, {'N': 'B3', 'S': 'B4'}, 'A-09')
    ax.text(19.5, 26.6, 'BATH 2', fontsize=7.5, weight='bold', color='#b01515', ha='center', bbox=dict(fc='white', ec='none', alpha=0.8))
    ax.text(9.0, 14.5, f"SUITE OVER GARAGE\nFF {ftin(G['z_2f'])} (ASSUMED)\n8'-0\" flat clg / 4'-6\" knee walls (ASSUMED)", fontsize=7.5, color=BLU, ha='center', bbox=dict(fc='white', ec=BLU, lw=0.5))
    for y_, lab in ((T + 0.02, 'S'), (D - T - 0.02, 'N')):
        ax.plot([T, G['x_sep1']], [y_, y_], color=BLU, lw=2.2)
    run5 = (5.0 - ASSUME['knee']) / G['sm']; run8 = (ASSUME['clg_2f'] - ASSUME['knee']) / G['sm']
    for y_ in (T + run8, D - T - run8):
        ax.plot([T, G['x_sep0']], [y_, y_], color=BLU, lw=0.8, ls='--')
    ax.text(T + 0.6, T + run8 + 0.3, f"clg reaches 8'-0\" {ftin(run8)} in from ICF (ASSUMED 6:12)", fontsize=6.5, color=BLU)
    ax.text(T + 0.6, T + 0.35, "4'-6\" knee wall = ICF to T/Blocks + 2x8 sleeper (ASSUMED)", fontsize=6.5, color=BLU)
    ax.text(54.5, 16, 'OPEN TO BELOW\n(vaulted great room,\nscissor trusses - ASSUMED 3:12 clg)', fontsize=7.5, color=BLU, ha='center')
    ax.text(G['xgc'], D + 14.0, f"NORTH CROSS GABLE over loft: 8:12 (ASSUMED), ridge level with main ridge {ftin(G['z_ridge'])}", fontsize=7, color=BLU, ha='center', bbox=dict(fc='white', ec=BLU, lw=0.5))
    dim_h(ax, T, G['x_sep1'], -4.2, "24'-7 3/4\" (S-03) = 24'-1\" + 6 3/4\" wall", off=0.3)
    dimension_plan(ax, lambda z: z >= 9, {'N': 8.6, 'W': 6.4})
    chain(ax, [(T, D - T, "36'-0\" clear (S-03)", BLK)], -9.4, orient='v', fs=6.5)
    lx0 = G['xgc'] - G['ghw']
    chain(ax, [(lx0, lx0 + PLANS['loft'][0], "21'-5 1/4\" loft (S-03)", BLK)], D + 11.2, fs=6.5)
    chain(ax, [(T, T + run8, rnd(run8) + ' (ASSUMED)', BLU), (T + run8, D - T - run8, rnd(D - 2 * T - 2 * run8) + " flat clg at 8'-0\" (ASSUMED)", BLU), (D - T - run8, D - T, rnd(run8), BLU)], G['x_sep1'] + 2.2, orient='v', fs=6.2)
    figs.append(('A-03_second_floor_plan', fig))
    return figs

# ---------------------------------------------------------------- elevations
def proj(face, c):
    """plan coordinate along a face -> elevation u (left to right as viewed)"""
    return {'S': c, 'N': L - c, 'E': c, 'W': D - c}[face]

def draw_openings(ax, face):
    for mark, kind, f, c, z0, w, h in OPEN:
        if f != face: continue
        u = proj(face, c) - w / 2
        if kind == 'win':
            window(ax, u, z0, w, h, mark, cols=3 if mark == 'E' else (2 if mark == 'J' else 1))
        else:
            door(ax, u, z0, w, h, mark, {'E02': 'garage', 'E04': 'fold', 'E01': 'lite', 'E03': 'single'}[mark])

def deck_front(ax):
    x0, x1 = G['x_sep0'], L
    ax.add_patch(Rectangle((x0, -0.95), x1 - x0, 0.95, fc='white', ec=BLK, lw=0.9, zorder=12))     # (3)2x10 beam / rim
    for i in range(4):
        xp = x0 + 0.5 + i * (x1 - x0 - 1.0) / 3
        ax.add_patch(Rectangle((xp - 0.23, grade_south(xp)), 0.46, -0.95 - grade_south(xp), fc='white', ec=BLK, lw=0.8, zorder=11))
        ax.add_patch(Rectangle((xp - 0.875, grade_south(xp) - 4.0), 1.75, 4.0, fc='none', ec=BLK, lw=0.6, ls='--', zorder=10))
    sx0 = 41.7
    ax.plot([x0, sx0], [3.0, 3.0], color=BLK, lw=0.9, zorder=12); ax.plot([sx0 + 5, x1], [3.0, 3.0], color=BLK, lw=0.9, zorder=12)
    for xb in np.arange(x0, x1 + 0.1, (x1 - x0) / 9):
        if not (sx0 < xb < sx0 + 5): ax.plot([xb, xb], [0, 3.0], color=BLK, lw=0.5, zorder=12)
    n = 8
    ax.add_patch(Rectangle((sx0, -5), 5, 5, fc='white', ec=BLK, lw=0.8, zorder=13))
    for i in range(1, n): ax.plot([sx0, sx0 + 5], [-5 + 5 * i / n] * 2, color=BLK, lw=0.5, zorder=14)
    ax.text(x1 - 6, -1.7, "21\" dia. x 4'-0\" deck footings (S-02)", fontsize=6.3, ha='center', va='top', zorder=15)
    ax.text(sx0 + 2.5, -5.5, "5'-0\" stair, 8 risers @ 7 1/2\" (ASSUMED)", fontsize=6.3, color=BLU, ha='center', va='top', zorder=15)

def elev_south():
    fig = new_sheet('SOUTH ELEVATION', 'A-04'); ax = ax_full(fig)
    oe, orr = G['oh_eave'], G['oh_rake']
    roofhatch(ax, [(-orr, G['z_eave']), (L + orr, G['z_eave']), (L + orr, G['z_ridge']), (-orr, G['z_ridge'])])
    ax.add_patch(Rectangle((-orr, G['z_eave'] - 0.6), L + 2 * orr, 0.6, fc='white', ec=BLK, lw=0.9, zorder=4))
    siding(ax, [(0, -14.2), (L, -14.2), (L, G['z_tob']), (0, G['z_tob'])])
    draw_openings(ax, 'S'); deck_front(ax)
    xs = np.linspace(-10, L + 12, 200)
    earth(ax, [(x, grade_south(min(max(x, -10), L + 12))) for x in xs], -16.5)
    # footings (assumed steps)
    footing(ax, 0, G['x_sep0'], G['tof_garage'], note=f"garage T/FTG {ftin(G['tof_garage'])} (ASSUMED, 48\" cover)")
    xa, xb = L - G['s_low'] - G['s_mid'], L - G['s_low']
    footing(ax, G['x_sep0'], xa, G['z_bfdn'], c=BLK, note="T/FTG -10'-10\" (S-04)")
    footing(ax, xa, xb, G['tof_mid'], note=ftin(G['tof_mid'])); footing(ax, xb, L, G['tof_walkout'], note=f"{ftin(G['tof_walkout'])} (ASSUMED)")
    datums(ax, L + 14, L + 19)
    dim_h(ax, -orr, 0, G['z_ridge'] + 1.3, "1'-6\" (ASSUMED)", BLU, fs=6.5); dim_h(ax, 0, L, G['z_ridge'] + 1.3, f"{ftin(L)}  (24'-1\" + 36'-1\" clear + walls, S-03)")
    dimension_elev(ax, 'S', L, -6.0)
    dim_h(ax, G['x_sep0'], L, 10.4, "37'-9\" deck (S-03)", off=0.25, fs=6.5, tick=0.3)
    ax.text(L / 2, (G['z_eave'] + G['z_ridge']) / 2, '6:12 MAIN ROOF (ASSUMED) - architectural shingles on 5/8" ZIP', color=BLU, fontsize=8, ha='center', va='center', zorder=6, bbox=dict(fc='white', ec=BLU, lw=0.5))
    ax.text(13.25, -5.6, "E02 12'-0\" x 10'-0\"", fontsize=6.5, ha='center', va='top', zorder=12)
    ax.set_xlim(-18, L + 44); ax.set_ylim(-30, 30)
    whitebox(ax)
    return ('A-04_south_elevation', fig)

def gable_end(ax, face):
    """shared E/W gable geometry in u (0..D)"""
    oe = G['oh_eave']
    pts = [(-oe, G['z_eave']), (D / 2, G['z_ridge']), (D + oe, G['z_eave'])]
    # cross gable seen side-on behind the north slope
    un = proj(face, D + oe); uv = proj(face, G['y_valley_end']); ur = proj(face, G['y_ridge'])
    roofhatch(ax, [(ur, G['z_gridge']), (un, G['z_gridge']), (un, G['z_geave']), (uv, G['z_geave'])], z=1)
    wall = [(0, -14.2), (D, -14.2), (D, G['z_tob']), (D / 2, G['z_ridge'] - G['heel'] - 0.2), (0, G['z_tob'])]
    siding(ax, wall)
    th = 0.75
    ax.add_patch(Polygon([pts[0], pts[1], pts[2], (pts[2][0], pts[2][1] - th), (pts[1][0], pts[1][1] - th * G['fm']), (pts[0][0], pts[0][1] - th)], closed=True, fc='white', ec=BLK, lw=1.1, zorder=4))
    ax.plot([0, D], [G['z_tob']] * 2, color=GRY, lw=0.5, ls=':', zorder=4.5)
    # chase on the north side
    uc0, uc1 = sorted((proj(face, D), proj(face, D + G['chase_proj'])))
    ax.add_patch(Rectangle((uc0, -10), uc1 - uc0, G['chase_top'] + 10, fc='white', ec=BLU, lw=0.9, zorder=1.5))
    ax.plot([(uc0 + uc1) / 2] * 2, [G['chase_top'], G['flue_top']], color=BLU, lw=2.2, zorder=1.5)
    return uc0, uc1

def pitch_tag(ax, u, z, rise, c=BLU, flip=False):
    s = -1 if flip else 1
    ax.plot([u, u + s * 3, u + s * 3], [z, z, z + rise / 4], color=c, lw=0.9, zorder=30)
    ax.text(u + s * 1.5, z - 0.2, '12', fontsize=6.5, color=c, ha='center', va='top', zorder=30)
    ax.text(u + s * 3.25, z + rise / 8, f'{rise:g}', fontsize=6.5, color=c, ha='left' if s > 0 else 'right', va='center', zorder=30)

def elev_east():
    fig = new_sheet('EAST ELEVATION  (walkout side)', 'A-07'); ax = ax_full(fig)
    uc0, uc1 = gable_end(ax, 'E'); draw_openings(ax, 'E')
    # deck + stair profile to the south (left)
    dd = G['deck_d']
    ax.add_patch(Rectangle((-dd, -0.95), dd, 0.95, fc='white', ec=BLK, lw=0.9, zorder=12))
    ax.add_patch(Rectangle((-dd + 0.2, -5), 0.46, 4.05, fc='white', ec=BLK, lw=0.8, zorder=11))
    ax.add_patch(Rectangle((-dd - 0.45, -9), 1.75, 4.0, fc='none', ec=BLK, lw=0.6, ls='--', zorder=10))
    ax.plot([-dd, 0], [3, 3], color=BLK, lw=0.9, zorder=12)
    for u in np.arange(-dd, 0.01, dd / 6): ax.plot([u, u], [0, 3], color=BLK, lw=0.5, zorder=12)
    n = 8; tread = 10 / 12; u = -dd
    xs, zs = [u], [0]
    for i in range(n):
        zs.append(zs[-1] - 5 / n); xs.append(xs[-1])
        if i < n - 1: xs.append(xs[-1] - tread); zs.append(zs[-1])
    ax.plot(xs, zs, color=BLK, lw=0.9, zorder=12)
    ax.plot([-dd, -dd - (n - 1) * tread], [3, -5 + 3], color=BLK, lw=0.8, zorder=12)
    ax.text(-dd - 3.2, -5.6, '8 risers / 7 treads @ 10" (ASSUMED)', color=BLU, fontsize=6.3, ha='center', va='top', zorder=15)
    earth(ax, [(-26, -5), (-0.05, -5), (0, -10), (D + 14, -10)], -16.5)
    ax.text(-1.0, -7.6, "retaining step\n-5'-0\" to -10'-0\" (S-04)", fontsize=6.3, ha='right', va='center', zorder=15)
    footing(ax, 0, D, G['tof_walkout'], note=f"walkout T/FTG {ftin(G['tof_walkout'])}  (ASSUMED: 48\" frost cover below -10'-0\" grade; plans give -10'-10\")")
    dim_v(ax, D + 3.0, G['tof_walkout'] - G['ftg_d'], -10, '4\'-0" cover (ASSUMED)', BLU, fs=6.5, side='right')
    datums(ax, D + 18, D + 23)
    pitch_tag(ax, 6.5, roof_main_z(6.5) + 1.0, 6); pitch_tag(ax, D - 6.5, roof_main_z(D - 6.5) + 1.0, 6, flip=True)
    dim_h(ax, 0, D, G['z_ridge'] + 2.3, f"{ftin(D)}  (36'-0\" clear + 2 x 13 1/4\" ICF, S-03/S-05)")
    dim_h(ax, -G['oh_eave'], 0, G['z_eave'] + 1.6, "1'-6\"", BLU, fs=6.5); ax.text(-G['oh_eave'] - 0.3, G['z_eave'] + 1.0, '(ASSUMED)', color=BLU, fontsize=6, ha='right')
    ax.text(uc1 + 0.6, G['chase_top'] - 1, f"fireplace chase {ftin(G['chase_proj'])} proj.,\ntop {ftin(G['chase_top'])}, flue cap {ftin(G['flue_top'])}\n(ASSUMED, A-12)", color=BLU, fontsize=6.5, va='top', zorder=15)
    ax.text(D * 0.80, G['z_gridge'] + 0.5, 'north cross gable beyond, 8:12 (ASSUMED)', color=BLU, fontsize=6.5, ha='center')
    dimension_elev(ax, 'E', D, -22.0)
    dim_h(ax, -dd, 0, 5.2, "12'-0\" deck (S-03)", off=0.25, fs=6.5, tick=0.3)
    ax.set_xlim(-32, D + 48); ax.set_ylim(-30, 30)
    whitebox(ax)
    return ('A-07_east_elevation', fig)

def elev_west():
    fig = new_sheet('WEST ELEVATION  (garage side)', 'A-05'); ax = ax_full(fig)
    uc0, uc1 = gable_end(ax, 'W'); draw_openings(ax, 'W')
    dd = G['deck_d']
    earth(ax, [(-22, -10), (-17, -10), (2, -5), (D + 20, -5)], -16.5)
    footing(ax, 0, D, G['tof_garage'], note=f"garage T/FTG {ftin(G['tof_garage'])}  (ASSUMED: 48\" frost cover below -5'-0\" grade)")
    dim_v(ax, D + 2.2, G['tof_garage'] - G['ftg_d'], -5, '4\'-0" (ASSUMED)', BLU, fs=6.5, side='right')
    datums(ax, D + 22, D + 27)
    pitch_tag(ax, 6.5, roof_main_z(6.5) + 1.0, 6); pitch_tag(ax, D - 6.5, roof_main_z(D - 6.5) + 1.0, 6, flip=True)
    dim_h(ax, 0, D, G['z_ridge'] + 2.3, f"{ftin(D)}  (36'-0\" clear + 2 x 13 1/4\" ICF)")
    yN = D - T; wd = WIN['D'][0]
    u0 = proj('W', yN); u1 = proj('W', yN - ft(6, 4)); cs = [proj('W', yN - (ft(6, 4) + wd / 2 + 8 * k)) for k in range(3)]
    dim_h(ax, u0, u1, 4.6, "6'-4\"", fs=6.5); dim_h(ax, cs[0], cs[1], 4.6, "8'-0\"", fs=6.5); dim_h(ax, cs[1], cs[2], 4.6, "8'-0\"", fs=6.5)
    ax.text(13.2, G['z_2f'] + 1.2, "suite windows: sill 3'-0\" above assumed 2nd floor; 1'-4\" between pairs (S-03)", fontsize=6.5, color=BLU, ha='left', va='top', zorder=8)
    ax.text(13.2, G['z_2f'] + 2.2, 'frame gable above Top of Blocks: 2x6 @ 16" o.c. (ASSUMED, A-09)', fontsize=6.5, color=BLU, ha='left', va='top', zorder=8)
    # deck beyond (south = right)
    ax.add_patch(Rectangle((D, -0.95), dd, 0.95, fc='white', ec=BLK, lw=0.8, zorder=1.4)); ax.plot([D, D + dd], [3, 3], color=BLK, lw=0.8, zorder=1.4)
    ax.text(D + dd / 2, 3.4, 'deck beyond', fontsize=6.3, ha='center')
    dimension_elev(ax, 'W', D, -6.0, low=-5.0)
    ax.set_xlim(-26, D + 52); ax.set_ylim(-30, 30)
    whitebox(ax)
    return ('A-05_west_elevation', fig)

def elev_north():
    fig = new_sheet('NORTH ELEVATION  (cross gable + fireplace chase)', 'A-06'); ax = ax_full(fig)
    orr, oe = G['oh_rake'], G['oh_eave']
    roofhatch(ax, [(-orr, G['z_eave']), (L + orr, G['z_eave']), (L + orr, G['z_ridge']), (-orr, G['z_ridge'])])
    ax.add_patch(Rectangle((-orr, G['z_eave'] - 0.6), L + 2 * orr, 0.6, fc='white', ec=BLK, lw=0.9, zorder=4))
    siding(ax, [(0, -14.2), (L, -14.2), (L, G['z_tob']), (0, G['z_tob'])])
    # chase
    c0 = proj('N', G['chase_x0'] + G['chase_w']); c1 = c0 + G['chase_w']
    ax.add_patch(Rectangle((c0, -10), G['chase_w'], G['chase_top'] + 10, fc='white', ec=BLK, lw=1.0, zorder=4.6))
    for z in np.arange(-9.5, G['chase_top'], 0.5): ax.plot([c0, c1], [z, z], color='#c9c9c9', lw=0.3, zorder=4.7)
    ax.add_patch(Rectangle((c0 - 0.2, G['chase_top']), G['chase_w'] + 0.4, 0.3, fc='white', ec=BLK, lw=0.9, zorder=4.8))
    ax.add_patch(Rectangle((c0 + G['chase_w'] / 2 - 0.4, G['chase_top'] + 0.3), 0.8, G['flue_top'] - G['chase_top'] - 0.3, fc='white', ec=BLU, lw=0.9, zorder=4.8))
    ax.text(c0 + G['chase_w'] / 2, G['flue_top'] + 0.4, f"chase {ftin(G['chase_w'])} wide, top {ftin(G['chase_top'])}; flue cap {ftin(G['flue_top'])} (ASSUMED, A-12)", color=BLU, fontsize=6.5, ha='center', zorder=20, bbox=dict(fc='white', ec='none', alpha=0.9))
    # cross gable
    ug = proj('N', G['xgc']); hw = G['ghw']
    gw = [(ug - hw, G['z_eave'] - 0.62), (ug + hw, G['z_eave'] - 0.62), (ug + hw, G['z_gwall'] - 0.9), (ug, G['z_gridge'] - 0.9), (ug - hw, G['z_gwall'] - 0.9)]
    ax.add_patch(Polygon(gw, closed=True, fc='white', ec=BLK, lw=1.1, zorder=4.2))
    for z in np.arange(G['z_tob'] + 0.5, G['z_gridge'], 0.5):
        ln, = ax.plot([ug - hw, ug + hw], [z, z], color='#c9c9c9', lw=0.3, zorder=4.3); ln.set_clip_path(Polygon(gw, closed=True, transform=ax.transData))
    th = 0.75
    rk = [(ug - hw - oe, G['z_geave']), (ug, G['z_gridge']), (ug + hw + oe, G['z_geave']), (ug + hw + oe, G['z_geave'] - th), (ug, G['z_gridge'] - th * G['fc']), (ug - hw - oe, G['z_geave'] - th)]
    ax.add_patch(Polygon(rk, closed=True, fc='white', ec=BLK, lw=1.1, zorder=4.4))
    draw_openings(ax, 'N')
    xs = np.linspace(-10, L + 12, 240)
    earth(ax, [(L - x, grade_north(min(max(x, -12), L + 10))) for x in xs[::-1]], -16.5)
    footing(ax, 0, G['n_low'], G['tof_walkout'], note=f"{ftin(G['tof_walkout'])} (ASSUMED)")
    footing(ax, G['n_low'], G['n_low'] + G['n_mid'], G['tof_mid'], note=ftin(G['tof_mid']))
    footing(ax, G['n_low'] + G['n_mid'], L - G['x_sep0'], G['z_bfdn'], c=BLK, note="T/FTG -10'-10\" (S-04)")
    footing(ax, L - G['x_sep0'], L, G['tof_garage'], note=f"garage T/FTG {ftin(G['tof_garage'])} (ASSUMED)")
    datums(ax, L + 14, L + 19)
    pitch_tag(ax, ug + 3.2, G['z_gridge'] - G['sc'] * 3.2 + 0.9, 8)
    ax.text(ug, G['z_gridge'] + 1.0, '8:12 NORTH CROSS GABLE (ASSUMED) - ridge level with main ridge', color=BLU, fontsize=7.5, ha='center', zorder=20)
    ax.text(L * 0.80, (G['z_eave'] + G['z_ridge']) / 2, '6:12 MAIN ROOF (ASSUMED)', color=BLU, fontsize=8, ha='center', va='center', zorder=6, bbox=dict(fc='white', ec=BLU, lw=0.5))
    dim_h(ax, ug - hw, ug + hw, G['z_ridge'] + 3.0, "21'-5 1/4\" loft gable (S-03)")
    dimension_elev(ax, 'N', L, -6.0)
    chain(ax, [(c0, c1, "6'-0\" chase (ASSUMED)", BLU)], G['chase_top'] - 2.0, fs=5.8)
    ax.text(3, -11.2, 'walkout grade -10\'-0"', fontsize=6.3, zorder=20); ax.text(L - 14, -6.2, "grade -5'-0\"", fontsize=6.3, zorder=20)
    ax.set_xlim(-18, L + 44); ax.set_ylim(-30, 31)
    whitebox(ax)
    return ('A-06_north_elevation', fig)

# ---------------------------------------------------------------- interior elevations
def in_(v): return v / 12.0

def scalebar(ax, x, y, marks=(0, 1, 2, 4), h=0.18, fs=5.5):
    """graphic scale in feet"""
    for i, (a, b) in enumerate(zip(marks, marks[1:])):
        ax.add_patch(Rectangle((x + a, y), b - a, h, fc=BLK if i % 2 == 0 else 'white', ec=BLK, lw=0.6, zorder=40))
    for m in marks: ax.text(x + m, y + h * 1.5, f"{m}'", ha='center', va='bottom', fontsize=fs, zorder=41)
    ax.text(x + marks[-1] + h * 2, y + h / 2, 'FT', ha='left', va='center', fontsize=fs, zorder=41)

def title_bubble(ax, x, y, tag, title, r=None, fs=8.5):
    fpc = ft_per_char(ax, fs); r = r or 2.3 * fpc
    ax.add_patch(Circle((x, y), r, fc='white', ec=BLK, lw=1.2, zorder=40))
    ax.text(x, y, tag, ha='center', va='center', fontsize=fs - 1, weight='bold', zorder=41)
    ax.text(x + r * 1.5, y + r * 0.15, title, ha='left', va='bottom', fontsize=fs, weight='bold', zorder=41)
    ax.plot([x + r, x + r * 1.5 + len(title) * fpc * 1.02], [y, y], color=BLK, lw=1.0, zorder=40)

def room_ax(fig, rect, title, w, h, note=None):
    ax = fig.add_axes(rect); ax.set_aspect('equal'); ax.axis('off')
    ax.set_xlim(-3.0, w + 4.0); ax.set_ylim(-5.0, h + 2.4)
    rg = max(0.95, 5.6 * ft_per_char(ax, 5.6)); ax._rg = rg                 # spacing of dimension rows for this view
    ax.set_xlim(-(2.6 * rg + 0.6), w + 3.4 * rg + 0.6); ax.set_ylim(-(5.6 * rg), h + 2.4)
    tag, _, rest = title.partition('  ')
    title_bubble(ax, -1.6 * rg, -4.1 * rg, tag, rest.strip())
    fpc = ft_per_char(ax, 5.5)
    scalebar(ax, -1.6 * rg + 3.6 * ft_per_char(ax, 8.5), -5.0 * rg, h=1.4 * fpc)
    if note: ax.text(0, h + 0.35, note, fontsize=6.5, color=BLU, ha='left', va='bottom')
    return ax

def row(ax, i):
    """offset of dimension row / column i outside a room elevation"""
    return -(0.8 + i) * ax._rg

def ich(ax, pts, pos, orient='h', c=BLU, texts=None, cols=None, fs=5.6):
    """interior running dimension through the points pts"""
    segs = [(a, b, (texts or {}).get(i), (cols or {}).get(i, c)) for i, (a, b) in enumerate(zip(pts, pts[1:])) if b - a > 0.01]
    chain(ax, segs, pos, orient, fs=fs, tick=0.15, char='auto')

def lvl_tag(ax, x, z, text, c=BLK, fs=5.8):
    """finish-level target"""
    ax.add_patch(Polygon([(x, z), (x + 0.22, z + 0.3), (x - 0.22, z + 0.3)], closed=True, fc=c, ec=c, zorder=40))
    ax.plot([x - 0.4, x + 0.5], [z, z], color=c, lw=0.7, zorder=40)
    ax.text(x + 0.6, z, text, ha='left', va='center', fontsize=fs, color=c, zorder=41)

def note(ax, xy, xytext, text, c=BLK, fs=6.0, ha='left'):
    """keynote with leader"""
    ax.annotate(text, xy=xy, xytext=xytext, fontsize=fs, color=c, ha=ha, va='center', zorder=45,
                arrowprops=dict(arrowstyle='-|>', color=c, lw=0.6, shrinkA=1, shrinkB=0, mutation_scale=6),
                bbox=dict(fc='white', ec='none', pad=0.6))

def cab(ax, u0, u1, z0, z1, doors=None, c=BLU, drawers=False):
    ax.add_patch(Rectangle((u0, z0), u1 - u0, z1 - z0, fc='#fbfbfb', ec=c, lw=0.9, zorder=3))
    n = doors or max(1, round((u1 - u0) / 1.5))
    for i in range(1, n): ax.plot([u0 + (u1 - u0) * i / n] * 2, [z0, z1], color=c, lw=0.5, zorder=4)
    if drawers and z1 - z0 > 2:
        ax.plot([u0, u1], [z1 - 0.55] * 2, color=c, lw=0.5, zorder=4)

def counter(ax, u0, u1, z=3.0, c=BLU):
    ax.add_patch(Rectangle((u0 - 0.08, z - 0.125), u1 - u0 + 0.16, 0.125, fc='#d9d9d9', ec=c, lw=0.8, zorder=5))

def sheet_kitchen():
    global TICK
    TICK = 0.22
    fig = new_sheet('INTERIOR ELEVATIONS - KITCHEN  &  GREAT ROOM', 'A-08', 'Straight-on wall views, true to scale')
    base, bs, upt = 3.0, 1.5, 7.0
    y_s = T; y_end = 20.0
    # K1 east wall (looking east: north on the left)
    W1 = y_end - y_s; H = G['z_tob']
    ax = room_ax(fig, (0.02, 0.52, 0.55, 0.45), 'K1  KITCHEN - EAST WALL  (looking east)', W1, H, 'cabinet layout ASSUMED - no cabinet plan in set (O-34)')
    U = lambda y: y_end - y
    ax.add_patch(Rectangle((0, 0), W1, H, fc='white', ec=BLK, lw=1.2))
    isl = (15.3, 18.84); rng = (10.4, 12.9); dw = (3.5, 5.5); sink = (5.3, 8.3)
    wc = WIN['C']; yc = 6.8
    window(ax, U(yc + wc[0] / 2), wc[2], wc[0], wc[1], 'C')
    # base run
    cab(ax, U(isl[0]), U(rng[1]), 0.33, base - 0.125, drawers=True); cab(ax, U(rng[0]), U(sink[1]), 0.33, base - 0.125, drawers=True)
    cab(ax, U(sink[1]), U(sink[0]), 0.33, base - 0.125, doors=2); cab(ax, U(dw[0]), U(y_s), 0.33, base - 0.125, drawers=True)
    ax.add_patch(Rectangle((U(dw[1]), 0.33), 2.0, base - 0.455, fc='#e4e4e4', ec=BLK, lw=0.9, zorder=4)); ax.text(U(dw[1]) + 1, 1.6, 'DW', ha='center', fontsize=8, zorder=6)
    ax.add_patch(Rectangle((U(rng[1]), 0), 2.5, base, fc='#e4e4e4', ec=BLK, lw=0.9, zorder=4)); ax.text(U(rng[1]) + 1.25, 1.5, 'RANGE', ha='center', fontsize=8, zorder=6)
    ax.add_patch(Rectangle((U(rng[1]), base), 2.5, 0.35, fc='#cfcfcf', ec=BLK, lw=0.8, zorder=4))
    for a, b in ((isl[0], rng[1]), (rng[0], y_s)): counter(ax, U(a), U(b))
    ax.add_patch(Rectangle((0, 0), W1, 0.33, fc='none', ec=BLU, lw=0.5, zorder=3))
    # island seen end-on
    ax.add_patch(Rectangle((U(isl[1]), 0), isl[1] - isl[0], base, fc='#f4f4f4', ec=BLK, lw=1.0, zorder=6)); counter(ax, U(isl[1]) - 0.1, U(isl[0]) + 0.1)
    ax.text(U(isl[1]) + 1.77, 1.5, 'ISLAND\n(end view)', ha='center', va='center', fontsize=7, zorder=7)
    # uppers 54" - 84"
    for a, b in ((isl[0], rng[1] + 0.02), (rng[0] - 0.02, yc + wc[0] / 2 + 0.25), (yc - wc[0] / 2 - 0.25, y_s)):
        cab(ax, U(a), U(b), base + bs, upt)
    ax.add_patch(Polygon([(U(rng[1]), upt), (U(rng[0]), upt), (U(rng[0]), upt - 1.0), (U(rng[0]) - 0.3, base + bs + 1.0), (U(rng[1]) + 0.3, base + bs + 1.0), (U(rng[1]), upt - 1.0)], closed=True, fc='#e4e4e4', ec=BLU, lw=0.8, zorder=4))
    ax.text(U(rng[1]) + 1.25, upt - 0.5, 'HOOD', ha='center', fontsize=6.5, color=BLU, zorder=6)
    ax.add_patch(Rectangle((U(isl[0]), base), isl[0] - y_s, bs, fc='#f3f6fa', ec=BLU, lw=0.4, ls=':', zorder=2))
    ich(ax, [0, 0.33, base, base + bs, upt, H], row(ax, 0), 'v', texts={0: '4" toe', 3: '30" uppers'})
    ich(ax, [0, base, upt, H], row(ax, 1), 'v', texts={0: '36" counter', 1: "to 84\" (ASSUMED)", 2: rnd(H - upt) + ' to T/Blocks'})
    ich(ax, [0, U(isl[1]), U(isl[0]), U(rng[1]), U(rng[0]), U(sink[1]), U(dw[1]), U(dw[0]), W1], row(ax, 0))
    wl, wr = U(yc + wc[0] / 2), U(yc - wc[0] / 2)
    ich(ax, [0, wl, wr, W1], row(ax, 1), cols={1: BLK})
    ich(ax, [0, W1], row(ax, 2), texts={0: rnd(W1) + ' kitchen east wall shown (scaled from S-03 - verify)'})
    lvl_tag(ax, W1 + 2.5, 0, "FIN. FLR 0'-0\"")
    note(ax, (5.4, base + 0.8), (0.3, 6.4), 'tile backsplash, 18" (ASSUMED)', BLU)
    note(ax, (U(11.65), upt - 0.6), (U(11.65) - 2.5, 11.0), 'range hood, ducted to exterior (O-33)', BLU)
    note(ax, (U(6.8) + 0.9, base - 0.06), (W1 - 4.6, 10.4), 'sink below WIN C', BLK)
    note(ax, (1.0, 12.5), (3.0, 12.0), '1/2" GWB on ICF, painted (S-05)', BLK)
    dim_v(ax, W1 + 0.9, 0, H, "13'-8\" Top of Blocks (S-04)", fs=6.5, side='right')
    dim_v(ax, U(yc) , 0, wc[2], "sill 3'-4\" (S-03)", fs=6, off=0.2)
    dim_h(ax, U(yc + wc[0] / 2), U(yc - wc[0] / 2), wc[2] + wc[1] + 1.1, "C: 3'-5\" x 3'-6\" (S-03)", fs=6.5)
    ax.text(W1 / 2, H - 1.0, 'vaulted ceiling above - scissor trusses, 3:12 bottom chord (ASSUMED)', color=BLU, fontsize=7, ha='center')
    ax.text(0.3, 9.0, 'open to great room (north)', fontsize=6.5, ha='left', color=GRY)
    # K2 south wall (looking south: east on the left)
    x_e = G['x_e_in']; x_stub = 49.96; W2 = x_e - x_stub
    ax = room_ax(fig, (0.58, 0.52, 0.40, 0.45), 'K2  KITCHEN - SOUTH WALL  (looking south)', W2, H)
    U2 = lambda x: x_e - x
    ax.add_patch(Rectangle((0, 0), W2, H, fc='white', ec=BLK, lw=1.2))
    ref = (53.7, 56.8)
    cab(ax, 0, 2.08, 0.33, base - 0.125, doors=1); cab(ax, 2.08, U2(ref[1]), 0.33, base - 0.125, drawers=True); cab(ax, U2(ref[0]), W2 - 0.4, 0.33, base - 0.125, drawers=True)
    counter(ax, 0, U2(ref[1])); counter(ax, U2(ref[0]), W2 - 0.4)
    ax.add_patch(Rectangle((U2(ref[1]), 0), ref[1] - ref[0], 5.83, fc='#e4e4e4', ec=BLK, lw=1.0, zorder=4)); ax.text(U2(ref[1]) + 1.55, 3.0, 'REF', ha='center', fontsize=9, zorder=6)
    ax.plot([U2(ref[1]) + 1.55] * 2, [0.3, 5.6], color=BLK, lw=0.5, zorder=6)
    cab(ax, 0, U2(ref[1]), base + bs, upt); cab(ax, U2(ref[0]), W2 - 0.4, base + bs, upt); cab(ax, U2(ref[1]), U2(ref[0]), 6.0, upt, doors=2)
    ax.add_patch(Rectangle((W2 - 0.4, 0), 0.4, H, fc='#bdbdbd', ec=BLK, lw=0.8, zorder=5))
    ich(ax, [0, 0.33, base, base + bs, upt, H], row(ax, 0), 'v', texts={0: '4" toe', 3: '30" uppers'})
    ich(ax, [0, base, upt, H], row(ax, 1), 'v', texts={0: '36" counter', 1: 'to 84" (ASSUMED)'})
    ich(ax, [0, 2.08, U2(ref[1]), U2(ref[0]), W2 - 0.4, W2], row(ax, 0), texts={4: '4 1/2" wall'})
    ich(ax, [0, W2], row(ax, 1), texts={0: rnd(W2) + ' (scaled from S-03 - verify)'})
    ich(ax, [0, 5.83], U2(ref[0]) + 0.35, 'v', texts={0: "REF 5'-10\""})
    dim_v(ax, W2 + 0.9, 0, H, "13'-8\" Top of Blocks (S-04)", fs=6.2, side='right', tick=0.2); lvl_tag(ax, W2 + 2.4, 0, "FIN. FLR")
    note(ax, (1.0, base + 0.8), (0.8, 9.3), 'tile backsplash (ASSUMED)', BLU)
    note(ax, (W2 - 0.2, 10.5), (W2 - 4.6, 11.4), 'partition end (S-03)', BLK)
    dim_h(ax, U2(ref[1]), U2(ref[0]), 6.0 - 0.1 + 1.25, 'REF (S-03/S-05 dedicated outlet)', fs=6.3)
    ax.text(W2 / 2, H - 1.0, "ICF wall to 13'-8\"; ceiling vaults north (ASSUMED 3:12)", color=BLU, fontsize=7, ha='center')
    # K3 island north face
    ax = room_ax(fig, (0.02, 0.10, 0.30, 0.38), 'K3  ISLAND - NORTH FACE  (looking south)', 7.75, 8.0)
    ax.add_patch(Rectangle((0, 0), 7.75, base - 0.125, fc='#f7f7f7', ec=BLU, lw=1.0)); counter(ax, -0.2, 7.95)
    for i in range(4):
        sx = 0.75 + i * 2.0
        ax.add_patch(Rectangle((sx, 2.0), 1.3, 0.12, fc='#d0d0d0', ec=BLK, lw=0.7, zorder=6))
        for dx_ in (0.1, 1.2): ax.plot([sx + dx_, sx + dx_ + (0.12 if dx_ < 0.5 else -0.12)], [2.0, 0], color=BLK, lw=0.8, zorder=6)
        ax.plot([sx + 0.2, sx + 1.1], [0.7, 0.7], color=BLK, lw=0.6, zorder=6)
    dim_h(ax, 0, 7.75, 3.7, "island 7'-9\" x 3'-6\", 4 stools (scaled from S-03 linework - ASSUMED)", BLU, fs=6.5)
    ich(ax, [0, base - 0.125, base], row(ax, 0), 'v', texts={0: '34 1/2" cab.', 1: '1 1/2" top'})
    ich(ax, [0, 2.0], 7.75 + 0.7, 'v', texts={0: '24" stool'})
    ich(ax, [0, 1.4, 3.4, 5.4, 7.4, 7.75], row(ax, 0))
    lvl_tag(ax, 7.75 + 2.0, 0, 'FIN. FLR')
    note(ax, (3.9, base - 0.06), (4.6, 4.6), 'countertop overhang 12" at seating side (ASSUMED)', BLU)
    ax.set_ylim(-5.6 * ax._rg, 6)
    # G1 great room north wall
    x0g, x1g = 47.6, G['x_e_in']; Wg = x1g - x0g
    ax = room_ax(fig, (0.34, 0.085, 0.64, 0.40), 'G1  GREAT ROOM - NORTH WALL  (looking north, fireplace)', Wg, H + 2.2)
    Ug = lambda x: x - x0g
    ax.add_patch(Rectangle((0, 0), Wg, H, fc='white', ec=BLK, lw=1.2))
    for c in (L - 3.3, L - 13.26):
        w_, h_, s_ = WIN['D']; window(ax, Ug(c) - w_ / 2, s_, w_, h_, 'D')
    fc0 = Ug(G['chase_x0']); fw = G['chase_w']
    ax.add_patch(Rectangle((fc0, 0), fw, H, fc='#f6f3ee', ec=BLK, lw=1.0, zorder=3))
    ax.add_patch(Rectangle((fc0 - 0.3, 0), fw + 0.6, 1.0, fc='#d9d9d9', ec=BLK, lw=0.9, zorder=4)); ax.text(fc0 + fw / 2, 0.5, 'HEARTH (S-05)', fontsize=5.8, ha='center', va='center', zorder=6)
    ax.add_patch(Rectangle((fc0 + fw / 2 - 1.5, 1.0), 3.0, 2.33, fc='#3a3a3a', ec=BLK, lw=1.0, zorder=5)); ax.text(fc0 + fw / 2, 2.15, 'WOOD\nINSERT\n(S-05)', color='white', fontsize=5.5, ha='center', va='center', zorder=6)
    ax.add_patch(Rectangle((fc0 - 0.2, 3.33 + 2.25), fw + 0.4, 0.33, fc='#c9b79c', ec=BLK, lw=0.8, zorder=5))
    ich(ax, [0, 1.0, 3.33, 5.58, 5.91, H], fc0 + fw - 0.75, 'v', texts={0: '12" hearth', 1: '28" insert', 2: '27" min. (S-05)', 3: '4" mantel'}, cols={2: BLK})
    w_, h_, s_ = WIN['D']; c1, c2 = Ug(L - 13.26), Ug(L - 3.3)
    ich(ax, [0, c1 - w_ / 2, c1 + w_ / 2, fc0, fc0 + fw, c2 - w_ / 2, c2 + w_ / 2, Wg], row(ax, 0), cols={1: BLK, 5: BLK})
    ich(ax, [fc0 - 0.3, fc0 + fw / 2 - 1.5, fc0 + fw / 2 + 1.5, fc0 + fw + 0.3], row(ax, 1), texts={1: '36" insert'})
    ich(ax, [0, Wg], row(ax, 2), texts={0: rnd(Wg) + ' great room north wall shown (scaled - verify)'})
    ich(ax, [0, s_, s_ + h_, H], Wg + 0.8, 'v', c=BLK, texts={2: rnd(H - s_ - h_)})
    lvl_tag(ax, Wg + 1.9, 0, "FIN. FLR 0'-0\""); lvl_tag(ax, Wg + 1.9, H, "T/BLOCKS 13'-8\"")
    ax.text(fc0 + 0.3, 10.6, 'chase face: non-combustible\nfinish (O-35)', color=BLU, fontsize=6, zorder=41)
    note(ax, (fc0 + 1.6, 5.8), (fc0 + 0.3, 7.6), 'mantel (O-35)', BLU)
    dim_h(ax, fc0, fc0 + fw, H + 0.4, f"chase {ftin(fw)} (ASSUMED, A-12)", BLU, fs=6.5)
    dim_v(ax, -0.9, 0, H, "13'-8\" (S-04)", fs=6.5)
    ax.text(Wg / 2, H + 2.6, 'ceiling vault springs at this wall (ASSUMED 3:12 scissor)', color=BLU, fontsize=6.5, ha='center')
    return ('A-08_interior_kitchen_greatroom', fig)

def toilet(ax, u, side=False):
    if side:
        ax.add_patch(Rectangle((u, 0.0), 0.7, 2.4, fc='white', ec=BLK, lw=0.9, zorder=5)); ax.add_patch(Rectangle((u + 0.7, 0), 1.6, 1.3, fc='white', ec=BLK, lw=0.9, zorder=5))
    else:
        ax.add_patch(Rectangle((u, 0), 1.3, 1.3, fc='white', ec=BLK, lw=0.9, zorder=5)); ax.add_patch(Rectangle((u - 0.1, 1.3), 1.5, 1.1, fc='white', ec=BLK, lw=0.9, zorder=5))
    ax.text(u + 0.65, 2.6, 'WC', fontsize=6.3, ha='center')

def vanity(ax, u0, u1, n=1, h=2.83):
    cab(ax, u0, u1, 0.33, h - 0.1, doors=2 * n); counter(ax, u0, u1, h)
    for i in range(n):
        c = u0 + (u1 - u0) * (i + 0.5) / n
        ax.add_patch(Rectangle((c - 1.0, 3.6), 2.0, 2.6, fc='#eef3f7', ec=BLU, lw=0.8, zorder=4))
        ax.plot([c, c], [h, h + 0.5], color=BLK, lw=1.4, zorder=6)

def tile(ax, u0, u1, z0, z1):
    ax.add_patch(Rectangle((u0, z0), u1 - u0, z1 - z0, fc='#f3f6fa', ec=BLU, lw=0.6, hatch='++', zorder=2, alpha=0.7))

def sheet_baths():
    fig = new_sheet('INTERIOR ELEVATIONS - FIRST & SECOND FLOOR BATHROOMS', 'A-09', 'Straight-on wall views, true to scale')
    H1 = ASSUME['clg_1f']
    y0, y1 = 24.8, 37.1; Wb = y1 - y0
    # B1 west wall: looking west, south on left
    ax = room_ax(fig, (0.02, 0.54, 0.47, 0.42), 'B1  BATH 1 (first floor) - WEST WALL  (looking west)', Wb, H1, 'fixture sizes ASSUMED (O-36)')
    ax.add_patch(Rectangle((0, 0), Wb, H1, fc='white', ec=BLK, lw=1.2))
    U = lambda y: y - y0
    cab(ax, U(28.5), U(30.85), 0, 7.0, doors=1); ax.text(U(29.67), 3.5, 'LINEN', fontsize=7, ha='center', rotation=90, zorder=6)
    vanity(ax, U(31.3), U(36.5), n=2)
    dim_h(ax, U(31.3), U(36.5), 6.6, "double vanity 5'-2\" (scaled from S-03 - ASSUMED)", BLU, fs=6.3)
    dim_v(ax, Wb + 0.9, 0, H1, f"{ftin(H1)} clg under loft (ASSUMED)", BLU, fs=6.5, side='right')
    ich(ax, [0, 2.83, 3.6, 6.2, H1], row(ax, 0), 'v', texts={0: '34" vanity', 1: '9"', 2: '31" mirror'})
    ich(ax, [0, 7.0, H1], row(ax, 1), 'v', texts={0: "7'-0\" linen cabinet"})
    ich(ax, [0, U(28.5), U(30.85), U(31.3), U(36.5), Wb], row(ax, 0))
    ich(ax, [0, Wb], row(ax, 1), texts={0: rnd(Wb) + ' bath 1 (scaled from S-03 - verify)'})
    lvl_tag(ax, Wb + 1.7, 0, "FIN. FLR 0'-0\"")
    note(ax, (U(33.9), 4.9), (0.2, 7.9), 'mirrors 24" x 31" (ASSUMED)', BLU)
    note(ax, (U(34.0), 2.83), (0.2, 6.2), 'vanity top, 2 bowls (O-36)', BLU)
    ax.text(1.5, 4.5, 'door 03\n(south wall)', fontsize=6.3, color=GRY, ha='center')
    # B2 east wall: looking east, north on left
    ax = room_ax(fig, (0.51, 0.54, 0.47, 0.42), 'B2  BATH 1 (first floor) - EAST WALL  (looking east: tub + shower)', Wb, H1)
    ax.add_patch(Rectangle((0, 0), Wb, H1, fc='white', ec=BLK, lw=1.2))
    U = lambda y: y1 - y
    toilet(ax, U(36.5), side=False)
    t0, t1 = U(33.9), U(28.5); tile(ax, t0, t1, 1.75, 7.0)
    ax.add_patch(Rectangle((t0, 0), t1 - t0, 1.75, fc='white', ec=BLK, lw=1.0, zorder=5)); ax.text((t0 + t1) / 2, 0.85, 'TUB (S-03)', fontsize=7, ha='center', zorder=6)
    s0, s1 = U(28.25), U(25.0); tile(ax, s0, s1, 0.33, 8.0)
    ax.add_patch(Rectangle((s0, 0), s1 - s0, 0.33, fc='#d9d9d9', ec=BLK, lw=0.9, zorder=5))
    ax.add_patch(Rectangle((s0 + 0.15, 0.33), s1 - s0 - 0.3, 6.33, fc='none', ec=BLK, lw=0.9, zorder=6)); ax.text((s0 + s1) / 2, 3.5, 'SHOWER\n(S-03)', fontsize=7, ha='center', zorder=6)
    ax.plot([(s0 + s1) / 2] * 2, [6.3, 6.9], color=BLK, lw=1.2); ax.plot([t0 + 0.6] * 2, [5.6, 6.3], color=BLK, lw=1.2)
    dim_h(ax, t0, t1, 7.4, "tub 5'-5\" alcove (scaled) - 60\" tub ASSUMED", BLU, fs=6.3)
    ich(ax, [0, 1.75, 7.0, H1], row(ax, 0), 'v', texts={0: '21" tub rim', 1: 'tile to 84" (ASSUMED)'})
    ich(ax, [0, 0.33, 6.66, 8.0, H1], Wb + 0.9, 'v', texts={0: '4" curb', 1: "6'-4\" glass", 2: 'tile to 8\'-0"'})
    ich(ax, [0, U(36.5) + 0.65, t0, t1, s0, s1, Wb], row(ax, 0), texts={0: '15" to c/l WC'})
    ich(ax, [0, Wb], row(ax, 1), texts={0: rnd(Wb) + ' bath 1 (scaled from S-03 - verify)'})
    lvl_tag(ax, Wb + 1.9, 0, 'FIN. FLR'); ax.text(Wb + 1.6, H1, f'CLG {ftin(H1)} (ASSUMED)', fontsize=5.8, color=BLU, va='center')
    note(ax, (t0 + 0.6, 4.3), (0.15, 5.4), 'wall tile on\ncement board (O-36)', BLU)
    # Bath 2 (second floor)
    x0, x1 = 14.5, 25.2; W2 = x1 - x0; K = ASSUME['knee']; C = ASSUME['clg_2f']
    ax = room_ax(fig, (0.02, 0.09, 0.47, 0.42), 'B3  BATH 2 (second floor) - NORTH KNEE WALL  (looking north)', W2, C)
    ax.add_patch(Rectangle((0, 0), W2, K, fc='white', ec=BLK, lw=1.2))
    ax.add_patch(Rectangle((0, K), W2, C - K, fc='#f3f6fa', ec=BLU, lw=0.9, hatch='//', alpha=0.6))
    ax.text(W2 / 2, (K + C) / 2, f"sloped ceiling rising toward viewer, 6:12 (ASSUMED) - reaches 8'-0\" flat {ftin((C-K)/G['sm'])} from wall", fontsize=6.8, color=BLU, ha='center', va='center', bbox=dict(fc='white', ec='none', alpha=0.85))
    U = lambda x: x - x0
    toilet(ax, U(14.9)); cab(ax, U(16.9), U(19.5), 0, K - 0.2, doors=2); ax.text(U(18.2), 2.0, 'LINEN (S-03)', fontsize=6.5, ha='center', zorder=6)
    tb0, tb1 = U(20.1), U(25.0)
    ax.add_patch(Polygon([(tb0, 1.9), (tb1, 1.9), (tb1 - 0.35, 0.25), (tb0 + 0.35, 0.25)], closed=True, fc='white', ec=BLK, lw=1.0, zorder=5)); ax.text((tb0 + tb1) / 2, 1.0, 'FREESTANDING TUB (S-03)', fontsize=6.5, ha='center', zorder=6)
    ich(ax, [0, K, C], row(ax, 0), 'v', texts={0: "4'-6\" knee wall (ASSUMED)", 1: "3'-6\" rise"})
    dim_v(ax, W2 + 0.9, 0, C, "8'-0\" flat ceiling (ASSUMED)", BLU, fs=6.5, side='right')
    ich(ax, [0, U(14.9) + 0.65, U(16.9), U(19.5), tb0, tb1, W2], row(ax, 0), texts={0: 'c/l WC'})
    ich(ax, [0, 1.9, K], tb1 - 0.25, 'v', texts={0: '23" tub'})
    lvl_tag(ax, W2 + 1.7, 0, f"FIN. FLR {ftin(G['z_2f'])}", BLU)
    note(ax, (U(18.2), K - 0.1), (U(18.2) - 1.2, K + 0.7), 'cabinet held 2" under the slope', BLU)
    dim_h(ax, 0, W2, C + 0.5, "11'-2 1/2\" (S-03, to loft wall) - clear width shown", fs=6.5)
    ax = room_ax(fig, (0.51, 0.09, 0.47, 0.42), 'B4  BATH 2 (second floor) - SOUTH WALL  (looking south: shower, door 06A, vanity)', W2, C)
    ax.add_patch(Rectangle((0, 0), W2, C, fc='white', ec=BLK, lw=1.2))
    U = lambda x: x1 - x
    s0, s1 = U(25.2), U(21.3); tile(ax, s0, s1, 0.33, C)
    ax.add_patch(Rectangle((s0, 0), s1 - s0, 0.33, fc='#d9d9d9', ec=BLK, lw=0.9, zorder=5)); ax.add_patch(Rectangle((s0 + 0.15, 0.33), s1 - s0 - 0.3, 6.33, fc='none', ec=BLK, lw=0.9, zorder=6))
    ax.text((s0 + s1) / 2, 3.5, 'SHOWER\n(S-03)', fontsize=7, ha='center', zorder=6)
    dw_, dh_ = DOOR['06A']; d0 = U(20.3)
    ax.add_patch(Rectangle((d0, 0), dw_, dh_, fc='white', ec=BLK, lw=1.0, zorder=5)); ax.text(d0 + dw_ / 2, 3.3, "06A\n2'-8\" x 6'-8\"\n(S-03)", fontsize=6.5, ha='center', zorder=6)
    vanity(ax, U(17.3), U(14.3) - 0.2, n=1)
    dim_v(ax, W2 + 0.9, 0, C, "8'-0\" flat ceiling (ASSUMED)", BLU, fs=6.5, side='right'); ich(ax, [0, 0.33, 6.66, C], row(ax, 0), 'v', texts={0: '4" curb', 1: "6'-4\" glass", 2: 'tile to clg (ASSUMED)'})
    ich(ax, [0, s1, d0, d0 + dw_, U(17.3), U(14.3) - 0.2, W2], row(ax, 0), cols={2: BLK})
    ich(ax, [0, W2], row(ax, 1), texts={0: rnd(W2) + ' bath 2 (scaled from S-03 - verify)'})
    ich(ax, [0, 2.83, 3.6, 6.2, C], W2 - 0.25, 'v', texts={0: '34"', 1: '9"', 2: '31" mirror'})
    lvl_tag(ax, W2 + 1.7, 0, f"FIN. FLR {ftin(G['z_2f'])}", BLU)
    note(ax, (d0 + dw_ / 2, dh_), (d0 + dw_ / 2 - 0.4, 7.5), "head 6'-8\" (S-03)", BLK)
    return ('A-09_interior_bathrooms', fig)

# ---------------------------------------------------------------- section
def hatch_rect(ax, x0, z0, w, h, fc='#bdbdbd', ec=BLK, hatch=None, z=6, lw=0.8):
    ax.add_patch(Rectangle((x0, z0), w, h, fc=fc, ec=ec, lw=lw, hatch=hatch, zorder=z))

def icf(ax, x0, zb, zt, ftg_top=None, assumed=False):
    hatch_rect(ax, x0, zb, T, zt - zb, fc='#f7f2c9', lw=0.5)
    hatch_rect(ax, x0 + 2.625 / 12, zb, 8 / 12, zt - zb, fc='#9c9c9c', hatch='...', lw=0.6)
    hatch_rect(ax, x0 + T / 2 - G['ftg_w'] / 2, zb - G['ftg_d'], G['ftg_w'], G['ftg_d'], fc='#9c9c9c', ec=BLU if assumed else BLK, lw=1.0)

def sheet_section():
    global TICK
    TICK = 0.5
    fig = new_sheet(f"BUILDING SECTION A-A  (E-W cut {ftin(Y_SEC)} north of south face, looking north)  +  TRANSVERSE PROFILES", 'A-10')
    ax = fig.add_axes((0.02, 0.44, 0.96, 0.54)); ax.set_aspect('equal'); ax.axis('off')
    xs0, xs1, xe = G['x_sep0'], G['x_sep1'], G['x_e_in']
    z2 = G['z_2f']; tji = 1.5; sub = 0.75 / 12
    zroof = roof_main_z(Y_SEC); zcl_s = min(G['z_tob'] + 0.125 + G['sm'] * (Y_SEC - T), G['z_clg2'])
    zsc = G['z_tob'] + 0.125 + (ASSUME['scissor_pitch'] / 12) * (Y_SEC - T)
    # roof beyond (rises to ridge) and cut plane
    roofhatch(ax, [(-1.5, zroof), (L + 1.5, zroof), (L + 1.5, G['z_ridge']), (-1.5, G['z_ridge'])], z=1)
    hatch_rect(ax, -1.5, zroof - 0.45, L + 3, 0.45, fc='#d8c9a6', z=5)
    ax.text(L / 2, (zroof + G['z_ridge']) / 2, 'roof beyond rises to ridge (6:12 ASSUMED)', fontsize=6.8, color=BLU, ha='center', va='center', zorder=6, bbox=dict(fc='white', ec='none', alpha=0.85))
    # gable end frame walls above TOB (cut)
    for x in (0.3, L - 0.3 - 0.46): hatch_rect(ax, x, G['z_tob'], 0.46, zroof - 0.45 - G['z_tob'], fc='#e9d9b6', z=4)
    # ICF walls
    icf(ax, 0, G['tof_garage'], G['z_tob'], assumed=True)
    icf(ax, xs1 - T, G['z_bfdn'], ASSUME['common_top'])
    icf(ax, xe, G['tof_walkout'], G['z_tob'], assumed=True)
    hatch_rect(ax, xe - 0.05, -10, T + 0.1, DOOR['E04'][1], fc='white', z=7)                 # E04 opening in the cut
    ax.text(xe + T + 3.6, -6.7, "E04 10'-0\" x 6'-8\"\nfolding door (S-03)", fontsize=6.3, va='center', zorder=20)
    # separation wall 2x6 to roof
    hatch_rect(ax, xs0, 0, G['t_sep'], zroof - 0.45, fc='#e9d9b6', z=5)
    # slabs
    for (a, b, z) in ((T, xs1 - T, -5.0), (xs1, xe, -10.0)):
        hatch_rect(ax, a, z - G['slab_t'], b - a, G['slab_t'], fc='#9c9c9c', hatch='...', lw=0.6)
        hatch_rect(ax, a, z - G['slab_t'] - 0.33, b - a, 0.33, fc='#f7f2c9', lw=0.3)
        hatch_rect(ax, a, z - G['slab_t'] - 0.83, b - a, 0.5, fc='#e6e0d2', hatch='oo', lw=0.3)
    # first floor framing (2x12 joists E-W, LVL line), basement bearing wall
    hatch_rect(ax, xs1, -0.94 - sub, xe - xs1, 0.94, fc='#e9d9b6'); hatch_rect(ax, xs1, -sub, xe - xs1, sub, fc='#8a6d3b', lw=0.3)
    xl = xs1 + ASSUME['lvl_from_sep']
    hatch_rect(ax, xl - 0.22, -1.17 - sub, 0.44, 1.17, fc='#8a6d3b', z=7); hatch_rect(ax, xl - 0.23, -10, 0.46, 10 - 1.17 - sub, fc='#e9d9b6', z=5)
    ax.text(xl + 0.6, -5.5, '2x6 bearing wall @ 16" (S-02)\nLVL 5-1/4" x 14" (S-02)', fontsize=6.3, va='center', zorder=20)
    # second floor over garage: TJI 560 18"
    hatch_rect(ax, T, z2 - sub - tji, xs0 - T, tji, fc='#e9d9b6'); hatch_rect(ax, T, z2 - sub, xs0 - T, sub, fc='#8a6d3b', lw=0.3)
    hatch_rect(ax, T, z2 - sub - tji - 0.06, xs0 - T, 0.06, fc='#555', lw=0.2)
    xs = np.arange(T + 0.67, xs0, 16 / 12)
    for x in xs: ax.plot([x, x], [z2 - sub - tji, z2 - sub], color='#8a6d3b', lw=0.4, zorder=7)
    ax.text((T + xs0) / 2, z2 - 0.85, 'TJI 560, 18" @ 16" o.c. + 48/24 T&G (S-02)', fontsize=6.5, ha='center', va='center', zorder=20, bbox=dict(fc='white', ec='none', alpha=0.8, pad=0.5))
    # loft floor (2x8) beyond, not cut at y=10: shown dashed
    ax.plot([G['xg0'], G['xg1']], [z2, z2], color=BLU, lw=0.8, ls='--', zorder=6); ax.text(G['xgc'], z2 + 0.3, 'loft floor beyond (2x8 @ 16", S-02)', fontsize=6.3, color=BLU, ha='center', zorder=20)
    # ceilings
    ax.plot([T, xs0], [zcl_s, zcl_s], color=BLU, lw=1.4, zorder=8)
    ax.plot([xs1, xe], [zsc, zsc], color=BLU, lw=1.4, zorder=8)
    zap = G['z_tob'] + 0.125 + (ASSUME['scissor_pitch'] / 12) * (G['y_ridge'] - T)
    ax.plot([xs1, xe], [zap, zap], color=BLU, lw=0.7, ls=':', zorder=8)
    ax.text((xs1 + xe) / 2 + 6, zap + 0.25, f"vault apex beyond {ftin(zap)} (ASSUMED 3:12 scissor bottom chord)", fontsize=6.3, color=BLU, ha='center', zorder=20)
    ax.text((xs1 + xe) / 2 + 6, zsc - 0.35, f"scissor-truss ceiling at cut {ftin(zsc)}; trusses @ 24\" o.c., R-49 (S-05)", fontsize=6.3, color=BLU, ha='center', va='top', zorder=20)
    ax.text((T + xs0) / 2, zcl_s + 0.3, f"suite flat ceiling {ftin(zcl_s)} = 8'-0\" above floor (ASSUMED)", fontsize=6.3, color=BLU, ha='center', zorder=20)
    # grade
    earth(ax, [(-14, -5), (0, -5)], -15.5); earth(ax, [(L, -10), (L + 16, -10)], -15.5)
    hatch_rect(ax, L, -10 - 5 / 12, PLANS['patio_e'][0], 5 / 12, fc='#9c9c9c', hatch='...', lw=0.5, z=9)
    ax.text(L + 6, -11.0, '5" patio (S-03)', fontsize=6.3, ha='center', va='top', zorder=20, bbox=dict(fc='white', ec='none', pad=0.6))
    # labels
    for (x, z, s, c) in (((T + xs0) / 2, 1.0, "GARAGE\nT/slab -5'-0\"", BLK), ((T + xs0) / 2, z2 + 3.6, 'SUITE OVER GARAGE', BLK),
                         ((xs1 + xe) / 2 - 8, -6.0, "WALKOUT BASEMENT\nT/slab -10'-0\"", BLK), ((xs1 + xe) / 2 - 2, 5.0, 'FIRST FLOOR  (bedroom / kitchen)\nvaulted over great room', BLK)):
        ax.text(x, z, s, fontsize=8, weight='bold', ha='center', va='center', color=c, zorder=20)
    ax.text(xs1 - T - 0.4, -7.6, "garage/basement wall:\n8\" core ICF, -10'-10\" to 0'-0\"\n(ASSUMED, A-02)", fontsize=6.3, color=BLU, ha='right', va='center', zorder=20)
    ax.text(T + 0.8, G['tof_garage'] - 1.3, f"T/FTG {ftin(G['tof_garage'])} (ASSUMED)", fontsize=6.3, color=BLU, zorder=20)
    ax.text(xe - 0.8, G['tof_walkout'] - 1.3, f"T/FTG {ftin(G['tof_walkout'])} (ASSUMED)", fontsize=6.3, color=BLU, ha='right', zorder=20)
    dim_v(ax, xs1 + 3.0, -10, 0, "10'-0\" floor to floor (S-04)", fs=6.5, tick=0.3)
    dim_v(ax, T + 3.0, -5, z2, f"{ftin(z2 + 5)} garage slab to 2nd floor (ASSUMED)", BLU, fs=6.5, tick=0.3)
    dim_v(ax, T + 6.5, z2, zcl_s, "8'-0\" (ASSUMED)", BLU, fs=6.5, tick=0.3)
    chain(ax, [(0, T, '13 1/4"', BLK), (T, xs0, "24'-1\" clear (S-03)", BLK), (xs0, xs1, '6 3/4"', BLK), (xs1, xl, rnd(xl - xs1) + ' to LVL line (ASSUMED)', BLU),
               (xl, xe, rnd(xe - xl), BLU), (xe, L, '13 1/4"', BLK)], -17.6, fs=6.2)
    chain(ax, [(xs1, xe, "36'-1\" clear (S-03)", BLK)], -19.6, fs=6.2)
    chain(ax, [(0, L, f"{ftin(L)} out-to-out", BLK)], -21.6, fs=6.8)
    # storey strings, west side
    xv = -5.0
    chain(ax, [(G['tof_garage'] - G['ftg_d'], G['tof_garage'], '7" ftg', BLK), (G['tof_garage'], -5.0, rnd(-5 - G['tof_garage']) + ' (ASSUMED)', BLU), (-5.0, 0.0, None, BLK),
               (0.0, z2, rnd(z2) + ' (ASSUMED)', BLU), (z2, G['z_tob'], rnd(G['z_tob'] - z2), BLU), (G['z_tob'], zroof, rnd(zroof - G['z_tob']) + ' roof at cut', BLU)], xv, orient='v', fs=6.0)
    chain(ax, [(-5.0, 0.0, None, BLK), (0.0, G['z_tob'], "13'-8\" (S-04)", BLK), (G['z_tob'], G['z_ridge'], rnd(G['z_ridge'] - G['z_tob']) + ' (ASSUMED)', BLU)], xv - 2.8, orient='v', fs=6.0)
    chain(ax, [(-5.0, G['z_ridge'], rnd(G['z_ridge'] + 5) + ' garage grade to ridge (ASSUMED)', BLU)], xv - 5.6, orient='v', fs=6.0)
    # east side
    xr = L + 4.2
    chain(ax, [(G['tof_walkout'] - G['ftg_d'], G['tof_walkout'], '7" ftg', BLK), (G['tof_walkout'], -10.0, rnd(-10 - G['tof_walkout']) + ' (ASSUMED)', BLU), (-10.0, -10 + DOOR['E04'][1], "6'-8\" E04", BLK),
               (-10 + DOOR['E04'][1], 0.0, rnd(10 - DOOR['E04'][1]), BLK), (0.0, G['z_tob'], "13'-8\"", BLK)], xr - 1.4, orient='v', fs=6.0)
    # clear heights inside
    cb = 10 - 0.94 - sub; cg = 5 + z2 - sub - tji - 0.06
    dim_v(ax, xs1 + 17.0, -10, -10 + cb, f"{rnd(cb)} clear to joists", fs=6.2, tick=0.3)
    dim_v(ax, T + 19.0, -5, -5 + cg, f"{rnd(cg)} clear (ASSUMED)", BLU, fs=6.2, tick=0.3)
    dim_v(ax, xe - 3.0, 0, zsc, f"{rnd(zsc)} to ceiling at cut (ASSUMED)", BLU, fs=6.2, tick=0.3)
    # assembly keynotes
    note(ax, (L * 0.30, zroof - 0.2), (L * 0.30 - 6, zroof + 5.6), 'ROOF: arch. shingles / underlayment / 5/8" ZIP (S-05)\ntrusses @ 24" o.c., R-49 at ceiling; 6:12 (ASSUMED)')
    note(ax, (xe + T / 2, 6.0), (L + 5.0, 9.4), 'ICF WALL 13 1/4" (S-05):\n2 5/8" EPS / 8" core\n/ 2 5/8" EPS; GWB in,\nsiding out', fs=5.6)
    note(ax, (xs1 + 14.0, -10 - G['slab_t'] / 2), (xs1 + 11.0, -12.9), 'SLAB: 5" conc. w/ radiant tube + WWM / 2" rigid / 6 mil VB / 6" stone (S-02, S-05)')
    note(ax, (T + 16.0, -5 - G['slab_t'] / 2), (T + 3.0, -11.6), 'GARAGE SLAB: 5" conc. / 2 layers 2" rigid / 6" stone (ASSUMED, A-07)', BLU)
    note(ax, (xs1 + 8.0, -0.5), (xs1 + 4.6, 2.0), 'FLOOR: 3/4" T&G on joists @ 16" o.c. (S-02)')
    note(ax, (xs0 + G['t_sep'] / 2, 11.5), (xs0 + 2.2, 12.3), '2x6 separation wall to roof (S-02), 1/2" GWB each side (S-00)')
    note(ax, (xe + T / 2 - G['ftg_w'] / 2 + 0.2, G['tof_walkout'] - 0.3), (xe - 9.5, G['tof_walkout'] - 2.6), 'FTG 21" x 7", (2) #4 cont. (S-02); 4" perf. drain in 12" stone (S-05)')
    scalebar(ax, L + 22, -19.5, marks=(0, 4, 8, 16), h=0.5, fs=6)
    title_bubble(ax, -12.5, -20.6, 'A', 'BUILDING SECTION A-A', r=1.5, fs=9)
    datums(ax, L + 18, L + 23)
    ax.set_xlim(-16, L + 50); ax.set_ylim(-23.5, 28)
    # --- transverse profiles
    def profile(rect, title, garage):
        a = fig.add_axes(rect); a.set_aspect('equal'); a.axis('off')
        oe = G['oh_eave']
        a.add_patch(Polygon([(-oe, G['z_eave']), (D / 2, G['z_ridge']), (D + oe, G['z_eave']), (D + oe, G['z_eave'] - 0.5), (D / 2, G['z_ridge'] - 0.5 * G['fm']), (-oe, G['z_eave'] - 0.5)], closed=True, fc='#d8c9a6', ec=BLK, lw=0.9, zorder=5))
        tofs = (G['tof_garage'], G['tof_garage']) if garage else (G['z_bfdn'], G['tof_walkout'])
        for x0, tf in ((0, tofs[0]), (D - T, tofs[1])):
            hatch_rect(a, x0, tf, T, G['z_tob'] - tf, fc='#f7f2c9', lw=0.5); hatch_rect(a, x0 + 2.625 / 12, tf, 8 / 12, G['z_tob'] - tf, fc='#9c9c9c', hatch='...', lw=0.5)
            hatch_rect(a, x0 + T / 2 - G['ftg_w'] / 2, tf - G['ftg_d'], G['ftg_w'], G['ftg_d'], fc='#9c9c9c', ec=BLU, lw=1.0)
        zs = -5.0 if garage else -10.0
        hatch_rect(a, T, zs - G['slab_t'], D - 2 * T, G['slab_t'], fc='#9c9c9c', hatch='...', lw=0.5)
        if garage:
            hatch_rect(a, T, z2 - 1.56, D - 2 * T, 1.56, fc='#e9d9b6')
            K, C = ASSUME['knee'], ASSUME['clg_2f']; r8 = (C - K) / G['sm']
            pts = [(T, z2), (T, z2 + K), (T + r8, z2 + C), (D - T - r8, z2 + C), (D - T, z2 + K), (D - T, z2)]
            a.plot([p[0] for p in pts], [p[1] for p in pts], color=BLU, lw=1.5, zorder=8)
            dim_v(a, -3.4, z2, z2 + K, "4'-6\" knee (ASSUMED)", BLU, fs=6); dim_v(a, D / 2 + 9, z2, z2 + C, "8'-0\" clg (ASSUMED)", BLU, fs=6, side='right')
            dim_h(a, T, T + r8, z2 + C + 0.6, ftin(r8), BLU, fs=6)
            a.text(D / 2, 2.0, "GARAGE  (-5'-0\")", fontsize=7, ha='center', weight='bold'); a.text(D / 2 - 3, z2 + 2.0, f"SUITE  FF {ftin(z2)} (ASSUMED)", fontsize=7, ha='center', color=BLU, weight='bold')
            earth(a, [(-10, -5), (0, -5)], -15); earth(a, [(D, -5), (D + 10, -5)], -15)
            a.text(D / 2, G['tof_garage'] - 1.1, f"T/FTG {ftin(G['tof_garage'])} both sides (ASSUMED)", fontsize=6.3, color=BLU, ha='center')
        else:
            hatch_rect(a, T, -1.0, D - 2 * T, 1.0, fc='#e9d9b6')
            sp = ASSUME['scissor_pitch'] / 12; zs0 = G['z_tob'] + 0.125
            a.plot([T, D / 2, D - T], [zs0, zs0 + sp * (D / 2 - T), zs0], color=BLU, lw=1.5, zorder=8)
            for x in np.linspace(T + 3, D - T - 3, 7):
                a.plot([x, x + (1.6 if x < D / 2 else -1.6)], [zs0 + sp * (min(x, D - x) - T), roof_main_z(x + (1.6 if x < D / 2 else -1.6)) - 0.5], color='#8a6d3b', lw=0.5, zorder=6)
            a.text(D / 2, 6.5, 'GREAT ROOM / KITCHEN\n(vaulted, scissor trusses)', fontsize=7, ha='center', weight='bold')
            a.text(D / 2, zs0 + sp * (D / 2 - T) - 1.5, '3:12 ceiling (ASSUMED)', fontsize=6.3, color=BLU, ha='center')
            a.text(D / 2, -5.5, "BASEMENT  (-10'-0\")", fontsize=7, ha='center', weight='bold')
            hatch_rect(a, -G['deck_d'], -0.95, G['deck_d'], 0.95, fc='white'); a.text(-6, 0.4, 'deck', fontsize=6.3, ha='center')
            earth(a, [(-16, -5), (0, -5)], -16); earth(a, [(D, -10), (D + 12, -10)], -16)
            a.text(T + 1.5, G['z_bfdn'] - 1.3, "S: T/FTG -10'-10\" (S-04)", fontsize=6.3); a.text(D - 1.5, G['tof_walkout'] - 1.3, f"N: T/FTG {ftin(G['tof_walkout'])} (ASSUMED)", fontsize=6.3, color=BLU, ha='right')
        pitch_tag(a, 7, roof_main_z(7) + 1.0, 6)
        dim_h(a, -oe, 0, G['z_eave'] + 1.4, "1'-6\"", BLU, fs=6); dim_h(a, D, D + oe, G['z_eave'] + 1.4, "1'-6\"", BLU, fs=6)
        a.plot([-6, D + 6], [G['z_tob']] * 2, color=BLK, lw=0.5, ls=(0, (8, 3, 2, 3))); a.text(D + 6.3, G['z_tob'], "T/Blocks 13'-8\"", fontsize=6.3, va='center')
        a.plot([-6, D + 6], [G['z_ridge']] * 2, color=BLU, lw=0.5, ls=(0, (8, 3, 2, 3))); a.text(D + 6.3, G['z_ridge'], f"ridge {ftin(G['z_ridge'])} (ASSUMED)", fontsize=6.3, va='center', color=BLU)
        zlo = -5.0 if garage else -10.0
        chain(a, [(0, T, '13 1/4"', BLK), (T, D - T, "36'-0\" clear (S-03)", BLK), (D - T, D, '13 1/4"', BLK)], -17.8, fs=5.8, tick=0.4, char=0.5)
        chain(a, [(0, D, f"{ftin(D)} out-to-out", BLK)], -20.2, fs=6.2, tick=0.4, char=0.5)
        chain(a, [(zlo, 0.0, None, BLK), (0.0, G['z_tob'], None, BLK), (G['z_tob'], G['z_ridge'], rnd(G['z_ridge'] - G['z_tob']) + ' (ASSUMED)', BLU)], -11.5, orient='v', fs=5.8, tick=0.4, char=0.5)
        chain(a, [(0, D / 2, rnd(D / 2) + ' to ridge', BLU), (D / 2, D, rnd(D / 2), BLU)], G['z_ridge'] + 1.6, fs=5.8, tick=0.4, char=0.5)
        scalebar(a, D + 10, -20.4, marks=(0, 4, 8, 16), h=0.6, fs=5.5)
        a.set_xlim(-18, D + 30); a.set_ylim(-23, 31.5)
        a.text(-17, 31.0, title, fontsize=8.5, weight='bold', va='top')
    profile((0.02, 0.075, 0.47, 0.37), 'PROFILE 1 - N-S through garage + suite (looking east)', True)
    profile((0.51, 0.075, 0.47, 0.37), 'PROFILE 2 - N-S through great room + walkout basement (looking east)', False)
    return ('A-10_section_A-A', fig)

def sheet_cover():
    fig = new_sheet('COVER - SHEET INDEX, COLOUR KEY AND ASSUMPTIONS APPLIED', 'A-00', 'Index sheet')
    ax = fig.add_axes((0.03, 0.08, 0.94, 0.9)); ax.axis('off'); ax.set_xlim(0, 100); ax.set_ylim(0, 100)
    ax.text(0, 97, 'CROWELL RESIDENCE - VISUAL ORTHOGRAPHIC VIEWS', fontsize=20, weight='bold')
    ax.text(0, 93, 'Generated from the 11/23/2026 permit set (Sheets 00-05) + documented assumptions for open architect RFIs A-01..A-20.  Not for construction; verify every blue value with the architect/engineer of record.', fontsize=9)
    idx = ['A-01 Basement plan (annotated)', 'A-02 First floor plan (annotated)', 'A-03 Second floor plan (annotated)', 'A-04 South elevation', 'A-05 West elevation',
           'A-06 North elevation', 'A-07 East elevation', 'A-08 Interior elevations - kitchen + great room', 'A-09 Interior elevations - bathrooms', 'A-10 Building section A-A + transverse profiles']
    ax.text(0, 88, 'SHEET INDEX', fontsize=11, weight='bold')
    for i, s in enumerate(idx): ax.text(0, 85 - i * 2.6, s, fontsize=9)
    ax.text(0, 56, 'FROM THE PERMIT SET (BLACK)', fontsize=11, weight='bold')
    blk = ["Basement Foundation -10'-10\" | Basement -10'-0\" | Garage/Grade -5'-0\" | First Floor 0'-0\" | Top of Blocks 13'-8\"  (Sheet 04)",
           "Clear inside ICF: garage 24'-1\" x 36'-0\", house 36'-1\" x 36'-0\"; ICF wall 13 1/4\" (8\" core + 2 x 2 5/8\" EPS)  (Sheet 03 view 4, Sheet 05)",
           f"Out-to-out {ftin(L)} x {ftin(D)}; south deck 37'-9\" x 12'-0\" with 5'-0\" stair; patios 30'-0\" x 8'-1\" and 12'-1\" x 46'-4\"",
           "Windows B, C, D, E, I, J and doors E01-E04, G01 per the Sheet 03 schedules (sizes, sills); 26 windows / 20 doors",
           "Footing 21\" x 7\"; 5\" radiant slabs; TJI 560 18\" @ 16\"; scissor/vaulted trusses @ 24\", R-49  (Sheets 02, 05)"]
    for i, s in enumerate(blk): ax.text(0, 53 - i * 2.6, '- ' + s, fontsize=8.5)
    ax.text(0, 38, 'ASSUMED (DARK BLUE) - see Assumptions_Log tab of the workbook', fontsize=11, weight='bold', color=BLU)
    blu = [f"A-01  Main roof 6:12, north cross gable 8:12, eave and rake overhangs 1'-6\", 12\" heel -> ridge {ftin(G['z_ridge'])}; cross-gable ridge level with main ridge",
           f"A-02  Stepped frost footings, 48\" cover: garage T/FTG {ftin(G['tof_garage'])}; walkout T/FTG {ftin(G['tof_walkout'])} (step {ftin(G['tof_mid'])}); garage/basement wall = 8\" ICF to 0'-0\"",
           f"A-03  Second floor FF {ftin(G['z_2f'])} (window sills on Sheet 04 less the 3'-0\" schedule sill); 8'-0\" flat ceiling; 4'-6\" knee walls; first-floor flat ceiling {ftin(ASSUME['clg_1f'])}; scissor ceiling 3:12",
           "A-04  Suite 24'-7 3/4\" = 24'-1\" + 6 3/4\" wall (east face over the garage/house wall); loft 21'-5 1/4\" out-to-out x 12'-2 1/2\"",
           "A-06  Grades as drawn on Sheet 04 (-5'-0\" south/west, -10'-0\" walkout north/east), transitions scaled from the vector linework",
           "A-09  Frame walls above Top of Blocks: 2x6 @ 16\" o.c.     A-12/A-13  Chase 6'-0\" x 1'-0\", top 18'-0\", flue cap 22'-0\"",
           "Interiors: 36\" base cabinets, 18\" backsplash, uppers to 84\"; 34\" vanities; fixture positions scaled from Sheet 03 linework"]
    for i, s in enumerate(blu): ax.text(0, 35 - i * 2.8, '- ' + s, fontsize=8.5, color=BLU)
    ax.text(0, 12, "Opening positions along each wall are taken from the Sheet 03 dimension strings where written and otherwise from the Sheet 03/04 vector linework (1/8\" = 1'-0\").", fontsize=8, color=GRY)
    return ('A-00_cover', fig)

def main(pdf=None):
    pdf = find_pdf(pdf); os.makedirs(OUT, exist_ok=True)
    sheets = [sheet_cover()] + sheet_plans(pdf) + [elev_south(), elev_west(), elev_north(), elev_east(), sheet_kitchen(), sheet_baths(), sheet_section()]
    with PdfPages(os.path.join(OUT, 'crowell_visual_views.pdf')) as pp:
        for name, fig in sheets:
            pp.savefig(fig, dpi=200)
            fig.savefig(os.path.join(OUT, f'{name}.png'), dpi=150)
            plt.close(fig)
    print(f'wrote {len(sheets)} sheets -> {OUT}')
    return [n for n, _ in sheets]

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else None)
