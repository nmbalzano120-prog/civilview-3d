"""Draws a golden faithful model as an engineer-style drawing sheet (vector PDF with a text layer).

Only what the model holds is written on the sheet: each dimension string's labels as written, and each
callout's text, placed by the model's layout in layouts.py. Flags are the reader's notes, not the drawing's,
so they are not drawn. Coordinates are feet in each view's own frame (u right, v up), as in src/faithful/ir.ts.

Variations (the model never changes, only how it is drawn):
  clean  the view at its stated scale (or fitted when the model states none)
  nts    sizes off on purpose: u warped, v exaggerated; the scale reads NOT TO SCALE
  rot3   the whole sheet turned 3 degrees, text layer kept
"""
import math, random
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas as rl_canvas

FONT, FONT_B = 'DejaVuSans', 'DejaVuSans-Bold'
pdfmetrics.registerFont(TTFont(FONT, '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont(FONT_B, '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'))

IN = 72.0
SHEETS = {'B': (17 * IN, 11 * IN), 'D': (34 * IN, 22 * IN)}  # ANSI B and D, landscape
MARGIN, BIND = 0.5 * IN, 1.0 * IN
TB_W, TB_H = 6.5 * IN, 1.5 * IN

# ---------------------------------------------------------------- geometry

def arc_points(a, m, b, n=40):
    """Points on the circular arc from a through m to b (excluding a, including b)."""
    ax, ay = a; mx, my = m; bx, by = b
    d = 2 * (ax * (my - by) + mx * (by - ay) + bx * (ay - my))
    if abs(d) < 1e-12:
        return [b]
    ux = ((ax * ax + ay * ay) * (my - by) + (mx * mx + my * my) * (by - ay) + (bx * bx + by * by) * (ay - my)) / d
    uy = ((ax * ax + ay * ay) * (bx - mx) + (mx * mx + my * my) * (ax - bx) + (bx * bx + by * by) * (mx - ax)) / d
    r = math.hypot(ax - ux, ay - uy)
    t0, tm, t1 = (math.atan2(p[1] - uy, p[0] - ux) for p in (a, m, b))
    # go from t0 to t1 in the direction that passes tm
    def ccw_span(s, e):
        return (e - s) % (2 * math.pi)
    if ccw_span(t0, tm) <= ccw_span(t0, t1):
        span = ccw_span(t0, t1)
    else:
        span = -ccw_span(t1, t0)
    return [(ux + r * math.cos(t0 + span * k / n), uy + r * math.sin(t0 + span * k / n)) for k in range(1, n + 1)]

def tessellate(path, closed):
    pts = []
    n = len(path)
    for i, vx in enumerate(path):
        a = tuple(vx['at'])
        if i == 0:
            pts.append(a)
        if i == n - 1 and not closed:
            break
        b = tuple(path[(i + 1) % n]['at'])
        if vx.get('arcMid'):
            pts.extend(arc_points(a, tuple(vx['arcMid']), b))
        elif not (closed and i == n - 1):
            pts.append(b)
    return pts

def element_points(e):
    if e.get('outline'):
        return tessellate(e['outline'], True)
    b = e['band']  # plan band: draw its face path and the offset line as a closed strip
    face = tessellate(b['path'], False)
    sgn = 1 if b['side'] == 'left' else -1
    def off(pts, d):
        out = []
        for i, p in enumerate(pts):
            q = pts[min(i + 1, len(pts) - 1)] if i < len(pts) - 1 else p
            r = pts[i - 1] if i > 0 else p
            dx, dy = (q[0] - r[0]), (q[1] - r[1])
            L = math.hypot(dx, dy) or 1
            out.append((p[0] - sgn * dy / L * d, p[1] + sgn * dx / L * d))
        return out
    o = b.get('offset', 0)
    return off(face, o) + list(reversed(off(face, o + b['width'])))

# ---------------------------------------------------------------- scale text

def parse_scale(s):
    """Paper inches per foot for a written scale like 3/16" = 1'-0" or 1" = 10'. None if not a scale."""
    if not s or 'NOT TO SCALE' in s.upper() or '=' not in s:
        return None
    left, right = (x.strip() for x in s.split('='))
    def frac(t):
        t = t.replace('"', '').strip()
        whole = 0.0
        if ' ' in t:
            w, t = t.split(' ', 1); whole = float(w)
        if '/' in t:
            n, d = t.split('/'); return whole + float(n) / float(d)
        return whole + float(t)
    try:
        paper_in = frac(left)
        r = right.replace('"', '')
        ft, _, inch = r.partition("'")
        feet = float(ft) + (float(inch.strip('-').strip()) / 12 if inch.strip('-').strip() else 0)
        return paper_in / feet
    except ValueError:
        return None

# ---------------------------------------------------------------- the frame a view is drawn in

class Frame:
    """Model (u, v) -> paper points, through the variation's warp."""

    def __init__(self, ext, s, center, warp=None):
        self.s, self.cx, self.cy = s, *center
        self.u0, self.v0, self.u1, self.v1 = ext
        self.warp = warp

    def W(self, u, v):
        if not self.warp:
            return u, v
        return self.warp(u, v)

    def __call__(self, p):
        u, v = self.W(*p)
        mu, mv = self.W((self.u0 + self.u1) / 2, (self.v0 + self.v1) / 2)
        return self.cx + self.s * (u - mu), self.cy + self.s * (v - mv)

    def X(self, u):
        return self((u, (self.v0 + self.v1) / 2))[0]

    def Y(self, v):
        return self(((self.u0 + self.u1) / 2, v))[1]

def nts_warp(ext, vexag):
    u0, _, u1, _ = ext
    W = max(u1 - u0, 1e-6)
    A = 0.28 * W / (2 * math.pi)       # local stretch between about 0.72 and 1.28: sizes visibly off
    return lambda u, v: (u + A * math.sin(2 * math.pi * (u - u0) / W + 0.6), v * vexag)

# ---------------------------------------------------------------- drawing primitives

class Pen:
    def __init__(self, c, size):
        self.c, self.ts = c, size  # base text size (pt)

    def poly(self, pts, closed=False, lw=0.6, gray=0.0, dash=None):
        c = self.c
        if len(pts) < 2:
            return
        p = c.beginPath(); p.moveTo(*pts[0])
        for q in pts[1:]:
            p.lineTo(*q)
        if closed:
            p.close()
        c.saveState(); c.setLineWidth(lw); c.setStrokeGray(gray)
        if dash:
            c.setDash(*dash) if isinstance(dash[0], (list, tuple)) else c.setDash(dash)
        c.setLineJoin(1); c.setLineCap(1 if not dash else 0)
        c.drawPath(p, stroke=1, fill=0); c.restoreState()

    def line(self, a, b, **kw):
        self.poly([a, b], **kw)

    def text_w(self, t, size=None, bold=False):
        return pdfmetrics.stringWidth(t, FONT_B if bold else FONT, size or self.ts)

    def text(self, t, x, y, align='l', size=None, bold=False, knock=True, angle=0):
        """Writes t with its baseline at y; a white knock-out box keeps lines from running through it."""
        c, size = self.c, size or self.ts
        w = self.text_w(t, size, bold)
        x0 = x if align == 'l' else x - w if align == 'r' else x - w / 2
        c.saveState()
        if angle:
            c.translate(x, y); c.rotate(angle); c.translate(-x, -y)
        if knock:
            c.setFillGray(1); c.rect(x0 - 1, y - 0.28 * size, w + 2, 1.22 * size, stroke=0, fill=1)
        c.setFillGray(0); c.setFont(FONT_B if bold else FONT, size)
        c.drawString(x0, y, t)
        c.restoreState()
        return (x0, y - 0.25 * size, x0 + w, y + 0.85 * size)

    def tick(self, x, y, lw=0.9):
        k = 0.32 * self.ts
        self.line((x - k, y - k), (x + k, y + k), lw=lw)

    def arrow(self, a, b, lw=0.5, head=None):
        """Leader from a to b with a filled arrowhead at b."""
        self.line(a, b, lw=lw)
        h = head or 0.75 * self.ts
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy) or 1
        ux, uy = dx / L, dy / L
        p1 = (b[0] - h * ux + 0.3 * h * uy, b[1] - h * uy - 0.3 * h * ux)
        p2 = (b[0] - h * ux - 0.3 * h * uy, b[1] - h * uy + 0.3 * h * ux)
        c = self.c; p = c.beginPath(); p.moveTo(*b); p.lineTo(*p1); p.lineTo(*p2); p.close()
        c.saveState(); c.setFillGray(0); c.drawPath(p, stroke=0, fill=1); c.restoreState()

    def dot(self, x, y, r, gray=0.0):
        c = self.c; c.saveState(); c.setFillGray(gray); c.circle(x, y, r, stroke=0, fill=1); c.restoreState()

# ---------------------------------------------------------------- hatching by material and phase

def _bbox(pts):
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)

def _lines(pen, bb, angle, spacing, lw, gray, dash=None):
    x0, y0, x1, y1 = bb
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    R = math.hypot(x1 - x0, y1 - y0) / 2 + spacing
    a = math.radians(angle); dx, dy = math.cos(a), math.sin(a); nx, ny = -dy, dx
    k = -R
    while k <= R:
        px, py = cx + nx * k, cy + ny * k
        pen.line((px - dx * R, py - dy * R), (px + dx * R, py + dy * R), lw=lw, gray=gray, dash=dash)
        k += spacing

def hatch(pen, pts, material, phase, seed):
    c = pen.c
    bb = _bbox(pts)
    rnd = random.Random(seed)
    area = (bb[2] - bb[0]) * (bb[3] - bb[1])
    g = 0.45 if phase == 'existing' else 0.0
    p = c.beginPath(); p.moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    p.close()
    c.saveState(); c.clipPath(p, stroke=0, fill=0)
    if material in ('concrete', 'concreteNew', 'repairMortar'):
        for _ in range(int(area / 14)):
            x, y = rnd.uniform(bb[0], bb[2]), rnd.uniform(bb[1], bb[3])
            pen.dot(x, y, 0.32, gray=g)
        for _ in range(int(area / 90)):
            x, y, r, t = rnd.uniform(bb[0], bb[2]), rnd.uniform(bb[1], bb[3]), rnd.uniform(1.0, 1.8), rnd.uniform(0, 6.3)
            pen.poly([(x + r * math.cos(t + k * 2.09), y + r * math.sin(t + k * 2.09)) for k in range(3)], closed=True, lw=0.3, gray=g)
    elif material == 'steel':
        c.setFillGray(0.55 if phase == 'existing' else 0.15); c.rect(bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1], stroke=0, fill=1)
    elif material == 'asphalt':
        c.setFillGray(0.22); c.rect(bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1], stroke=0, fill=1)
    elif material == 'binder':
        c.setFillGray(0.55); c.rect(bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1], stroke=0, fill=1)
    elif material == 'base':
        _lines(pen, bb, 45, 2.2, 0.35, g)
        _lines(pen, bb, 135, 2.2, 0.35, g)
    elif material in ('subbase', 'stone', 'stoneFill'):
        big = material == 'stoneFill'
        n = int(area / (40 if big else 9))
        for _ in range(n):
            x, y = rnd.uniform(bb[0], bb[2]), rnd.uniform(bb[1], bb[3])
            r = rnd.uniform(2.2, 4.2) if big else rnd.uniform(0.5, 1.1)
            k = rnd.randint(5, 7)
            t0 = rnd.uniform(0, 6.3)
            pen.poly([(x + r * rnd.uniform(0.7, 1.1) * math.cos(t0 + j * 6.283 / k), y + r * rnd.uniform(0.7, 1.1) * math.sin(t0 + j * 6.283 / k)) for j in range(k)],
                     closed=True, lw=0.35, gray=g)
    elif material in ('bedding', 'base'):
        for _ in range(int(area / 5)):
            pen.dot(rnd.uniform(bb[0], bb[2]), rnd.uniform(bb[1], bb[3]), 0.3, gray=g)
    elif material.startswith('earth'):
        _lines(pen, bb, 45, 5, 0.3, g)
    else:
        _lines(pen, bb, 45, 3.5, 0.35, g)
    if phase == 'remove':
        _lines(pen, bb, 45, 6, 0.4, 0.0)
        _lines(pen, bb, 135, 6, 0.4, 0.0)
    c.restoreState()

def outline_style(phase):
    return {'existing': dict(lw=0.6, gray=0.35), 'remove': dict(lw=0.8, gray=0.0, dash=(4, 2)),
            'temporary': dict(lw=0.9, gray=0.0, dash=(6, 2, 1.5, 2)), 'new': dict(lw=1.2, gray=0.0)}[phase]

# ---------------------------------------------------------------- one-dimensional label spreading

def spread(items, gap):
    """items: (desired centre, size). Returns centres with no overlaps, each cluster centred on its wishes."""
    order = sorted(range(len(items)), key=lambda i: items[i][0])
    clusters = []  # [indices, start]
    for i in order:
        clusters.append([[i], items[i][0] - items[i][1] / 2])
        while len(clusters) > 1:
            a, b = clusters[-2], clusters[-1]
            a_end = a[1] + sum(items[j][1] for j in a[0]) + gap * (len(a[0]) - 1)
            if a_end + gap <= b[1]:
                break
            idx = a[0] + b[0]
            total = sum(items[j][1] for j in idx) + gap * (len(idx) - 1)
            want = sum(items[j][0] for j in idx) / len(idx)
            clusters[-2:] = [[idx, want - total / 2]]
    out = [0.0] * len(items)
    for idx, start in clusters:
        x = start
        for j in idx:
            out[j] = x + items[j][1] / 2
            x += items[j][1] + gap
    return out

# ---------------------------------------------------------------- dimension strings

def draw_dimension(pen, F, d, centroid, texts):
    """d: a dimension string; texts: what to write per segment (normally its labels)."""
    ts = pen.ts
    pts = [F(p) for p in d['points']]
    axis = d['axis']
    gap, over = 0.25 * ts, 0.45 * ts
    if axis in ('u', 'v'):
        i_ax = 0 if axis == 'u' else 1            # along
        j_ax = 1 - i_ax                          # across
        across = [p[j_ax] for p in pts]
        if d.get('line') is not None:
            L = F.Y(d['line']) if axis == 'u' else F.X(d['line'])
        else:
            far = min(across) - 2.2 * ts if (sum(across) / len(across)) <= centroid[j_ax] else max(across) + 2.2 * ts
            L = far
        out_dir = 1 if L >= sum(across) / len(across) else -1
        def P(along, acr):
            return (along, acr) if axis == 'u' else (acr, along)
        alongs = [p[i_ax] for p in pts]
        def ext(a, from_acr, to_acr):
            s = 1 if to_acr >= from_acr else -1
            if abs(to_acr - from_acr) > gap:
                pen.line(P(a, from_acr + s * gap), P(a, to_acr + s * over), lw=0.35)
        for p in pts:
            ext(p[i_ax], p[j_ax], L)
        pen.line(P(min(alongs), L), P(max(alongs), L), lw=0.45)
        for a in alongs:
            pen.tick(*P(a, L))
        # segment labels
        sizes = [(pen.text_w(t) + 0.6 * ts) if axis == 'u' else 1.25 * ts for t in texts]
        mids = [(alongs[i] + alongs[i + 1]) / 2 for i in range(len(texts))]
        placed = spread(list(zip(mids, sizes)), 0.15 * ts)
        if axis == 'u':
            base = L + 0.35 * ts if out_dir > 0 else L - 1.05 * ts
            far_edge = base + 1.0 * ts if out_dir > 0 else base - 0.3 * ts
            for t, m, x in zip(texts, mids, placed):
                if abs(x - m) > 0.5 * ts:
                    lead_y = base + 0.15 * ts if out_dir > 0 else base + 0.75 * ts
                    pen.line((m, L), (x, lead_y), lw=0.3)
                pen.text(t, x, base, 'c')
        else:
            widths = [pen.text_w(t) for t in texts]
            xoff = 0.5 * ts
            far_edge = L + out_dir * (xoff + max(widths) + 0.3 * ts)
            for t, m, y in zip(texts, mids, placed):
                if abs(y - m) > 0.5 * ts:
                    pen.line((L, m), (L + out_dir * xoff * 0.8, y), lw=0.3)
                pen.text(t, L + out_dir * xoff, y - 0.33 * ts, 'l' if out_dir > 0 else 'r')
        if d.get('overall'):
            L2 = far_edge + out_dir * 0.9 * ts
            for a in (min(alongs), max(alongs)):
                p0 = pts[alongs.index(a)]
                ext(a, L + out_dir * gap * 0, L2)
            pen.line(P(min(alongs), L2), P(max(alongs), L2), lw=0.45)
            for a in (min(alongs), max(alongs)):
                pen.tick(*P(a, L2))
            t = d['overall']['label']
            mid = (min(alongs) + max(alongs)) / 2
            if axis == 'u':
                pen.text(t, mid, L2 + 0.35 * ts if out_dir > 0 else L2 - 1.05 * ts, 'c')
            else:
                pen.text(t, L2 + out_dir * 0.5 * ts, mid - 0.33 * ts, 'l' if out_dir > 0 else 'r')
    elif axis == 'aligned':
        for i, t in enumerate(texts):
            a, b = pts[i], pts[i + 1]
            dx, dy = b[0] - a[0], b[1] - a[1]
            Ln = math.hypot(dx, dy) or 1
            nx, ny = -dy / Ln, dx / Ln
            off = (d.get('line') or 1.0) * F.s
            a2, b2 = (a[0] + nx * off, a[1] + ny * off), (b[0] + nx * off, b[1] + ny * off)
            pen.line(a, a2, lw=0.35); pen.line(b, b2, lw=0.35); pen.line(a2, b2, lw=0.45)
            pen.tick(*a2); pen.tick(*b2)
            ang = math.degrees(math.atan2(dy, dx))
            if ang > 90 or ang < -90:
                ang += 180
            m = ((a2[0] + b2[0]) / 2 + nx * 0.4 * ts, (a2[1] + b2[1]) / 2 + ny * 0.4 * ts)
            pen.text(t, m[0], m[1], 'c', angle=ang)
    elif axis == 'radius':
        c0, p = pts[0], pts[1]
        pen.arrow(c0, p)
        pen.text(texts[0], (c0[0] + p[0]) / 2, (c0[1] + p[1]) / 2 + 0.3 * ts, 'c')

# ---------------------------------------------------------------- annotations, bars, levels

def draw_annotation(pen, F, a):
    pts = [F(p) for p in tessellate(a['path'], False)]
    k = a['kind']
    if k == 'groundLine':
        pen.poly(pts, lw=0.9)
        for i in range(len(pts) - 1):  # earth ticks on the low side
            (x0, y0), (x1, y1) = pts[i], pts[i + 1]
            L = math.hypot(x1 - x0, y1 - y0)
            if L < 1:
                continue
            ux, uy = (x1 - x0) / L, (y1 - y0) / L
            nx, ny = (uy, -ux) if -ux < 0 or (ux == 0 and uy > 0) else (-uy, ux)
            if ny > 0:
                nx, ny = -nx, -ny
            t = 3.0
            while t < L - 2:
                bx, by = x0 + ux * t, y0 + uy * t
                pen.line((bx, by), (bx + 4 * (nx - ux * 0.7), by + 4 * (ny - uy * 0.7)), lw=0.35)
                t += 5.0
    elif k == 'centerline':
        pen.poly(pts, lw=0.45, dash=(12, 3, 2, 3))
    elif k == 'limit':
        pen.poly(pts, lw=0.7, dash=(5, 2.5))
    elif k == 'sawCut':
        pen.poly(pts, lw=1.6)
    elif k == 'constructionJoint':
        pen.poly(pts, lw=0.8, dash=(3, 2))
    elif k == 'waterstop':
        pen.poly(pts, lw=2.2, gray=0.25)
    elif k == 'edge':
        pen.poly(pts, lw=0.8)
    else:
        pen.poly(pts, lw=0.5)

def draw_bar(pen, F, b):
    g = 0.45 if b.get('phase') == 'existing' else 0.0
    pts = [F(p) for p in b['points']]
    if b.get('endOn') or len(pts) == 1:
        for p in pts:
            pen.dot(*p, 1.7, gray=g)
    else:
        pen.poly(pts, lw=1.6, gray=g)

def draw_level(pen, F, lv):
    x, y = F(lv['at'])
    h = 0.7 * pen.ts
    c = pen.c; p = c.beginPath(); p.moveTo(x, y); p.lineTo(x - h * 0.6, y + h); p.lineTo(x + h * 0.6, y + h); p.close()
    c.saveState(); c.setLineWidth(0.5); c.drawPath(p, stroke=1, fill=0); c.restoreState()
    pen.text(lv['label'], x + h, y + 1.2 * h, 'l')

# ---------------------------------------------------------------- callouts

def draw_callout(pen, F, h, wrap=30):
    """h: {'text', 'txt': (u, v) where the text goes, 'at': (u, v) leader target or None, 'align', 'arrow'}."""
    ts = pen.ts
    lines = wrap_text(h['text'], h.get('wrap', wrap))
    x, y = F(h['txt'])
    align = h.get('align', 'l')
    boxes = []
    for i, ln in enumerate(lines):
        boxes.append(pen.text(ln, x, y - i * 1.2 * ts, align))
    if h.get('at'):
        tx, ty = F(h['at'])
        x0 = min(b[0] for b in boxes); x1 = max(b[2] for b in boxes)
        y0 = min(b[1] for b in boxes); y1 = max(b[3] for b in boxes)
        if tx < x0:
            start = (x0 - 0.15 * ts, y + 0.3 * ts)
        elif tx > x1:
            start = (x1 + 0.15 * ts, y + 0.3 * ts)
        elif ty < y0:
            start = ((x0 + x1) / 2, y0 - 0.1 * ts)
        else:
            start = ((x0 + x1) / 2, y1 + 0.1 * ts)
        if h.get('dot'):
            pen.line(start, (tx, ty), lw=0.45); pen.dot(tx, ty, 1.3)
        else:
            pen.arrow(start, (tx, ty), lw=0.45)
    if h.get('arrow'):
        a, b = h['arrow']
        pen.arrow(F(a), F(b), lw=0.6)

def wrap_text(t, n):
    words, lines, cur = t.split(' '), [], ''
    for w in words:
        if cur and len(cur) + 1 + len(w) > n:
            lines.append(cur); cur = w
        else:
            cur = f'{cur} {w}' if cur else w
    if cur:
        lines.append(cur)
    return lines

# ---------------------------------------------------------------- callouts the dimension strings already write

def written_by_dims(callout, dims):
    texts = set()
    for d in dims:
        if d['id'] in callout['ids']:
            texts.update(d['labels']); texts.add(' '.join(d['labels']))
            if d.get('overall'):
                texts.add(d['overall']['label'])
    return callout['text'] in texts

# ---------------------------------------------------------------- the sheet

def view_extent(view, hints):
    pts = []
    for e in view.get('elements', []):
        pts += element_points(e)
    for a in view.get('annotations', []):
        pts += tessellate(a['path'], False)
    for b in view.get('bars', []):
        pts += [tuple(p) for p in b['points']]
    for d in view.get('dimensions', []):
        pts += [tuple(p) for p in d['points']]
        if d.get('line') is not None:
            p0 = d['points'][0]
            pts.append((p0[0], d['line']) if d['axis'] == 'u' else (d['line'], p0[1]) if d['axis'] == 'v' else tuple(p0))
    for lv in view.get('levels', []):
        pts.append(tuple(lv['at']))
    for h in hints:
        pts.append(tuple(h['txt']))
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)

def render(model, layout, out_pdf, variation, sheet_no, model_file):
    views = model['views']
    hints = {v['id']: layout.get(v['id'], {}).get('callouts', []) for v in views}
    extra = {v['id']: [{'txt': p} for p in layout.get(v['id'], {}).get('extent', [])] for v in views}
    exts = {v['id']: view_extent(v, hints[v['id']] + extra[v['id']]) for v in views}
    stated = {v['id']: parse_scale(v.get('scale')) for v in views}
    pad_x, pad_y = 2.4 * IN, 1.3 * IN
    # smallest sheet that holds every view at its stated scale, side by side
    def need(size):
        W, H = SHEETS[size]
        area_w, area_h = W - BIND - MARGIN - 0.4 * IN, H - 2 * MARGIN - TB_H - 0.4 * IN
        tot = 0
        for v in views:
            u0, v0, u1, v1 = exts[v['id']]
            s = stated[v['id']]
            if s:
                if (v1 - v0) * s * IN + pad_y > area_h:
                    return False
                tot += (u1 - u0) * s * IN + pad_x
            else:
                tot += 3 * IN + pad_x
        return tot <= area_w
    size = layout.get('sheet') or ('B' if need('B') else 'D')
    W, H = SHEETS[size]
    ts = 7.0 if size == 'B' else 9.0
    area = (BIND + 0.2 * IN, MARGIN + TB_H + 0.2 * IN, W - MARGIN - 0.2 * IN, H - MARGIN - 0.2 * IN)
    # share the width: stated-scale views take what they need, the rest share what is left
    fixed = {k: (exts[k][2] - exts[k][0]) * s * IN + pad_x for k, s in stated.items() if s}
    free = [v['id'] for v in views if not stated[v['id']]]
    left = (area[2] - area[0]) - sum(fixed.values())
    widths = {k: fixed.get(k, left / max(len(free), 1)) for k in (v['id'] for v in views)}
    spare = (area[2] - area[0]) - sum(widths.values())
    c = rl_canvas.Canvas(out_pdf, pagesize=(W, H))
    c.setTitle(f"{model.get('title', model_file)} - synthetic sheet ({variation})")
    c.setAuthor('CivilView 3D synthetic drawings')
    if variation == 'rot3':
        c.translate(W / 2, H / 2); c.rotate(3); c.scale(0.94, 0.94); c.translate(-W / 2, -H / 2)
    pen = Pen(c, ts)
    pen.poly([(MARGIN * 0.5, MARGIN * 0.5), (W - MARGIN * 0.5, MARGIN * 0.5), (W - MARGIN * 0.5, H - MARGIN * 0.5), (MARGIN * 0.5, H - MARGIN * 0.5)], closed=True, lw=0.5)
    pen.poly([(BIND, MARGIN), (W - MARGIN, MARGIN), (W - MARGIN, H - MARGIN), (BIND, H - MARGIN)], closed=True, lw=1.6)
    x = area[0] + spare / 2
    for v in views:
        vid = v['id']
        u0, v0, u1, v1 = exts[vid]
        bw = widths[vid]
        bh = area[3] - area[1]
        s = stated[vid] * IN if stated[vid] else min((bw - pad_x) / max(u1 - u0, 1e-6), (bh - pad_y) / max(v1 - v0, 1e-6), 1.6 * IN)
        s *= layout.get(vid, {}).get('fit', 1.0) if not stated[vid] else 1.0
        warp = nts_warp(exts[vid], layout.get(vid, {}).get('vexag', 1.45)) if variation == 'nts' else None
        center = (x + bw / 2, area[1] + 1.0 * IN + (bh - 1.0 * IN) / 2)
        F = Frame(exts[vid], s, center, warp)
        if warp:  # keep the warped drawing the same overall size as the true one
            a, b = F((u0, v0)), F((u1, v1))
            k = min((u1 - u0) * s / max(abs(b[0] - a[0]), 1e-6), (bh - pad_y - 1.0 * IN) / max(abs(b[1] - a[1]), 1e-6))  # same width unless too tall; height stays exaggerated
            F = Frame(exts[vid], s * k, center, warp)
        draw_view(pen, F, v, hints[vid], layout.get(vid, {}))
        # view title and scale, under the drawing
        bottom = min(F((uu, vv))[1] for uu in (u0, u1) for vv in (v0, v1)) - 3.6 * ts
        bottom = min(bottom, center[1] - (v1 - v0) * F.s / 2 - 3.2 * ts)
        title = v.get('title') or vid.upper()
        tb = pen.text(title, center[0], bottom - 1.2 * ts, 'c', size=1.6 * ts, bold=True)
        pen.line((tb[0], tb[1] - 1), (tb[2], tb[1] - 1), lw=1.0)
        scale = 'NOT TO SCALE' if variation == 'nts' else v.get('scale')
        if scale:
            pen.text(f'SCALE: {scale}' if parse_scale(scale) else scale, center[0], bottom - 3.0 * ts, 'c')
        x += bw
    title_block(pen, W, model, variation, sheet_no, model_file)
    c.showPage(); c.save()
    return size

def draw_view(pen, F, view, hints, opts):
    els = view.get('elements', [])
    for i, e in enumerate(els):
        pts = [F(p) for p in element_points(e)]
        hatch(pen, pts, e['material'], e.get('phase', 'new'), seed=f"{view['id']}:{e['id']}")
    for e in els:
        pts = [F(p) for p in element_points(e)]
        pen.poly(pts, closed=True, **outline_style(e.get('phase', 'new')))
    for a in view.get('annotations', []):
        draw_annotation(pen, F, a)
    for b in view.get('bars', []):
        draw_bar(pen, F, b)
    for lv in view.get('levels', []):
        draw_level(pen, F, lv)
    allpts = [F(p) for e in els for p in element_points(e)] or [F((0, 0))]
    centroid = (sum(p[0] for p in allpts) / len(allpts), sum(p[1] for p in allpts) / len(allpts))
    override = opts.get('dimtext', {})
    for d in view.get('dimensions', []):
        draw_dimension(pen, F, d, centroid, override.get(d['id'], d['labels']))
    for h in hints:
        draw_callout(pen, F, h)

def title_block(pen, W, model, variation, sheet_no, model_file):
    ts = pen.ts
    x0, y0 = W - MARGIN - TB_W, MARGIN
    pen.poly([(x0, y0), (x0 + TB_W, y0), (x0 + TB_W, y0 + TB_H), (x0, y0 + TB_H)], closed=True, lw=1.2)
    r1, r2 = y0 + TB_H * 0.62, y0 + TB_H * 0.3
    pen.line((x0, r1), (x0 + TB_W, r1), lw=0.6)
    pen.line((x0, r2), (x0 + TB_W, r2), lw=0.6)
    xm = x0 + TB_W * 0.68
    pen.line((xm, y0), (xm, r1), lw=0.6)
    pen.text('SYNTHETIC TEST SHEET  -  NOT FOR CONSTRUCTION', x0 + 0.12 * IN, y0 + TB_H - 1.5 * ts, size=1.1 * ts, bold=True, knock=False)
    pen.text((model.get('title') or model_file).upper(), x0 + 0.12 * IN, r1 + 0.45 * ts, size=1.25 * ts, bold=True, knock=False)
    pen.text(f'DRAWN FROM GOLDEN MODEL {model_file}', x0 + 0.12 * IN, r2 + 0.9 * ts, knock=False)
    pen.text(f'VARIATION: {variation.upper()}', x0 + 0.12 * IN, y0 + 0.9 * ts, knock=False)
    pen.text('SHEET NO.', xm + 0.1 * IN, r1 - 1.3 * ts, size=0.8 * ts, knock=False)
    pen.text(f'SYN-{sheet_no:02d}', xm + 0.1 * IN, r2 + 0.5 * ts, size=1.7 * ts, bold=True, knock=False)
    pen.text('DATE: 2026-12-03', xm + 0.1 * IN, y0 + 0.9 * ts, knock=False)
