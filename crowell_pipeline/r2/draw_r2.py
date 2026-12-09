"""Drawing helpers for the Crowell r2 views: true-scale axes, title block, dimension
strings, datums, rendered windows and doors, hatches.  No project numbers live here."""
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon, Rectangle, Circle, FancyArrow
from crowell_model_r2 import rnd, ftin

BLK, BLU, GRY, LGRY, RED = '#000000', '#0b2a8a', '#7d7d7d', '#b9b9b9', '#a01818'
SHEET = (17.0, 11.0)
AREA = (0.35, 0.35, 14.35, 10.65)          # drawing area in inches (title block to the right)
LW = dict(cut=1.7, profile=1.25, obj=0.7, fine=0.35, beyond=0.5, dim=0.5)
FS = dict(dim=5.8, note=6.3, tag=6.3, title=9.5, room=7.0)
WB = dict(fc='white', ec='none', pad=0.6)
SCALE_NAME = {8: '1/8" = 1\'-0"', 4: '1/4" = 1\'-0"', 1: '1" = 1\'-0"', 16: '1/16" = 1\'-0"', 2: '1/2" = 1\'-0"'}

def new_sheet(num, title, scale_txt):
    fig = plt.figure(figsize=SHEET); fig.patch.set_facecolor('white')
    W, H = SHEET
    def rect(x, y, w, h, **k): fig.add_artist(Rectangle((x / W, y / H), w / W, h / H, transform=fig.transFigure, **k))
    def text(x, y, s, **k): return fig.text(x / W, y / H, s, **k)
    rect(0.2, 0.2, W - 0.4, H - 0.4, fc='none', ec=BLK, lw=1.8)
    x0 = 14.5; rect(x0, 0.2, W - 0.2 - x0, H - 0.4, fc='none', ec=BLK, lw=1.0)
    for y in (9.15, 7.2, 4.55, 2.95, 1.45): fig.add_artist(plt.Line2D([x0 / W, (W - 0.2) / W], [y / H, y / H], color=BLK, lw=0.6))
    cx = (x0 + W - 0.2) / 2
    text(cx, 10.25, 'CROWELL RESIDENCE', ha='center', fontsize=12.5, weight='bold')
    text(cx, 9.93, '27 Reilly Lane', ha='center', fontsize=8); text(cx, 9.72, 'Red Hook, Dutchess County, New York', ha='center', fontsize=7)
    text(cx, 9.36, 'address and project per Sheet 00', ha='center', fontsize=5.5, color=GRY)
    text(cx, 8.8, 'VISUAL VIEWS', ha='center', fontsize=11, weight='bold'); text(cx, 8.48, 'Revision r2', ha='center', fontsize=9)
    text(cx, 8.05, 'Redrawn from the permit set dated\n11/23/2026 (Sheets 00-05) and the\ntakeoff Assumptions_Log.', ha='center', va='top', fontsize=6.3, linespacing=1.4)
    text(x0 + 0.12, 6.95, 'COLOUR KEY', fontsize=6.5, weight='bold')
    rect(x0 + 0.14, 6.52, 0.28, 0.16, fc=BLK, ec=BLK); text(x0 + 0.52, 6.55, 'Black: from the permit set', fontsize=6.3)
    rect(x0 + 0.14, 6.17, 0.28, 0.16, fc=BLU, ec=BLU); text(x0 + 0.52, 6.2, 'Dark blue: assumed, pending RFI\n(ID in the Assumptions_Log)', fontsize=6.3, color=BLU, va='center')
    rect(x0 + 0.14, 5.68, 0.28, 0.16, fc=LGRY, ec=LGRY); text(x0 + 0.52, 5.71, 'Grey: permit linework underlay\nor elements beyond', fontsize=6.3, color=GRY, va='center')
    text(x0 + 0.12, 5.12, 'Siding lines, shingle courses, glass tint,\nshadows and colour are illustrative.\nSee sheet A-00.', fontsize=5.8, va='center', linespacing=1.35)
    text(cx, 4.2, 'NOT FOR CONSTRUCTION', ha='center', fontsize=8.5, weight='bold', color=RED)
    text(cx, 3.7, 'Presentation views only. The permit set\ngoverns. Blue values must be confirmed\nby the architect before use.', ha='center', va='center', fontsize=6, linespacing=1.4)
    text(x0 + 0.12, 2.68, 'SCALE', fontsize=5.5, color=GRY); text(x0 + 0.12, 2.38, scale_txt, fontsize=8, weight='bold')
    text(x0 + 0.12, 2.1, 'when printed at 17 x 11 in, 100%', fontsize=5.5, color=GRY)
    text(x0 + 0.12, 1.78, 'DATE  12/09/2026', fontsize=6.3)
    text(x0 + 0.12, 1.2, 'SHEET', fontsize=5.5, color=GRY); text(cx, 0.68, num, ha='center', va='center', fontsize=26, weight='bold')
    text(x0 + 0.12, 0.3, title, fontsize=6.6, weight='bold')
    fig._num = num
    return fig

def axs(fig, xlim, ylim, fpi, cx=None, cy=None):
    """axes drawn at an exact scale: fpi feet per printed inch"""
    w = (xlim[1] - xlim[0]) / fpi; h = (ylim[1] - ylim[0]) / fpi
    cx = (AREA[0] + AREA[2]) / 2 if cx is None else cx; cy = (AREA[1] + AREA[3]) / 2 if cy is None else cy
    assert cx - w / 2 >= AREA[0] - 0.01 and cx + w / 2 <= AREA[2] + 0.01 and cy - h / 2 >= AREA[1] - 0.01 and cy + h / 2 <= AREA[3] + 0.01, \
        f'{fig._num}: view {w:.2f} x {h:.2f} in at ({cx:.2f},{cy:.2f}) leaves the drawing area'
    ax = fig.add_axes([(cx - w / 2) / SHEET[0], (cy - h / 2) / SHEET[1], w / SHEET[0], h / SHEET[1]])
    ax.set_xlim(*xlim); ax.set_ylim(*ylim); ax.axis('off'); ax._fpi = fpi
    return ax

def chain(ax, segs, pos, orient='h', fs=None, label=None, flip=False):
    """dimension string.  segs = [(a, b, text or None, colour)].  Text that does not fit
    its segment is staggered on the far side of the line."""
    fs = fs or FS['dim']; f = ax._fpi; tick = 0.05 * f; sl = tick * 0.6; char = 0.52 * fs / 72 * f; k = 0
    sgn = -1 if flip else 1
    for a, b, text, c in segs:
        text = text or rnd(b - a)
        if orient == 'h': ax.plot([a, b], [pos, pos], color=c, lw=LW['dim'], zorder=30)
        else: ax.plot([pos, pos], [a, b], color=c, lw=LW['dim'], zorder=30)
        fits = (b - a) >= (len(text) + 1) * char
        if not fits: k += 1
        o = sgn * (0.8 * tick if fits else -(1.2 * tick + 2.6 * tick * ((k + 1) % 2)))
        up = o > 0
        if orient == 'h':
            ax.text((a + b) / 2, pos + o, text, ha='center', va='bottom' if up else 'top', fontsize=fs, color=c, zorder=41, bbox=WB)
        else:
            ax.text(pos - o, (a + b) / 2, text, ha='right' if up else 'left', va='center', rotation=90, fontsize=fs, color=c, zorder=41, bbox=WB)
    for e in sorted({s[0] for s in segs} | {s[1] for s in segs}):
        if orient == 'h':
            ax.plot([e, e], [pos - tick, pos + tick], color=BLK, lw=LW['dim'], zorder=30); ax.plot([e - sl, e + sl], [pos - sl, pos + sl], color=BLK, lw=1.0, zorder=30)
        else:
            ax.plot([pos - tick, pos + tick], [e, e], color=BLK, lw=LW['dim'], zorder=30); ax.plot([pos - sl, pos + sl], [e - sl, e + sl], color=BLK, lw=1.0, zorder=30)
    if label:
        a0 = min(s[0] for s in segs)
        if orient == 'h': ax.text(a0 - 2.2 * tick, pos, label, ha='right', va='center', fontsize=fs, color=GRY, zorder=41)
        else: ax.text(pos, a0 - 2.2 * tick, label, ha='center', va='top', rotation=90, fontsize=fs, color=GRY, zorder=41)

def datum(ax, x0, x1, z, name, c=BLK, right=True):
    f = ax._fpi; r = 0.07 * f
    ax.plot([x0, x1], [z, z], color=c, lw=0.45, ls=(0, (9, 3, 2, 3)), zorder=28)
    xc = x1 + r if right else x0 - r
    ax.add_patch(Circle((xc, z), r, fc='white', ec=c, lw=0.7, zorder=29))
    ax.add_patch(Polygon([(xc - r, z), (xc, z), (xc, z + r)], closed=True, fc=c, ec='none', zorder=29.5))
    ax.add_patch(Polygon([(xc + r, z), (xc, z), (xc, z - r)], closed=True, fc=c, ec='none', zorder=29.5))
    ax.text(xc + (1.6 * r if right else -1.6 * r), z, name, ha='left' if right else 'right', va='center', fontsize=FS['tag'], color=c, zorder=41)

def title(ax, x, y, num, name, scale):
    f = ax._fpi; r = 0.17 * f
    ax.add_patch(Circle((x, y), r, fc='white', ec=BLK, lw=1.0, zorder=40))
    ax.text(x, y, str(num), ha='center', va='center', fontsize=9, weight='bold', zorder=41)
    ax.plot([x + r, x + r + 2.6 * f], [y, y], color=BLK, lw=1.0, zorder=40)
    ax.text(x + r + 0.08 * f, y + 0.03 * f, name, ha='left', va='bottom', fontsize=FS['title'], weight='bold', zorder=41)
    ax.text(x + r + 0.08 * f, y - 0.04 * f, scale, ha='left', va='top', fontsize=6.3, zorder=41)

def scalebar(ax, x, y, unit=4.0, n=4):
    f = ax._fpi; h = 0.045 * f
    for i in range(n):
        ax.add_patch(Rectangle((x + i * unit, y), unit, h, fc=BLK if i % 2 == 0 else 'white', ec=BLK, lw=0.6, zorder=40))
        ax.text(x + i * unit, y - 0.03 * f, f"{int(i * unit)}'", ha='center', va='top', fontsize=5.5, zorder=41)
    ax.text(x + n * unit, y - 0.03 * f, f"{int(n * unit)}'", ha='center', va='top', fontsize=5.5, zorder=41)

def north(ax, x, y):
    f = ax._fpi; r = 0.28 * f
    ax.add_patch(Circle((x, y), r, fc='white', ec=BLK, lw=0.9, zorder=40))
    ax.add_patch(Polygon([(x, y + r), (x - 0.38 * r, y - 0.75 * r), (x, y - 0.4 * r)], closed=True, fc=BLK, ec=BLK, zorder=41))
    ax.add_patch(Polygon([(x, y + r), (x + 0.38 * r, y - 0.75 * r), (x, y - 0.4 * r)], closed=True, fc='white', ec=BLK, lw=0.6, zorder=41))
    ax.text(x, y + 1.25 * r, 'N', ha='center', va='bottom', fontsize=9, weight='bold', zorder=41)
    ax.text(x, y - 1.25 * r, 'PLAN NORTH (S-01)', ha='center', va='top', fontsize=5.3, zorder=41)

def note(ax, x, y, s, c=BLK, ha='left', va='center', fs=None, to=None, **k):
    """short note; optional leader to a point"""
    if to is not None:
        ax.plot([x, to[0]], [y, to[1]], color=c, lw=0.4, zorder=39)
        ax.add_patch(Circle(to, 0.012 * ax._fpi, fc=c, ec=c, zorder=39))
    return ax.text(x, y, s, ha=ha, va=va, fontsize=fs or FS['note'], color=c, zorder=41, bbox=WB, **k)

# ---------------------------------------------------------------- rendered elevation pieces (tint and shade are illustrative)
GLASS, GLASS_D = '#c3d5df', '#93aebd'

def window(ax, u0, z0, w, h, cols=1, mark=None, z=6, beyond=False):
    ec = GRY if beyond else BLK
    ax.add_patch(Rectangle((u0 - 0.17, z0 - 0.12), w + 0.34, h + 0.29, fc='white', ec=ec, lw=LW['obj'], zorder=z))      # casing
    ax.add_patch(Rectangle((u0, z0), w, h, fc='white', ec=ec, lw=LW['obj'], zorder=z))
    cw = w / cols
    for i in range(cols):
        for j in range(2):                                    # double hung: two sashes per unit (S-03 schedule)
            gx, gz, gw, gh = u0 + i * cw + 0.13, z0 + j * h / 2 + 0.13, cw - 0.26, h / 2 - 0.26
            ax.add_patch(Rectangle((gx, gz), gw, gh, fc='#e6edf1' if beyond else GLASS, ec=ec, lw=LW['fine'], zorder=z + 0.1))
            ax.add_patch(Polygon([(gx, gz + gh), (gx + gw, gz + gh), (gx + gw, gz + gh - 0.22), (gx + 0.22, gz + gh - 0.22), (gx + 0.22, gz), (gx, gz)],
                                 closed=True, fc='#d3dde3' if beyond else GLASS_D, ec='none', zorder=z + 0.2))                                  # recess shade
    if mark and not beyond:
        ax.text(u0 + w / 2, z0 + h / 2, mark, ha='center', va='center', fontsize=5.5, zorder=z + 1,
                bbox=dict(boxstyle='circle,pad=0.12', fc='white', ec=BLK, lw=0.4))

def door(ax, u0, z0, w, h, mark, kind, z=6):
    ax.add_patch(Rectangle((u0 - 0.17, z0), w + 0.34, h + 0.17, fc='white', ec=BLK, lw=LW['obj'], zorder=z))
    ax.add_patch(Rectangle((u0, z0), w, h, fc='#f4f2ee', ec=BLK, lw=LW['obj'], zorder=z))
    if kind == 'garage':                                      # section lines illustrative
        for i in range(1, 5): ax.plot([u0, u0 + w], [z0 + h * i / 5] * 2, color=GRY, lw=LW['fine'], zorder=z + 0.1)
    elif kind == 'fold':                                      # S-03: 3-panel glass folding door
        for i in range(3):
            ax.add_patch(Rectangle((u0 + i * w / 3 + 0.2, z0 + 0.25), w / 3 - 0.4, h - 0.5, fc=GLASS, ec=BLK, lw=LW['fine'], zorder=z + 0.1))
    elif kind == 'halflite':                                  # S-03: translucent half lite
        ax.add_patch(Rectangle((u0 + 0.4, z0 + h / 2), w - 0.8, h / 2 - 0.45, fc='#dfe7ea', ec=BLK, lw=LW['fine'], zorder=z + 0.1))
    ax.text(u0 + w / 2, z0 + (0.3 if kind == 'halflite' else 0.5) * h, mark, ha='center', va='center', fontsize=5.5, zorder=z + 1,
            bbox=dict(boxstyle='round,pad=0.15', fc='white', ec=BLK, lw=0.4))

def lines_in(ax, poly, step, color, lw, z, vertical=False):
    """clipped parallel lines inside a polygon (siding / shingle courses, illustrative)"""
    p = Polygon(poly, closed=True, fc='none', ec='none'); ax.add_patch(p)
    us = [q[0] for q in poly]; zs = [q[1] for q in poly]
    rng = np.arange(min(us) + step, max(us), step) if vertical else np.arange(min(zs) + step, max(zs), step)
    for v in rng:
        ln, = ax.plot([v, v] if vertical else [min(us), max(us)], [min(zs), max(zs)] if vertical else [v, v], color=color, lw=lw, zorder=z)
        ln.set_clip_path(p)

def earth(ax, pts, zbot):
    us = [p[0] for p in pts]
    ax.add_patch(Polygon(pts + [(us[-1], zbot), (us[0], zbot)], closed=True, fc='#ece7dc', ec='none', zorder=8, alpha=0.82))
    ax.add_patch(Polygon(pts + [(us[-1], zbot), (us[0], zbot)], closed=True, fc='none', ec='#b3a98f', lw=0, hatch='...', zorder=8.1, alpha=0.5))
    ax.plot(us, [p[1] for p in pts], color=BLK, lw=2.2, zorder=9, solid_capstyle='round')

def collisions(fig):
    """pairs of overlapping text boxes and text outside the sheet border (for verify_r2)"""
    fig.canvas.draw(); r = fig.canvas.get_renderer(); out = []; boxes = []
    W, H = fig.bbox.width, fig.bbox.height
    for t in fig.findobj(matplotlib.text.Text):
        s = t.get_text().strip()
        if not s or not t.get_visible(): continue
        b = t.get_window_extent(r)
        if b.width < 1: continue
        if b.x0 < 0.2 / 17 * W or b.x1 > W * (1 - 0.2 / 17) or b.y0 < 0.2 / 11 * H or b.y1 > H * (1 - 0.2 / 11): out.append(('OUTSIDE', s[:40], ''))
        boxes.append((b, s))
    for i in range(len(boxes)):
        for j in range(i + 1, len(boxes)):
            a, b = boxes[i][0], boxes[j][0]
            ox = min(a.x1, b.x1) - max(a.x0, b.x0); oy = min(a.y1, b.y1) - max(a.y0, b.y0)
            if ox > 2 and oy > 2: out.append(('OVERLAP', boxes[i][1][:40].replace('\n', ' '), boxes[j][1][:40].replace('\n', ' ')))
    return out
