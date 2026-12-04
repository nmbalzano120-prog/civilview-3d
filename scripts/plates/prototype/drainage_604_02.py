"""Cutaway illustration of 604-02 Type A-P drainage structure, from the verified golden model's geometry.
Cabinet oblique: the front face is the true section; depth recedes up-right at 35 deg, half scale."""
import json, math, os
os.makedirs("scripts/plates/prototype/out", exist_ok=True)
m = json.load(open('tests/fixtures/nysdot/604-02-drainage-structure.json'))
sec = m['views'][0]
E = {e['id']: e for e in sec['elements']}
def arcpts(a, mid, b, n=18):
    (x1,y1),(x2,y2),(x3,y3)=a,mid,b
    d=2*(x1*(y2-y3)+x2*(y3-y1)+x3*(y1-y2))
    ux=((x1*x1+y1*y1)*(y2-y3)+(x2*x2+y2*y2)*(y3-y1)+(x3*x3+y3*y3)*(y1-y2))/d
    uy=((x1*x1+y1*y1)*(x3-x2)+(x2*x2+y2*y2)*(x1-x3)+(x3*x3+y3*y3)*(x2-x1))/d
    r=math.hypot(x1-ux,y1-uy); t=lambda p: math.atan2(p[1]-uy,p[0]-ux)
    t1,tm,t3=t(a),t(mid),t(b); ccw=lambda s,e:(e-s)%(2*math.pi)
    sp=ccw(t1,t3) if ccw(t1,tm)<ccw(t1,t3) else -ccw(t3,t1)
    return [(ux+r*math.cos(t1+sp*i/n),uy+r*math.sin(t1+sp*i/n)) for i in range(n+1)]
def poly(e):
    o=e['outline']; out=[]
    for i,v in enumerate(o):
        nx=o[(i+1)%len(o)]
        if v.get('arcMid'): out+=arcpts(v['at'],v['arcMid'],nx['at'])[:-1]
        else: out.append(tuple(v['at']))
    return out
W, WALL = 3.0, 8/12
FL, ST = 8/12, E['slab-l']['outline'][2]['at'][1]
TP = E['frame']['outline'][2]['at'][1]
D = 3.0                      # structure length along traffic (LENGTH, scaled for the illustration)
K, ANG = 0.5, math.radians(32)
S = 40                       # px per foot
OX, OY = 330, 650            # screen origin of u=0, v=0, y=0
def P(u, v, y=0.0):
    return (OX + S*(u + K*y*math.cos(ANG)), OY - S*(v + K*y*math.sin(ANG)))
def pts(seq): return ' '.join(f'{x:.1f},{y:.1f}' for x, y in seq)
faces = []  # (depth key, svg)
def face(points3, fill, stroke='#1d1d1b', sw=0.9, key=None, extra=''):
    k = key if key is not None else max(p[2] for p in points3)
    faces.append((k, f'<polygon points="{pts([P(*p) for p in points3])}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round"{extra}/>'))
def prism(poly2, y0, y1, top, side, cut, cutpat):
    n=len(poly2)
    area=sum(poly2[i][0]*poly2[(i+1)%n][1]-poly2[(i+1)%n][0]*poly2[i][1] for i in range(n))
    ccw=area>0
    for i in range(n):
        a,b=poly2[i],poly2[(i+1)%n]
        ex,ey=b[0]-a[0],b[1]-a[1]
        nx,ny=(ey,-ex) if ccw else (-ey,ex)   # outward normal
        # viewer sees faces whose outward normal points up (+v) or right (+u) given depth up-right
        vis = nx*math.sin(ANG) * -1 + ny*math.cos(ANG) * 0  # placeholder, replaced below
        # visible if outward normal has a component toward viewer: dot(n, (-cos, -sin)) < 0 in (u,v)
        if nx*(-math.cos(ANG)) + ny*(-math.sin(ANG)) < 0:
            col = top if ny > abs(nx)*0.3 else side
            face([(a[0],a[1],y0),(b[0],b[1],y0),(b[0],b[1],y1),(a[0],a[1],y1)], col, key=y1-0.001+ (0 if ny>0 else 0.0005))
    face([(x,y,y0) for x,y in poly2], f'url(#{cutpat})' if cutpat else cut, key=y0-0.01, sw=1.3)

# ---- soil and pavement, cut back: a block behind and beside the structure
X0, X1 = -3.4, W + 3.4
SOILB = -1.4
soil=[(X0,SOILB),(X1,SOILB),(X1,ST),(W+WALL,ST),(W+WALL,0),(-WALL,0),(-WALL,ST),(X0,ST)]
prism(soil, 0, D+1.6, '#e6d8b8', '#cdb98d', None, 'earth')
# soil behind the back wall (shows as the back of the excavation)
paveL=[(X0,ST),(-0.12,ST),(-0.12,TP),(X0,TP)]
paveR=[(2.48,ST),(X1,ST),(X1,TP),(2.48,TP)]
for p in (paveL,paveR): prism(p, 0, D+1.6, '#5b5e64', '#45484d', None, 'asph')
# ---- structure: section elements extruded over the structure length
CONC_TOP, CONC_SIDE = '#e7e3da', '#c9c3b6'
for k in ('base','riser-l','riser-r','slab-l','slab-r'):
    prism(poly(E[k]), 0, D, CONC_TOP, CONC_SIDE, None, 'conc')
# back wall closes the box (inner face visible through the cut)
face([(0,FL,D),(W,FL,D),(W,E['riser-l']['outline'][2]['at'][1],D),(0,E['riser-l']['outline'][2]['at'][1],D)], '#d8d3c8', key=D+0.2)
pc=(1.52, FL+0.97); cx,cy=P(pc[0],pc[1],D)
faces.append((D+0.15, f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{S*0.875:.1f}" fill="#bdb7aa" stroke="#1d1d1b" stroke-width="1"/><circle cx="{cx:.1f}" cy="{cy:.1f}" r="{S*0.71:.1f}" fill="#2b2d31" stroke="#1d1d1b" stroke-width="1"/>'))
prism(poly(E['invert']), 0, D, '#dcd6c9', '#c2bbab', None, 'conc')
# frame & curb box (cast iron)
prism(poly(E['frame']), 0, D*0.8, '#6f7a85', '#59636d', None, 'iron')
prism(poly(E['curb']), 0, D*0.8, '#6f7a85', '#59636d', None, 'iron')
faces.sort(key=lambda f: -f[0])
body=[f[1] for f in faces]
# pipe opening in the back wall (circle stays a circle: the back wall is parallel to the cut)
pipe=[]
_unused=[f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{S*0.875:.1f}" fill="#bdb7aa" stroke="#1d1d1b" stroke-width="1"/>',
      f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{S*0.71:.1f}" fill="#2b2d31" stroke="#1d1d1b" stroke-width="1"/>']
# steps on the inside face of the left wall, mid-length
steps=[]
for a in sec['annotations']:
    if a['label']=='Manhole step':
        v=a['path'][0]['at'][1]; y1,y2=D*0.3,D*0.3+1.1
        q=[P(0,v,y1),P(0.42,v,y1),P(0.42,v,y2),P(0,v,y2)]
        steps.append(f'<polyline points="{pts(q)}" fill="none" stroke="#2f3338" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>')
# dimensions on the cut face
def dimv(u, v0, v1, label, side=-1):
    a,b=P(u,v0),P(u,v1); x=a[0]
    t=[f'<line x1="{x:.1f}" y1="{a[1]:.1f}" x2="{x:.1f}" y2="{b[1]:.1f}" class="dl"/>']
    for yy in (a[1],b[1]): t.append(f'<line x1="{x-5:.1f}" y1="{yy+5:.1f}" x2="{x+5:.1f}" y2="{yy-5:.1f}" class="dl"/>')
    my=(a[1]+b[1])/2
    t.append(f'<text x="{x+side*8:.1f}" y="{my+4:.1f}" class="dt" text-anchor="{"end" if side<0 else "start"}">{label}</text>')
    return t
def ext(u, v, u2):
    a,b=P(u,v),P(u2,v); return [f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" class="ext"/>']
dims=[]
dims+=ext(-WALL,0,-2.4)+ext(-WALL,FL,-2.4)+ext(-WALL,E['slab-l']['outline'][0]['at'][1],-2.4)+ext(-WALL,ST,-2.4)
dims+=dimv(-2.2,0,FL,'8" MIN.')+dimv(-2.2,E['slab-l']['outline'][0]['at'][1],ST,'10" MIN.')
wa,wb=P(0,9.1),P(W,9.1)
dims+=[f'<line x1="{wa[0]:.1f}" y1="{wa[1]:.1f}" x2="{wb[0]:.1f}" y2="{wb[1]:.1f}" class="dl"/>',
       f'<line x1="{wa[0]-5:.1f}" y1="{wa[1]+5:.1f}" x2="{wa[0]+5:.1f}" y2="{wa[1]-5:.1f}" class="dl"/>',
       f'<line x1="{wb[0]-5:.1f}" y1="{wb[1]+5:.1f}" x2="{wb[0]+5:.1f}" y2="{wb[1]-5:.1f}" class="dl"/>',
       f'<text x="{(wa[0]+wb[0])/2:.1f}" y="{wa[1]-7:.1f}" class="dt" text-anchor="middle">WIDTH</text>']
# leader callouts in the right margin
CALLS = [  # (target u, v, y), title, note
  ((1.6, TP-0.05, 1.0), 'Cast frame and grate', 'See Standard Sheets 655 (Note 3)'),
  ((-0.03, ST+0.9, 0.6), 'Curb box', 'Cast with the frame'),
  ((W+0.3, ST-0.4, 0.3), 'Top slab', '10" min., precast'),
  ((W+WALL-0.05, 7.2, 0.15), 'Riser section', '8" walls, from the reinforcement table'),
  ((0.3, 6.49, D*0.3+0.55), 'Manhole steps', 'Where HEIGHT "A" exceeds 4\'-0" (Note 7)'),
  ((W+WALL-0.05, 1.3, 0.15), 'Base section', 'Floor slab cast monolithically, 8" min.'),
  ((pc[0]+0.55, pc[1]+0.5, D), 'Outlet pipe', 'End flush with the inside of the wall'),
  ((2.6, FL+0.45, 0.6), 'Formed invert', 'Flush with the outlet pipe flow line'),
  ((X1-0.4, SOILB+1.2, 0.0), 'Backfill', 'Cut back to show the structure'),
]
calls=[]
LX = 880
tg = sorted(((P(*t), t, a, b) for t, a, b in CALLS), key=lambda c: c[0][1])
slots = [70 + i * ((690 - 70) / (len(tg) - 1)) for i in range(len(tg))]
for (pt, t, title, note), ty in zip(tg, slots):
    tx, tyy = pt
    calls += [f'<circle cx="{tx:.1f}" cy="{tyy:.1f}" r="3.2" fill="#c1121f" stroke="#fff" stroke-width="1"/>',
              f'<polyline points="{tx:.1f},{tyy:.1f} {LX-60:.1f},{ty:.1f} {LX-6:.1f},{ty:.1f}" fill="none" stroke="#c1121f" stroke-width="1"/>',
              f'<text x="{LX}" y="{ty+4:.1f}" class="ct">{title}</text>',
              f'<text x="{LX}" y="{ty+21:.1f}" class="cs">{note}</text>']
svg=f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 760" role="img" aria-label="Cutaway illustration of a precast drainage structure, Type A through P, with curb box">
<defs>
<pattern id="conc" width="26" height="26" patternUnits="userSpaceOnUse"><rect width="26" height="26" fill="#ece8df"/><circle cx="5" cy="6" r="1.1" fill="#8d8779"/><circle cx="17" cy="13" r=".8" fill="#8d8779"/><path d="M10 20l3-4 2 4z" fill="none" stroke="#8d8779" stroke-width=".8"/><circle cx="22" cy="23" r=".7" fill="#8d8779"/><path d="M19 3l2.5-3 1.5 3z" fill="none" stroke="#8d8779" stroke-width=".7"/></pattern>
<pattern id="earth" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="#e3d3ae"/><line x1="0" y1="0" x2="0" y2="14" stroke="#a88f5f" stroke-width="1.1"/></pattern>
<pattern id="asph" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#55585e"/><circle cx="2" cy="3" r=".9" fill="#80838a"/><circle cx="6" cy="6" r=".7" fill="#7a7d84"/></pattern>
<pattern id="iron" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#7d8792"/><line x1="0" y1="0" x2="0" y2="6" stroke="#4c545c" stroke-width="1.4"/></pattern>
</defs>
<style>.dl{{stroke:#0b4f8a;stroke-width:1}}.ext{{stroke:#0b4f8a;stroke-width:.6}}.dt{{font:600 13px Literata,Georgia,serif;fill:#0b4f8a;paint-order:stroke;stroke:#fff;stroke-width:4px}}.ct{{font:600 15px Literata,Georgia,serif;fill:#10131a}}.cs{{font:400 13px Literata,Georgia,serif;fill:#4a4f58}}</style>
<rect width="1200" height="760" fill="#fff"/>
<ellipse cx="{(P(X0,SOILB,0)[0]+P(X1,SOILB,D+1.6)[0])/2:.0f}" cy="{P(0,SOILB,0)[1]+14:.0f}" rx="{(P(X1,SOILB,D+1.6)[0]-P(X0,SOILB,0)[0])/2+30:.0f}" ry="16" fill="#000" opacity=".07"/>
{''.join(body)}
{''.join(pipe)}
{''.join(steps)}
{''.join(dims)}
{''.join(calls)}
</svg>'''
open('scripts/plates/prototype/out/plate.svg','w').write(svg)
print('ok', len(svg))
