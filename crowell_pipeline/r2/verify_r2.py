#!/usr/bin/env python3
"""Phase 3 checks on r2: model chain closures and schedule, plan registration against the
permit linework, and a text collision / clipping scan of every sheet.  Writes outputs/verify_r2.txt"""
import os, sys, io, collections
import fitz
from crowell_model_r2 import G, OPEN, checks, ftin
import make_views_r2 as mv
from draw_r2 import collisions

def registration(pdf):
    """heavy wall linework on Sheet 03 must sit on the model's jambs (written dimensions)"""
    page = fitz.open(pdf)[3]; M = page.rotation_matrix; segs = []
    for g in page.get_drawings():
        if abs((g.get('width') or 0) - 1.2) > 0.05: continue
        for it in g['items']:
            if it[0] == 'l':
                a, b = it[1] * M, it[2] * M; segs.append((a.x, a.y, b.x, b.y))
    out = []
    for key, band in (('first', mv.BAND['first']), ('basement', mv.BAND['basement'])):
        ox, oy = mv.REG[key]; worst = 0; n = 0
        for o in OPEN:
            if not band(o['z0']) or o['face'] not in 'SN' or o['basis'] != 'written' or o['kind'] == 'door': continue
            y = 0 if o['face'] == 'S' else G['D']
            for jamb in (o['c'] - o['w'] / 2, o['c'] + o['w'] / 2):
                best = min((abs((s[0] - ox) / 9 - jamb) for s in segs if abs(s[0] - s[2]) < 0.2 and min(s[1], s[3]) - 2 <= oy - y * 9 <= max(s[1], s[3]) + 12 + 2
                            and min(s[1], s[3]) >= oy - y * 9 - 14 and max(s[1], s[3]) <= oy - y * 9 + 14), default=9)
                worst = max(worst, best); n += 1
        out.append((f'{key}: {n} written-dimension window jambs (N/S walls) against Sheet 03 heavy linework', worst <= 0.17, f'worst {worst * 12:.2f} in (tolerance 2 in)'))
    return out

def main():
    pdf = mv.find_pdf(sys.argv[1] if len(sys.argv) > 1 else None)
    buf = io.StringIO(); bad = 0
    def p(*a):
        print(*a); print(*a, file=buf)
    p('MODEL CHECKS')
    for n, good, d in checks() + registration(pdf):
        bad += not good; p('  OK  ' if good else '  FAIL', n, '|', d)
    p('SHEET SCAN (text overlap / text outside border)')
    for name, fig in mv.build(pdf):
        c = collisions(fig); bad += len(c)
        p(f'  {name}: {len(c)} flags')
        for k in c: p('     ', k)
    p(f'TOTAL FLAGS {bad}')
    open(os.path.join(mv.OUT, 'verify_r2.txt'), 'w').write(buf.getvalue())

if __name__ == '__main__':
    main()
