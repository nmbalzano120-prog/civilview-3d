"""Cutaway plate of the proposed abutment backwall (ST-25 / ST-26 Section A-A, B-B), from the verified
test1-st26 golden model. Cabinet oblique: front face is the true section; depth recedes up-right."""
import json, math, os
os.makedirs("scripts/plates/prototype/out", exist_ok=True)
m = json.load(open('tests/fixtures/test1-st26.json'))
sec = next(v for v in m['views'] if v['id'] == 'proposed')
E = {e['id']: e for e in sec['elements']}
B = {b['id']: b for b in sec['bars']}
A = {a['id']: a for a in sec['annotations']}
poly = lambda e: [tuple(p['at']) for p in e['outline']]
D, K, ANG, S = 4.0, 0.5, math.radians(32), 58
OX, OY = 380, 600
def P(u, v, y=0.0): return (OX + S*(u + K*y*math.cos(ANG)), OY - S*(v + K*y*math.sin(ANG)))
pts = lambda seq: ' '.join(f'{x:.1f},{y:.1f}' for x, y in seq)
faces = []
def face(p3, fill, key, sw=0.9):
    faces.append((key, f'<polygon points="{pts([P(*p) for p in p3])}" fill="{fill}" stroke="#1d1d1b" stroke-width="{sw}" stroke-linejoin="round"/>'))
def prism(pl, y0, y1, top, side, pat):
    n = len(pl); area = sum(pl[i][0]*pl[(i+1)%n][1]-pl[(i+1)%n][0]*pl[i][1] for i in range(n)); ccw = area > 0
    for i in range(n):
        a, b = pl[i], pl[(i+1)%n]; ex, ey = b[0]-a[0], b[1]-a[1]
        nx, ny = (ey, -ex) if ccw else (-ey, ex)
        if nx*(-math.cos(ANG)) + ny*(-math.sin(ANG)) < 0:
            face([(a[0],a[1],y0),(b[0],b[1],y0),(b[0],b[1],y1),(a[0],a[1],y1)], top if ny > abs(nx)*0.3 else side, y1 - 0.001)
    face([(x, y, y0) for x, y in pl], f'url(#{pat})', y0 - 0.01, 1.3)
EX = ('#d3cfc6', '#b3aea3', 'exist')      # existing to remain: warm grey, hatched
NEW = ('#eeebe4', '#d0cabd', 'new')       # new: light concrete, stippled
prism(poly(E['ex-stem']), 0, D, *EX)
prism(poly(E['pedestal']), 0, D*0.55, *NEW)
prism(poly(E['new-backwall']), 0, D, *NEW)
prism(poly(E['deck-slab']), 0, D, *EX)
prism(poly(E['approach-slab']), 0, D, *NEW)
faces.sort(key=lambda f: -f[0])
body = [f[1] for f in faces]
# bars on the cut face
bars = []
for b in sec['bars']:
    p = [P(*q) for q in b['points']]
    if b.get('endOn'):
        bars += [f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3.4" fill="#c1121f"/>' for x, y in p]
    else:
        bars.append(f'<polyline points="{pts(p)}" fill="none" stroke="#c1121f" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>')
# construction joint, waterstop, saw cut, bearing centreline on the cut face
lines = []
for k, col, dash, w in (('cj', '#0b4f8a', '9 4 2 4', 1.2), ('cl-brg-pr', '#0b4f8a', '9 4 2 4', 1.1), ('waterstop', '#10131a', '', 2.6), ('saw-pr', '#c1121f', '5 3', 1.3)):
    if k in A:
        lines.append(f'<polyline points="{pts([P(*q["at"]) for q in A[k]["path"]])}" fill="none" stroke="{col}" stroke-width="{w}"' + (f' stroke-dasharray="{dash}"' if dash else '') + '/>')
# dimensions on the cut face
def dim(a, b, label, off, horiz):
    (x1, y1), (x2, y2) = P(*a), P(*b)
    if horiz: y1 = y2 = y1 - off
    else: x1 = x2 = x1 - off
    t = [f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" class="dl"/>']
    t += [f'<line x1="{x-5:.1f}" y1="{y+5:.1f}" x2="{x+5:.1f}" y2="{y-5:.1f}" class="dl"/>' for x, y in ((x1, y1), (x2, y2))]
    if horiz: t.append(f'<text x="{(x1+x2)/2:.1f}" y="{y1-7:.1f}" class="dt" text-anchor="middle">{label}</text>')
    else: t.append(f'<text x="{x1-8:.1f}" y="{(y1+y2)/2+4:.1f}" class="dt" text-anchor="end">{label}</text>')
    return t
dims = []
dims += dim((-3.67, 1.98), (-2.0, 1.98), '1\'-8"', 16, True) + dim((-2.0, 1.98), (0, 1.98), '2\'-0"', 16, True)
dims += dim((0, 4.2), (1.0, 4.2), '1\'-0"', 0, True)
dims += dim((-4.25, 6.51), (-4.25, 7.3), '9½"', 14, False)
dims += dim((-0.15, -1.75), (-0.15, 0), '1\'-9" (TYP.)', 46, False)
# callouts in the right column, ordered by target height so leaders never cross
CALLS = [
  ((-2.2, 7.0, 0.0), 'Concrete deck slab', 'Existing to remain'),
  ((2.0, 7.3, 1.2), 'New approach slab', '1\'-0" thick'),
  ((0.5, 6.95, 0.0), 'Formed construction joint', 'At the begin/end of bridge'),
  ((0.55, 4.9, 0.0), 'Replaced abutment backwall', 'Item 555.09, 1\'-0" thick'),
  ((0.79, 3.27, 0.0), 'Horizontal bars 5BAG04', '@ 1\'-0", both faces'),
  ((1.0, 2.6, 1.8), '7BAG02 @ 1\'-0"', 'Rear face vertical bars'),
  ((-3.2, 1.0, 0.0), 'New pedestal', 'See Note 3'),
  ((0.48, 0.15, 0.0), 'Keyway', 'See keyway detail'),
  ((1.0, 0.0, 0.0), 'Type "D" waterstop', 'At the saw cut line'),
  ((0.85, -1.2, 0.0), 'Drill and grout bars', 'Items 586.0201 / 586.0301'),
  ((-2.6, -1.9, 0.0), 'Existing abutment stem', 'Saw cut at the seat, to remain'),
]
calls = []
LX = 915
tg = sorted(((P(*t), t, a, b) for t, a, b in CALLS), key=lambda c: c[0][1])
slots = [40 + i*((735-40)/(len(tg)-1)) for i in range(len(tg))]
for (pt, t, title, note), ty in zip(tg, slots):
    tx, tyy = pt
    calls += [f'<circle cx="{tx:.1f}" cy="{tyy:.1f}" r="3.4" fill="#0b4f8a" stroke="#fff" stroke-width="1.2"/>',
              f'<polyline points="{tx:.1f},{tyy:.1f} {LX-50:.1f},{ty:.1f} {LX-6:.1f},{ty:.1f}" fill="none" stroke="#0b4f8a" stroke-width=".9"/>',
              f'<text x="{LX}" y="{ty+4:.1f}" class="ct">{title}</text>', f'<text x="{LX}" y="{ty+20:.1f}" class="cs">{note}</text>']
leg = [f'<rect x="40" y="776" width="22" height="14" fill="url(#exist)" stroke="#1d1d1b"/><text x="70" y="788" class="cs">Existing to remain</text>',
       f'<rect x="210" y="776" width="22" height="14" fill="url(#new)" stroke="#1d1d1b"/><text x="240" y="788" class="cs">New concrete</text>',
       f'<circle cx="374" cy="783" r="4" fill="#c1121f"/><text x="386" y="788" class="cs">Reinforcing</text>',
       f'<line x1="480" y1="783" x2="506" y2="783" stroke="#c1121f" stroke-width="1.3" stroke-dasharray="5 3"/><text x="514" y="788" class="cs">Saw cut line</text>']
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 805" role="img" aria-label="Cutaway illustration of the proposed abutment backwall replacement">
<defs>
<pattern id="new" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="#f3f0e9"/><circle cx="5" cy="6" r="1.1" fill="#8d8779"/><circle cx="16" cy="12" r=".8" fill="#8d8779"/><path d="M9 19l3-4 2 4z" fill="none" stroke="#8d8779" stroke-width=".8"/><circle cx="21" cy="22" r=".7" fill="#8d8779"/></pattern>
<pattern id="exist" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#d6d2c9"/><line x1="0" y1="0" x2="0" y2="10" stroke="#8f8a7f" stroke-width="1"/></pattern>
</defs>
<style>.dl{{stroke:#0b4f8a;stroke-width:1}}.dt{{font:600 13px Literata,Georgia,serif;fill:#0b4f8a;paint-order:stroke;stroke:#fff;stroke-width:4px}}.ct{{font:600 15px Literata,Georgia,serif;fill:#10131a}}.cs{{font:400 13px Literata,Georgia,serif;fill:#4a4f58}}</style>
<rect width="1200" height="805" fill="#fff"/>
<ellipse cx="{(P(-3.67,-2.73,0)[0]+P(1,-2.73,D)[0])/2:.0f}" cy="{P(0,-2.73,0)[1]+12:.0f}" rx="{(P(1,-2.73,D)[0]-P(-3.67,-2.73,0)[0])/2+30:.0f}" ry="13" fill="#000" opacity=".07"/>
{''.join(body)}{''.join(lines)}{''.join(bars)}{''.join(dims)}{''.join(calls)}{''.join(leg)}
</svg>'''
open('scripts/plates/prototype/out/backwall.svg', 'w').write(svg)
print('ok')
