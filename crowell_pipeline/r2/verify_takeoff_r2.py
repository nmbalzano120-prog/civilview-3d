"""Phase 3 checks on the r2 takeoff workbook.  Writes outputs/verify_takeoff_r2.txt.
Independent of make_takeoff_r2.build_lines: hand formulas are typed here from the plans."""
import os, sys, math, glob, openpyxl
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import crowell_model_r2 as M
OUT = os.path.join(HERE, 'outputs', 'Crowell_Residence_Takeoff_WITH_ASSUMPTIONS_r2.xlsx')
DRAFT = [p for p in sorted(glob.glob(os.path.join(HERE, '..', 'inputs', '*Takeoff*.xlsx')))][0]
R1 = os.path.join(HERE, '..', 'outputs', 'Crowell_Residence_Takeoff_WITH_ASSUMPTIONS.xlsx')
lines = []; flags = 0
def chk(name, good, detail=''):
    global flags
    flags += 0 if good else 1
    lines.append(f"  {'OK  ' if good else 'FAIL'} {name} | {detail}")

wb = openpyxl.load_workbook(OUT); ws = wb['Takeoff detail']; d0 = openpyxl.load_workbook(DRAFT)['Takeoff detail']
rows = {ws.cell(r, 1).value: r for r in range(4, ws.max_row + 1) if ws.cell(r, 1).value}
g = lambda lid, c: ws.cell(rows[lid], c).value
log = {wb['Assumptions_Log'].cell(r, 1).value for r in range(5, wb['Assumptions_Log'].max_row + 1)}

# 1 no prices
priced = [lid for lid, r in rows.items() if ws.cell(r, 12).value not in (None, '')]
chk('No unit price entered on any line', not priced, f'{len(rows)} lines, {len(priced)} priced')
sm = wb['Summary']; sp = [r for r in range(4, 25) if isinstance(sm.cell(r, 6).value, (int, float))]
chk('No price typed on the Summary tab', not sp)
# 2 From plans / Alternate lines identical to the draft, cell for cell
diff = []
for r in range(4, d0.max_row + 1):
    lid = d0.cell(r, 1).value
    if lid and d0.cell(r, 14).value in ('From plans', 'Alternate'):
        for c in range(1, 19):
            if d0.cell(r, c).value != ws.cell(rows[lid], c).value: diff.append((lid, c))
n_fp = sum(1 for r in range(4, d0.max_row + 1) if d0.cell(r, 14).value in ('From plans', 'Alternate'))
chk("'From plans' and 'Alternate' lines unchanged from the draft", not diff, f'{n_fp} lines compared, {len(diff)} cells differ')
# 3 formulas preserved
f0 = sum(1 for row in d0.iter_rows() for c in row if isinstance(c.value, str) and c.value.startswith('='))
f1 = sum(1 for row in ws.iter_rows() for c in row if isinstance(c.value, str) and c.value.startswith('='))
chk('Formulas on Takeoff detail preserved', f0 == f1, f'{f0} in draft, {f1} in r2')
# 4 every line has a source; every assumed line names log IDs that exist; every held line names what it waits on
nosrc = [l for l in rows if g(l, 6) in (None, '', 'None')]
pop = [l for l in nosrc if g(l, 11) not in (None, '')]
chk('Every populated line cites a sheet or, where the plans are silent, a log ID', all((g(l, 18) or '').startswith('ASSUMED [') for l in pop), f"no sheet at all: {' '.join(nosrc)}; of these populated on log A-05 only: {' '.join(pop)}")
bad = []
for l in rows:
    if g(l, 14) == 'Assumed (verify w/ EOR)':
        note = g(l, 18) or ''
        ids = note[note.find('[') + 1:note.find(']')].split(', ') if note.startswith('ASSUMED [') else []
        if not ids or any(i not in log for i in ids): bad.append(l)
chk('Every assumed line names Assumptions_Log IDs that exist', not bad, ' '.join(bad))
held = [l for l in rows if g(l, 11) in (None, '')]
chk('Every held line names the item it waits on', all(g(l, 15) for l in held), f'{len(held)} held')
# 5 hand checks (formulas typed here from the plans / log)
ft = M.ft; L = ft(62, 11.25); D = ft(38, 2.5)
def close(a, b, tol=0.01): return abs(a - b) <= tol
h1 = (ft(37, 2.375) * 2 + ft(37, 1.25) + 36.0) * (21 / 12) * (7 / 12) / 27
chk('Hand check F01 footing concrete (S-02 21"x7")', close(g('F01', 8), h1, 0.01), f"{g('F01', 8)} vs {h1:.3f} CY")
xg0, xg1 = ft(25, 1.25), ft(47, 8.625)
h2 = math.ceil(xg0 * 12 / 24 + 1) + math.ceil((L - xg1) * 12 / 24 + 1)
chk('Hand check R01 trusses (S-02 view 4 zones, 24" o.c. S-05)', g('R01', 8) == h2, f"{g('R01', 8)} vs {h2}")
w = (xg1 - xg0) / 2 + 1.5; plan = (L + 3) * (D + 3); cross = 2 * ((D / 2 + 1.5) * w - (8 / 6) / 2 * w * w)
h3 = (plan * math.hypot(1, .5) + cross * (math.hypot(1, 8 / 12) - math.hypot(1, .5))) / 100
chk('Hand check R05 roofing squares (A-01a/b/c, D-06)', close(g('R05', 8), h3, 0.005), f"{g('R05', 8)} vs {h3:.3f} SQ")
h4 = 36.0 * ft(24, 1) * (5 / 12) / 27
chk('Hand check F22 garage slab (S-02, S-03 v4)', close(g('F22', 8), h4, 0.01), f"{g('F22', 8)} vs {h4:.3f} CY")
chk('FR10 = joist lines counted on S-02 view 3 x 2', g('FR10', 8) == 26, str(g('FR10', 8)))
# 6 schedule counts
wins = sum(g(l, 8) for l in rows if l.startswith('W01'))
chk('Windows on the takeoff = S-03 schedule (26)', wins == 26, str(wins))
doors = sum(g(l, 8) for l in rows if l.startswith('DT1') or l.startswith('DT2')) + g('GA1', 8)
chk('Doors on the takeoff = S-03 schedule (20)', doors == 20, str(doors))
# 7 order qty = net x (1 + waste), EA rounded up
wrong = []
for l in rows:
    n, wst, o = g(l, 8), g(l, 10), g(l, 11)
    if isinstance(n, (int, float)) and isinstance(o, (int, float)):
        e = n * (1 + (wst or 0) / 100)
        if g(l, 9) == 'EA': e = math.ceil(e - 1e-9)
        if abs(e - o) > 0.011: wrong.append(l)
chk('Order qty = net x (1 + waste %), EA rounded up', not wrong, ' '.join(wrong))
# 8 r1 workbook untouched and changes listed
ch = wb['Changes_r2']; listed = {ch.cell(r, 1).value for r in range(4, ch.max_row + 1)}
w1 = openpyxl.load_workbook(R1)['Takeoff detail']; o1 = {w1.cell(r, 1).value: w1.cell(r, 8).value for r in range(4, w1.max_row + 1)}
moved = {l for l in rows if isinstance(o1.get(l), (int, float)) and isinstance(g(l, 8), (int, float)) and abs(o1[l] - g(l, 8)) > 5e-4}
chk('Every quantity that differs from r1 is on the Changes_r2 tab with a reason', moved <= listed and all(ch.cell(r, 9).value for r in range(4, ch.max_row + 1)), f'{len(moved)} lines moved')
lines.insert(0, 'TAKEOFF r2 CHECKS'); lines.append(f'TOTAL FLAGS {flags}')
open(os.path.join(HERE, 'outputs', 'verify_takeoff_r2.txt'), 'w').write('\n'.join(lines) + '\n')
print('\n'.join(lines))
