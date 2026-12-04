"""Cutaway plate of ST-50 Section A-A: multicell modular joint at the approach and sleeper slab.
Read off the sheet: labeled values used where given (2'-0" each way, 10 1/2" assumed, 4" min.); the joint
hardware is placed as drawn (the section measures true at 2'-0" = 24"). Inches in, feet out."""
import math, os
os.makedirs("scripts/plates/prototype/out", exist_ok=True)
I = lambda *v: tuple(x / 12 for x in v)
SB, TOP = 13.3, 25.7                               # top of sleeper slab, top of slab (in), scaled
EL = [  # (name, polygon in inches, style, depth fraction)
 ('earth', [(-14, -5), (72, -5), (72, 0), (0, 0), (0, SB), (-14, SB)], 'earth', 1.0),
 ('sleeper', [(0, 0), (72, 0), (72, SB), (0, SB)], 'conc', 1.0),
 ('approach', [(-14, SB), (12.8, SB), (12.8, TOP), (-14, TOP)], 'conc', 1.0),
 ('header', [(25.1, SB), (48, SB), (48, TOP), (25.1, TOP)], 'newc', 1.0),
 ('roadway', [(48, SB), (72, SB), (72, TOP), (48, TOP)], 'conc', 1.0),
 ('gap1', [(15.0, 21.9), (17.3, 21.9), (17.3, 24.6), (15.0, 24.6)], 'dark', 1.0),
 ('gap2', [(20.2, 21.9), (23.0, 21.9), (23.0, 24.6), (20.2, 24.6)], 'dark', 1.0),
 ('beamL', [(7.9, 14.6), (13.6, 14.6), (13.6, 21.9), (15.0, 21.9), (15.0, TOP), (12.8, TOP), (12.8, 15.2), (7.9, 15.2)], 'steel', 1.0),
 ('sep', [(17.3, 21.9), (20.2, 21.9), (20.2, TOP), (17.3, TOP)], 'steel', 1.0),
 ('beamR', [(24.4, 14.6), (30.0, 14.6), (30.0, 15.2), (25.1, 15.2), (25.1, TOP), (23.0, TOP), (23.0, 21.9), (24.4, 21.9)], 'steel', 1.0),
]
STY = {'conc': ('#e9e5dc', '#cdc6b8', 'conc'), 'newc': ('#f3f1ea', '#d6d0c2', 'newc'), 'earth': ('#e4d6b4', '#cbb88c', 'earth'),
       'steel': ('#8d97a2', '#6c7680', 'steel'), 'dark': ('#2e3136', '#24272b', None)}
D, K, ANG, S = 2.2, 0.55, math.radians(30), 118
OX, OY = 190, 470
def P(u, v, y=0.0): return (OX + S*(u + K*y*math.cos(ANG)), OY - S*(v + K*y*math.sin(ANG)))
pts = lambda q: ' '.join(f'{x:.1f},{y:.1f}' for x, y in q)
faces = []; order = 0
def face(p3, fill, key, sw=0.9):
    global order; order += 1
    faces.append((key, order, f'<polygon points="{pts([P(*p) for p in p3])}" fill="{fill}" stroke="#1d1d1b" stroke-width="{sw}" stroke-linejoin="round"/>'))
def prism(pl, y0, y1, top, side, pat):
    n = len(pl); ccw = sum(pl[i][0]*pl[(i+1)%n][1]-pl[(i+1)%n][0]*pl[i][1] for i in range(n)) > 0
    for i in range(n):
        a, b = pl[i], pl[(i+1)%n]; ex, ey = b[0]-a[0], b[1]-a[1]
        nx, ny = (ey, -ex) if ccw else (-ey, ex)
        if nx*(-math.cos(ANG)) + ny*(-math.sin(ANG)) < 0:
            face([(a[0],a[1],y0),(b[0],b[1],y0),(b[0],b[1],y1),(a[0],a[1],y1)], top if ny > abs(nx)*0.3 else side, y1 - 0.001)
    face([(x, y, y0) for x, y in pl], f'url(#{pat})' if pat else top, y0 - 0.01, 1.2)
for name, pl, sty, df in EL:
    t, s_, pat = STY[sty]
    prism([I(*p) for p in pl], 0, D*df, t, s_, pat)
faces.sort(key=lambda f: (-f[0], f[1]))
body = [f[2] for f in faces]
# seals (neoprene V strips) on the cut face, anchor studs, bolts, approach slab reinforcement
def path(q, **kw):
    a = ' '.join(f'{k.replace("_","-")}="{v}"' for k, v in kw.items())
    return f'<polyline points="{pts([P(*I(*p)) for p in q])}" fill="none" {a}/>'
extra = []
for x0, x1 in ((15.0, 17.3), (20.2, 23.0)):
    mx = (x0 + x1) / 2
    extra.append(path([(x0, 24.6), (x0 + .5, 23.2), (mx, 24.4), (x1 - .5, 23.2), (x1, 24.6)], stroke='#111', stroke_width=4, stroke_linejoin='round'))
for y in (22.3, 17.7):
    extra.append(path([(7.0, y), (12.8, y)], stroke='#4b545d', stroke_width=5, stroke_linecap='round'))
    extra.append(path([(25.1, y), (31.0, y)], stroke='#4b545d', stroke_width=5, stroke_linecap='round'))
    for u in (7.0, 31.0):
        a, b = P(*I(u, y - .55)), P(*I(u, y + .55)); extra.append(f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="#4b545d" stroke-width="6" stroke-linecap="round"/>')
extra.append(path([(9.7, 16.8), (9.7, 12.0)], stroke='#4b545d', stroke_width=3.5))
extra.append(path([(28.0, 16.8), (28.0, 10.8)], stroke='#4b545d', stroke_width=3.5))
for y in (23.2, 17.9):
    extra.append(path([(-14, y + .5), (4.6, y + .5)], stroke='#c1121f', stroke_width=2.4))
    for u in (-9, -2.5, 4.4):
        c = P(*I(u, y)); extra.append(f'<circle cx="{c[0]:.1f}" cy="{c[1]:.1f}" r="4.2" fill="#c1121f"/>')
# dimensions (labeled values from the sheet)
def dim(a, b, label, off, horiz, side=1):
    (x1, y1), (x2, y2) = P(*I(*a)), P(*I(*b))
    if horiz: y1 = y2 = y1 + off
    else: x1 = x2 = x1 + off
    t = [f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" class="dl"/>'] + [f'<line x1="{x-5:.1f}" y1="{y+5:.1f}" x2="{x+5:.1f}" y2="{y-5:.1f}" class="dl"/>' for x, y in ((x1, y1), (x2, y2))]
    t.append(f'<text x="{(x1+x2)/2:.1f}" y="{y1+18:.1f}" class="dt" text-anchor="middle">{label}</text>' if horiz else f'<text x="{x1+side*9:.1f}" y="{(y1+y2)/2+4:.1f}" class="dt" text-anchor="{"start" if side>0 else "end"}">{label}</text>')
    return t
dims = dim((0, 0), (24, 0), '2\'-0"', 64, True) + dim((24, 0), (48, 0), '2\'-0" (TYP.)*', 64, True) + dim((48, 0), (72, 0), '2\'-0"', 64, True)
dims += dim((45, 15.2), (45, TOP), '10½" ASSUMED*', 0, False, 1)
o = P(*I(15.0, TOP)); o2 = P(*I(23.0, TOP))
dims += [f'<line x1="{o[0]:.1f}" y1="{o[1]-34:.1f}" x2="{o2[0]:.1f}" y2="{o2[1]-34:.1f}" class="dl"/>'] + [f'<line x1="{x:.1f}" y1="{o[1]-40:.1f}" x2="{x:.1f}" y2="{o[1]-4:.1f}" class="ext"/>' for x in (o[0], o2[0])]
dims += [f'<text x="{(o[0]+o2[0])/2:.1f}" y="{o[1]-42:.1f}" class="dt" text-anchor="middle">4¾" @ 68°F</text>']
CALLS = [
  ((-7, TOP, 1.4), 'Concrete approach slab', 'Ends at the left edge beam'),
  ((-5.8, 20.6, 0), 'Approach slab reinforcement', 'Top and bottom mats (typ.)'),
  ((13.9, 23.4, 0, -38, -70), 'Edge beams', 'One each side of the joint'),
  ((18.7, TOP, 1.4, 0, -78), 'Separation beam', 'Multicell: one beam, two seal cells'),
  ((21.6, 24.0, 0, 44, -82), 'Strip seals', 'Neoprene, in each cell'),
  ((29.5, 22.3, 0), 'Anchorage system', 'Spacing by the manufacturer'),
  ((38, 16.6, 0), 'Joint header concrete', 'Replaces sleeper slab concrete (ST-49)'),
  ((60, 19.5, 0), 'Roadway section', ''),
  ((28.0, 9.0, 0), 'Support plates and bolts', '3/8" PL (typ.), 4" min. edge distance'),
  ((50, 6.5, 0), 'Sleeper slab', '6\'-0" wide'),
]
calls = []
tg = sorted(((P(*I(*t[:2]), t[2]) if len(t) == 3 else (lambda q: (q[0]+t[3]*0, q[1]))(P(*I(*t[:2]), t[2])), t, a, b) for t, a, b in CALLS), key=lambda c: (round(c[0][0] / 60), c[0][1]))
KX, KY = 1010, 70
for n, (pt, t, title, note) in enumerate(tg, 1):
    tx, ty = pt
    if len(t) > 3:  # balloon set off its target on a short leader
        calls.append(f'<circle cx="{tx:.1f}" cy="{ty:.1f}" r="3" fill="#0b4f8a"/><line x1="{tx:.1f}" y1="{ty:.1f}" x2="{tx+t[3]:.1f}" y2="{ty+t[4]:.1f}" stroke="#0b4f8a" stroke-width="1"/>')
        tx, ty = tx + t[3], ty + t[4]
    calls += [f'<circle cx="{tx:.1f}" cy="{ty:.1f}" r="11" fill="#0b4f8a" stroke="#fff" stroke-width="1.8"/>',
              f'<text x="{tx:.1f}" y="{ty+4.5:.1f}" text-anchor="middle" class="bn">{n}</text>']
    y = KY + (n - 1) * 50
    calls += [f'<circle cx="{KX:.1f}" cy="{y:.1f}" r="11" fill="#0b4f8a"/><text x="{KX:.1f}" y="{y+4.5:.1f}" text-anchor="middle" class="bn">{n}</text>',
              f'<text x="{KX+22}" y="{y+5:.1f}" class="ct">{title}</text>'] + ([f'<text x="{KX+22}" y="{y+22:.1f}" class="cs">{note}</text>'] if note else [])
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1300 640" role="img" aria-label="Cutaway illustration of a multicell modular expansion joint at the approach and sleeper slab">
<defs>
<pattern id="conc" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="#ece8df"/><circle cx="5" cy="6" r="1.1" fill="#8d8779"/><circle cx="16" cy="12" r=".8" fill="#8d8779"/><path d="M9 19l3-4 2 4z" fill="none" stroke="#8d8779" stroke-width=".8"/><circle cx="21" cy="22" r=".7" fill="#8d8779"/></pattern>
<pattern id="newc" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="#f6f4ee"/><circle cx="7" cy="8" r="1" fill="#9a9384"/><path d="M15 18l3-4 2 4z" fill="none" stroke="#9a9384" stroke-width=".8"/><circle cx="19" cy="5" r=".7" fill="#9a9384"/></pattern>
<pattern id="earth" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="#e6d7b2"/><line x1="0" y1="0" x2="0" y2="14" stroke="#a88f5f" stroke-width="1.1"/></pattern>
<pattern id="steel" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#8a949e"/><line x1="0" y1="0" x2="0" y2="5" stroke="#4c545c" stroke-width="1.3"/></pattern>
</defs>
<style>.dl{{stroke:#0b4f8a;stroke-width:1}}.ext{{stroke:#0b4f8a;stroke-width:.6}}.dt{{font:600 13px Literata,Georgia,serif;fill:#0b4f8a;paint-order:stroke;stroke:#fff;stroke-width:4px}}.ct{{font:600 15px Literata,Georgia,serif;fill:#10131a}}.cs{{font:400 13px Literata,Georgia,serif;fill:#4a4f58}}.bn{{font:700 12px Literata,Georgia,serif;fill:#fff}}</style>
<rect width="1300" height="640" fill="#fff"/>
{''.join(body)}{''.join(extra)}{''.join(dims)}{''.join(calls)}
<text x="40" y="622" class="cs">* Contractor to verify these dimensions are adequate for the joint provided.</text>
</svg>'''
open('scripts/plates/prototype/out/joint.svg', 'w').write(svg)
print('ok')
