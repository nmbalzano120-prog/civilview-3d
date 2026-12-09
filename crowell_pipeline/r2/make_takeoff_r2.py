#!/usr/bin/env python3
"""Crowell Residence takeoff, r2.

Same job as the r1 make_takeoff.py, rebuilt on crowell_model_r2.py so the takeoff and the
r2 drawings share one geometry model.  'From plans' lines, every formula and the NBT 265.054
section structure of the draft workbook are left untouched.  Held lines are populated from the
Assumptions_Log (A-xx, S-xx) and the r2 rows (D-xx).  Every change from r1 is listed on the
Changes_r2 tab with the sheet that proves it.  No prices are entered.
"""
import sys, os, math, glob, datetime
import numpy as np
import fitz
import openpyxl
from openpyxl.styles import PatternFill, Font, Alignment, Border, Side
from openpyxl.utils import get_column_letter
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import crowell_model_r2 as M2
from crowell_model_r2 import WIN, ftin, ft, grade_south, grade_north, tof_south, tof_north, SCALED, COUNTED, DRAW_LOG

# ---- adapter: the r2 model under the names the takeoff uses
G = dict(M2.G); PLANS = dict(M2.PLANS); PLANS['loft'] = PLANS['loft_clear']
G['fm'] = math.hypot(1, G['sm']); G['fc'] = math.hypot(1, G['sc'])
G['z_gplate'] = G['z_gwall'] - G['heel']; G['y_valley_end'] = G['y_valley']
OPEN = [(o['mark'], o['kind'], o['face'], o['c'], o['z0'], o['w'], o['h']) for o in M2.OPEN]
DOOR = {  # S-03 Door Schedule: w, h (all 20 doors)
    '01': (ft(2, 10), ft(6, 8)), '02A': (6.0, ft(6, 8)), '02B': (6.0, ft(6, 8)), '02C': (ft(2, 4), ft(6, 8)),
    '03': (ft(2, 10), ft(6, 8)), '04': (ft(2, 10), ft(6, 8)), '04A': (ft(5, 8), ft(6, 8)), '04B': (ft(5, 8), ft(6, 8)),
    '05': (ft(2, 10), ft(6, 8)), '05A': (5.0, ft(6, 8)), '05B': (5.0, ft(6, 8)), '06': (3.0, ft(6, 8)),
    '06A': (ft(2, 8), ft(6, 8)), '06B': (ft(2, 8), ft(6, 8)), '06C': (ft(2, 8), ft(6, 8)),
    'E01': (3.0, ft(6, 8)), 'E02': (12.0, 10.0), 'E03': (3.0, ft(6, 8)), 'E04': (10.0, ft(6, 8)), 'G01': (3.0, 7.0)}
# takeoff-only assumptions (not needed by the drawings); log ID in the comment
TK = dict(
    common_top=0.0,                                                # A-02d
    scissor_pitch=3.0,                                             # A-03e
    lvl_from_sep=ft(20, 1),                                        # A-16
    clear_offset=20.0, overdig=3.0, exist_grade_house=-7.5,        # A-06b
    ins_layers_bsmt=1, ins_layers_gar=2, mesh_sheet_sf=50.0,       # A-07
    gable_stud_oc=16.0, truss_oc=24.0, overframe_oc=16.0,          # A-09, A-08, A-10
    icf_block_sf=48 * 16 / 144, vert_oc=16.0, horiz_oc=16.0, vert_lap=2.0,   # S-01
    part_stud_oc=16.0, riser_max=7.75,                             # S-02, S-03
)
ASSUME = dict(M2.ASSUME); ASSUME.update(TK); G.update(TK)

OUT = os.path.join(HERE, 'outputs')
R1_XLSX = os.path.join(HERE, '..', 'outputs', 'Crowell_Residence_Takeoff_WITH_ASSUMPTIONS.xlsx')
STATUS = 'Assumed (verify w/ EOR)'
TODAY = datetime.date.today().isoformat()
L, D, T = G['L'], G['D'], G['t_icf']
ceil = lambda v: int(math.ceil(v - 1e-9))

# ------------------------------------------------------------------ assumptions log
# id: (RFI topic, parameter, value carried, basis)
LOG = {
 'A-01a': ('A-01 Roof', 'Main roof pitch', '6:12', 'User default; Sheet 04 gable linework scales to about 6.3:12'),
 'A-01b': ('A-01 Roof', 'North cross-gable pitch', '8:12', 'User default; cross ridge set level with the main ridge so the valleys meet the ridge as drawn on Sheet 02 Roof Plan'),
 'A-01c': ('A-01 Roof', 'Eave and rake overhang', "1'-6\" (horizontal)", 'User default; Sheet 02 roof outline scales to about 1\'-6" at the eaves'),
 'A-01d': ('A-01 Roof', 'Heel: top of roof above Top of Blocks at outside wall face', "1'-0\"", f"2x8 sleeper + raised heel + 5/8\" sheathing -> ridge {ftin(G['z_ridge'])}"),
 'A-02a': ('A-02 Footings', 'Garage top of footing (W, N, S frost walls)', ftin(G['tof_garage']), 'Bottom of 7" footing 48" below -5\'-0" grade (Sheet 02 Criteria F: 42" min.)'),
 'A-02b': ('A-02 Footings', 'Walkout top of footing (E wall, east end of N and S walls)', ftin(G['tof_walkout']), 'Bottom of footing 48" below -10\'-0" walkout grade'),
 'A-02c': ('A-02 Footings', 'Footing steps', f"N wall: east {ftin(G['n_low'])} low, next {ftin(G['n_mid'])} at {ftin(G['tof_mid'])}; S wall: east {ftin(G['s_low'])} low, next {ftin(G['s_mid'])} at {ftin(G['tof_mid'])}; 2 steps each wall + 2 each at the garage/house line = 8",
           'Keeps 42"-48" cover under the Sheet 04 grade lines; elsewhere T/FTG -10\'-10" per Sheet 04'),
 'A-02d': ('A-02 Footings', 'Garage/basement wall', '8" core ICF, T/FTG -10\'-10" to First Floor 0\'-0"; 2x6 studs above (Sheet 02)', 'Retains the 5\'-0" garage/basement level change'),
 'A-03a': ('A-03 Levels', 'Second-floor finished floor', ftin(G['z_2f']), 'Suite and loft window sills on Sheet 04 (about 12\'-4") less the 3\'-0" schedule sill'),
 'A-03b': ('A-03 Levels', 'Second-floor flat ceiling', "8'-0\" above floor", 'User default'),
 'A-03c': ('A-03 Levels', 'Knee walls', "4'-6\"", 'User default; equals ICF above the 2nd floor (13\'-8" - 9\'-4" = 4\'-4") + 2x8 sleeper'),
 'A-03d': ('A-03 Levels', 'First-floor flat ceiling / partition height', ftin(ASSUME['clg_1f']), '2nd floor 9\'-4" less 2x8 joists, subfloor and GWB'),
 'A-03e': ('A-03 Levels', 'Scissor-truss ceiling pitch (great room)', '3:12', 'Half the 6:12 top chord'),
 'A-04':  ('A-04 2nd-floor dims', 'Suite and loft outline', "Suite 24'-7 3/4\" (= 24'-1\" + 6 3/4\" wall) x 36'-0\"; loft 21'-5 1/4\" x 12'-2 1/2\" clear inside (S-03 Second Floor)", 'First-floor 24\'-1" governs; suite east wall sits over the garage/house wall. Outside faces of the loft are D-06'),
 'A-05':  ('A-05 MEP', 'MEP scope', 'Design-build by the subs; one system each carried as a count only', 'No MEP design in the set'),
 'A-06a': ('A-06 Site/grades', 'Finished grades', "-5'-0\" south and west, -10'-0\" along the north/east walkout; transitions scaled from the Sheet 04 grade lines", 'Sheet 04 elevations 1-4'),
 'A-06b': ('A-06 Site/grades', 'Clearing limit / overdig / existing grade at house', f"{ASSUME['clear_offset']:.0f} ft beyond footprint and deck; {ASSUME['overdig']:.0f} ft overdig; existing grade averages {ftin(ASSUME['exist_grade_house'])}", 'Typical working room; no survey tie'),
 'A-07':  ('A-07 Slabs', 'Slab assemblies', '5" 3,500 psi both slabs; 6x6 W2.9xW2.9 WWM in 5x10 sheets; 2" rigid: 1 layer basement (Sheet 05), 2 layers garage (Sheet 02), full coverage; 6 mil VB and 6" #2 stone under the garage too', 'Most complete note for each area'),
 'A-08':  ('A-08 Design values', 'Governing values', '50 psf roof snow (Criteria J), Exposure C, 3,500 psi ICF concrete, 1,500 psf soil', 'Conservative value of each pair; trusses at 24" o.c. (Sheet 05)'),
 'A-09':  ('A-09 Gable walls', 'Frame walls above Top of Blocks', '2x6 @ 16" o.c., 7/16" sheathing, R-21 batts, same siding/WRB', 'Matches the "double 2x6 btw windows" note'),
 'A-10':  ('A-10 Roof framing', 'Centre-section "roof joists"', '2x12 @ 16" o.c., LVL ridge and valleys; trusses @ 24" o.c. elsewhere', 'Sheet 05 truss spacing. Joist size and spacing are not on the plans. r2: Sheet 02 view 4 shows roof joists over the whole centre section, not over-framing on trusses (D-20)'),
 'A-11':  ('A-11 Metal alternate', 'Standing-seam alternate', 'Replaces shingles only; 5/8" ZIP and R-49 stay', 'Same roof area as the base roof'),
 'A-12':  ('A-12 Chase', 'Chimney chase', f"{ftin(ASSUME['chase_w'])} wide x {ftin(ASSUME['chase_proj'])} projection, 2x4 @ 16\", top {ftin(ASSUME['chase_top'])}, flue cap {ftin(ASSUME['flue_top'])}", 'Scaled from Sheet 04 North Elevation / Sheet 05 view 5; flue 2 ft above roof within 10 ft'),
 'A-13':  ('A-13 Interior footings', 'Bearing wall and chase footings', 'Thickened slab 16" x 8" under the 14\'-3" bearing wall + two 24"x24"x12" pads; 21"x7" footing under the chase (8 LF)', 'Typical for the loads shown'),
 'A-14':  ('A-14 Drain stone', 'Drain stone section', '12" x 12" #2 stone around the pipe (Sheet 05 governs)', 'Larger of the two details'),
 'A-15':  ('A-15 Anchors', 'Anchor bolts and hold-downs', '1/2" bolts @ 6\'-0" on the eave walls, @ 32" on both gable-end walls; 8 HDUs', 'Gable ends treated as the high-uplift zones'),
 'A-16':  ('A-16 First-floor framing', 'Hangers, subfloor, LVL line', f"One face-mount hanger at each joist end; 3/4\" T&G subfloor; LVL line {ftin(ASSUME['lvl_from_sep'])} from the garage wall", 'LVL position scaled from Sheet 02 view 2'),
 'A-17':  ('A-17 Loft joists', 'Loft 2x8 joists', 'Run E-W, break over the bath wall below: two 12 ft pieces per line', 'Sheet 02 shows the break at mid-span'),
 'A-18':  ('A-18 Lintels', 'Lintel schedule', 'WIN F = I, WIN G = J; VERIFY rows take the higher bar count; E02 carried like E04', 'Same widths'),
 'A-19':  ('A-19 Garage ceiling', 'Ceiling under the suite', '5/8" Type X GWB', 'Sheet 00 / Sheet 03 and RCNYS R302.6'),
 'A-20':  ('A-20 Deck ledger', 'Deck ledger', '2x10 PT ledger, 1/2" anchors @ 16" into the ICF core', 'Matches the interior ledger note on Sheet 05'),
 'S-01':  ('Supplemental (builder)', 'ICF block and wall bars (B-03)', '48" x 16" block (5.33 SF); #5 vertical @ 16" with 2\'-0" lap; #4 horizontal @ 16"', 'Common 8" core block; RCNYS R608 to confirm'),
 'S-02':  ('Supplemental (builder)', 'Partitions (B-04)', 'Studs @ 16" o.c.; lengths measured from the Sheet 03 heavy wall linework (two faces / 2)', 'Vector linework, 1/8" = 1\'-0"'),
 'S-03':  ('Supplemental (builder)', 'Stairs (B-05, B-06)', 'Risers at 7-3/4" max.: basement 16, garage 8, deck 8, main stair 15', 'RCNYS R311.7'),
 'S-04':  ('Supplemental (owner)', 'Owner-selection lines carried as counts or areas', 'Count or area only; product, type and finish still the owner\'s pick', 'Quantity does not depend on the selection'),
 'S-05':  ('Supplemental (owner)', 'Kitchen cabinets (O-34)', '36" base, 18" backsplash, uppers to 84"; runs scaled from Sheet 03 (D-11)', 'No cabinet plan in the set. Sheet 05 mentions wall-hung cabinets but does not draw them'),
}
for _d in DRAW_LOG:   # r2 rows: id -> (topic, parameter, value, basis)
    LOG[_d[0]] = (_d[1], _d[2], _d[3], _d[4] + f" [r2 sheets: {_d[5]}]")

# ------------------------------------------------------------------ geometry quantities
def partition_lf(pdf):
    """interior partition length (ft) per floor from Sheet 03 heavy linework: both wall faces / 2"""
    page = fitz.open(pdf)[3]; M = page.rotation_matrix
    segs = []
    for g in page.get_drawings():
        if (g.get('width') or 0) < 0.7 or g['type'] not in ('s', 'fs'): continue
        for it in g['items']:
            if it[0] == 'l': segs.append((it[1] * M, it[2] * M))
            elif it[0] in ('re', 'qu'):
                q = it[1].quad if it[0] == 're' else it[1]
                pts = [q.ul, q.ur, q.lr, q.ll, q.ul]
                segs += [(a * M, b * M) for a, b in zip(pts, pts[1:])]
    def total(ox, oy, xa, xb, ya, yb):
        tot = 0.0
        for a, b in segs:
            x0, y0, x1, y1 = (a.x - ox) / 9, (oy - a.y) / 9, (b.x - ox) / 9, (oy - b.y) / 9
            if min(x0, x1) >= xa and max(x0, x1) <= xb and min(y0, y1) >= ya and max(y0, y1) <= yb:
                ln = math.hypot(x1 - x0, y1 - y0)
                if ln >= 0.4 and (abs(x1 - x0) < 0.02 or abs(y1 - y0) < 0.02): tot += ln
        return tot / 2
    first = total(1561.7, 533.5, G['x_sep1'] + 0.1, G['x_e_in'] - 0.1, T + 0.1, D - T - 0.1)
    second = total(704.3, 1299.6, T + 0.1, G['x_e_in'] - 0.1, T + 0.1, D - T - 0.1)
    return round(first, 1), round(second, 1)

def integ(f, a, b, n=20000):
    xs = np.linspace(a, b, n + 1)
    return float(np.trapezoid([f(x) for x in xs], xs))

def quantities(pdf):
    q = {}
    A = ASSUME
    # --- ICF wall segments: (length on wall centreline, top of footing, top of wall)
    nS = PLANS['house_w'] + T / 2 + PLANS['t_sep']          # 37.198 as on F01
    eW = PLANS['depth'] + T                                  # 37.104
    gN = PLANS['gar_w'] + T / 2                              # 24.635
    house = [('N low', A['n_low'], G['tof_walkout'], G['z_tob']), ('N mid', A['n_mid'], G['tof_mid'], G['z_tob']),
             ('N', nS - A['n_low'] - A['n_mid'], G['z_bfdn'], G['z_tob']),
             ('S low', A['s_low'], G['tof_walkout'], G['z_tob']), ('S mid', A['s_mid'], G['tof_mid'], G['z_tob']),
             ('S', nS - A['s_low'] - A['s_mid'], G['z_bfdn'], G['z_tob']),
             ('E', eW, G['tof_walkout'], G['z_tob']), ('garage/basement', PLANS['depth'], G['z_bfdn'], A['common_top'])]
    garage = [('W', eW, G['tof_garage'], G['z_tob']), ('N', gN, G['tof_garage'], G['z_tob']), ('S', gN, G['tof_garage'], G['z_tob'])]
    q['house_segs'], q['garage_segs'] = house, garage
    def is_gar(o): return o[2] == 'W' or (o[2] in 'NS' and o[3] < G['x_sep0'])
    icf_op = [o for o in OPEN if o[4] < G['z_tob'] - 1.5]      # second-floor units sit in the frame gables
    q['op_house'] = [o for o in icf_op if not is_gar(o)]; q['op_gar'] = [o for o in icf_op if is_gar(o)]
    q['op_frame'] = [o for o in OPEN if o not in icf_op]
    area = lambda ops: sum(o[5] * o[6] for o in ops)
    q['opa_house'], q['opa_gar'], q['opa_frame'] = area(q['op_house']), area(q['op_gar']), area(q['op_frame'])
    q['icf_house_gross'] = sum(l * (zt - zb) for _, l, zb, zt in house); q['icf_gar_gross'] = sum(l * (zt - zb) for _, l, zb, zt in garage)
    q['icf_house'] = q['icf_house_gross'] - q['opa_house']; q['icf_gar'] = q['icf_gar_gross'] - q['opa_gar']
    # --- exposed (siding) and buried (waterproofing) areas from the grade lines
    xs0 = G['x_sep0']
    q['sid_gar'] = integ(lambda x: G['z_tob'] - grade_south(x), 0, xs0) + integ(lambda x: G['z_tob'] - grade_north(x), 0, xs0) + D * (G['z_tob'] + 5) - q['opa_gar']
    q['sid_house'] = integ(lambda x: G['z_tob'] - grade_south(x), xs0, L) + integ(lambda x: G['z_tob'] - grade_north(x), xs0, L) + D * (G['z_tob'] + 10) - q['opa_house']
    wp_s = integ(lambda x: max(0, grade_south(x) - tof_south(x)), xs0, L); wp_n = integ(lambda x: max(0, grade_north(x) - tof_north(x)), xs0, L)
    wp_e = D * (-10 - G['tof_walkout']); sub_gar = -5 - PLANS['slab_t'] - 4 / 12 - 0.5
    wp_c = PLANS['depth'] * (sub_gar - G['z_bfdn'])
    q['wp'] = (wp_s, wp_n, wp_e, wp_c)
    # --- roof
    oe, orr = A['oh_eave'], A['oh_rake']; w = G['ghw'] + oe
    q['plan_main'] = (L + 2 * orr) * (D + 2 * oe)
    q['plan_cross'] = 2 * ((D + oe - G['y_ridge']) * w - (G['sc'] / G['sm']) / 2 * w * w)
    q['roof_sf'] = q['plan_main'] * G['fm'] + q['plan_cross'] * (G['fc'] - G['fm'])
    q['valley'] = math.sqrt(w ** 2 + ((G['sc'] / G['sm']) * w) ** 2 + (G['sc'] * w) ** 2)
    q['cross_ridge'] = D + oe - G['y_ridge']
    q['cross_eave'] = D + oe - G['y_valley_end']
    q['eave_s'] = L + 2 * orr; q['eave_n'] = L + 2 * orr - 2 * w
    q['rake_main'] = 4 * (D / 2 + oe) * G['fm']; q['rake_cross'] = 2 * w * G['fc']
    # --- frame walls above Top of Blocks
    tri = 0.5 * D * (G['sm'] * D / 2)
    gw_ = 2 * G['ghw']; gab_n = gw_ * (G['z_gplate'] - G['z_tob']) + 0.5 * gw_ * (G['sc'] * G['ghw'])
    side_h = G['z_gwall'] - G['z_roof_wall']; side = 2 * 0.5 * side_h * (side_h / G['sm'])
    q['gable_parts'] = (tri, tri, gab_n, side); q['gable_gross'] = 2 * tri + gab_n + side
    # --- ceilings
    run8 = (A['clg_2f'] - A['knee']) / G['sm']
    q['run8'] = run8
    q['clg_suite'] = PLANS['suite_ew'] * (2 * run8 * G['fm'] + PLANS['depth'] - 2 * run8)
    q['clg_house'] = PLANS['house_w'] * PLANS['depth'] * math.hypot(1, A['scissor_pitch'] / 12)
    q['part1'], q['part2'] = partition_lf(pdf)
    # --- roof framing zones (S-02 view 4, D-20)
    q['zone_w'] = G['xg0']; q['zone_e'] = L - G['xg1']; q['zone_c'] = G['xg1'] - G['xg0']
    q['nt_w'] = ceil(q['zone_w'] * 12 / A['truss_oc'] + 1); q['nt_e'] = ceil(q['zone_e'] * 12 / A['truss_oc'] + 1)
    q['nj_c'] = ceil(q['zone_c'] * 12 / A['overframe_oc'] + 1)
    q['nj_x'] = ceil(q['cross_ridge'] * 12 / A['overframe_oc'] + 1)
    q['side_wall'] = D - (G['y_ridge'] + (G['sc'] / G['sm']) * G['ghw'])
    q['nj_side'] = ceil(q['side_wall'] * 12 / A['overframe_oc'] + 1)
    return q

def fnum(v, n=3): return f"{v:.{n}f}"

def build_lines(q):
    """line id -> (net qty, math text, [assumption ids], note)"""
    A = ASSUME; R = {}
    def put(i, net, mathtxt, ids, note): R[i] = (net, mathtxt, ids, note)
    hw, dp, gw = PLANS['house_w'], PLANS['depth'], PLANS['gar_w']
    slab_b, slab_g = hw * dp, gw * dp
    # ---------------- Site
    co = A['clear_offset']; cw, cd = L + 2 * co, D + PLANS['deck_d'] + 2 * co
    put('S01', cw * cd, f"({fnum(L)} + 2 x {co:g}) ft x ({fnum(D)} + {PLANS['deck_d']:g} deck + 2 x {co:g}) ft", ['A-06b'], 'Clearing limit 20 ft beyond the footprint and deck on all sides.')
    od = A['overdig']; bw = hw + 2 * T + 2 * od; bd = D + 2 * od
    sub_b = -10 - PLANS['slab_t'] - 2 / 12 - 0.5; dep = A['exist_grade_house'] - sub_b
    low_run = (dp + T) + A['n_low'] + A['n_mid'] + A['s_low'] + A['s_mid']
    tr = low_run * 3.0 * (sub_b - (G['tof_walkout'] - PLANS['ftg_d']))
    ex_h = (bw * bd * dep + tr) / 27
    put('S02', ex_h, f"[({fnum(bw)} x {fnum(bd)} ft incl. {od:g} ft overdig) x {fnum(dep)} ft (existing {ftin(A['exist_grade_house'])} to subgrade {ftin(sub_b)}) + walkout footing trench {fnum(low_run)} LF x 3 ft x {fnum(sub_b-(G['tof_walkout']-PLANS['ftg_d']))} ft] / 27",
        ['A-06b', 'A-02b', 'A-02c'], 'Bank measure, no swell. Rock excavation not included (B-17).')
    gper = (dp + T) + 2 * (gw + T / 2); tdep = -5 - (G['tof_garage'] - PLANS['ftg_d']); sdep = PLANS['slab_t'] + 4 / 12 + 0.5
    ex_g = (gper * 4.0 * tdep + slab_g * sdep) / 27
    put('S03', ex_g, f"[frost-wall trench {fnum(gper)} LF x 4 ft x {fnum(tdep)} ft + slab subgrade {fnum(slab_g,1)} SF x {fnum(sdep)} ft] / 27", ['A-06b', 'A-02a', 'A-07'], 'Trench from -5\'-0" grade to bottom of footing.')
    bf_g = gper * (4.0 * tdep - T * (tdep - PLANS['ftg_d']) - PLANS['ftg_w'] * PLANS['ftg_d']) / 27
    hper = 2 * (hw + T + PLANS['t_sep']) + D
    bf_h = (hper * od * dep + 0.7 * tr) / 27
    put('S04', bf_g + bf_h, f"garage trench less wall and footing {fnum(bf_g,2)} CY + house overdig {fnum(hper)} LF x {od:g} ft x {fnum(dep)} ft / 27 + 70% of walkout trench = {fnum(bf_h,2)} CY", ['A-06b', 'A-02a', 'A-02b'], 'Compacted in place; import/export not split.')
    foot = L * D
    put('S05', cw * cd - foot, f"clearing {fnum(cw*cd,1)} SF - footprint {fnum(foot,1)} SF", ['A-06b'], 'Disturbed area less the building footprint.')
    put('S06', cw + cd, f"{fnum(cw)} + {fnum(cd)} (north and east, downhill sides of the clearing limit)", ['A-06a', 'A-06b'], 'Silt fence on the two downhill sides.')
    put('S07', 1, '1 counted (Sheet 01 proposed well location)', ['S-04'], 'Count only; depth, pump and tank are O-05.')
    put('S08', 1, '1 counted (Sheet 01 existing septic tank and field)', ['S-04'], 'Assumes reuse of the existing system with one new connection (O-04).')
    # ---------------- Foundation
    put('F05', 8, '2 steps N wall + 2 steps S wall + 2 x 2 at the garage/house line', ['A-02c'], f"Steps of about {ftin(G['tof_mid']-G['tof_walkout'])} between {ftin(G['z_bfdn'])}, {ftin(G['tof_mid'])} and {ftin(G['tof_walkout'])}; garage at {ftin(G['tof_garage'])}.")
    def segtxt(segs): return ' + '.join(f"{fnum(l)} x {fnum(zt-zb)}" for _, l, zb, zt in segs)
    put('F06', q['icf_house'], f"[{segtxt(q['house_segs'])}] = {fnum(q['icf_house_gross'],1)} SF gross - {fnum(q['opa_house'],1)} SF openings ({len(q['op_house'])} units)", ['A-02b', 'A-02c', 'A-02d'],
        "Length x (Top of Blocks 13'-8\" - top of footing) by segment: N low, N mid, N, S low, S mid, S, E, garage/basement wall (to 0'-0\").")
    put('F07', q['icf_gar'], f"[{segtxt(q['garage_segs'])}] = {fnum(q['icf_gar_gross'],1)} SF gross - {fnum(q['opa_gar'],1)} SF openings ({len(q['op_gar'])} units)", ['A-02a'], "W, N, S walls from T/FTG to Top of Blocks 13'-8\".")
    bsf = A['icf_block_sf']
    put('F08', ceil(q['icf_house'] / bsf), f"{fnum(q['icf_house'],1)} SF / {fnum(bsf)} SF per block, round up", ['S-01', 'A-02b', 'A-02c', 'A-02d'], 'Straight-block equivalent; corner blocks to the ICF maker\'s layout (B-03).')
    put('F09', ceil(q['icf_gar'] / bsf), f"{fnum(q['icf_gar'],1)} SF / {fnum(bsf)} SF per block, round up", ['S-01', 'A-02a'], 'Straight-block equivalent (B-03).')
    put('F10', q['icf_house'] * (8 / 12) / 27, f"{fnum(q['icf_house'],1)} SF x 8/12 ft / 27", ['A-02b', 'A-02c', 'A-02d', 'A-08'], '8" core, 3,500 psi carried.')
    put('F11', q['icf_gar'] * (8 / 12) / 27, f"{fnum(q['icf_gar'],1)} SF x 8/12 ft / 27", ['A-02a', 'A-08'], '8" core, 3,500 psi carried.')
    def vbars(segs): return sum(ceil(l * 12 / A['vert_oc'] + 1) * ((zt - zb) + A['vert_lap']) for _, l, zb, zt in segs)
    put('F12', vbars(q['house_segs']), 'sum over wall segments of (L x 12 / 16 + 1, round up) bars x (wall height + 2.0 ft lap)', ['S-01', 'A-02b', 'A-02c', 'A-02d'], '#5 vertical @ 16" o.c.')
    put('F13', vbars(q['garage_segs']), 'sum over wall segments of (L x 12 / 16 + 1, round up) bars x (wall height + 2.0 ft lap)', ['S-01', 'A-02a'], '#5 vertical @ 16" o.c.')
    hb = sum(l * ceil((zt - zb) * 12 / A['horiz_oc']) for _, l, zb, zt in q['house_segs'] + q['garage_segs'])
    put('F14', hb, 'sum over all house and garage wall segments of L x (height x 12 / 16, round up) courses', ['S-01', 'A-02a', 'A-02b', 'A-02c', 'A-02d'], '#4 horizontal, one bar per 16" course; house and garage together.')
    sched = {'B': (2, 1, 1), 'C': (2, 1, 1), 'D': (2, 1, 1), 'E': (3, 2, 2), 'E01': (2, 1, 1), 'E03': (2, 1, 1), 'E04': (3, 2, 2), 'E02': (3, 2, 2)}
    lint = 0.0
    for o in q['op_house'] + q['op_gar']:
        b, t_, tr_ = sched[o[0]]; wdt, hgt = o[5], o[6]
        lint += (b + t_) * (wdt + 4) + tr_ * (2 * (hgt + 4) + (wdt + 4) * (2 if o[1] == 'win' else 1))
    put('F15', lint, f"{len(q['op_house'])+len(q['op_gar'])} ICF openings: (bottom + top bars) x (width + 4 ft) + trim bars x [2 jambs x (height + 4 ft) + header (+ sill at windows) x (width + 4 ft)]", ['A-18'],
        'Bars per the Sheet 02 schedule with the higher count on VERIFY rows; E02 carried like E04 until the ICF maker/PE design (B-10). Second-floor units are in frame walls.')
    ab = 2 * ceil(L * 12 / 72 + 1) + 2 * ceil(D * 12 / 32 + 1)
    put('F16', ab, f"2 eave walls x (({fnum(L)} ft x 12 / 72) + 1, round up) + 2 gable walls x (({fnum(D)} ft x 12 / 32) + 1, round up)", ['A-15'], 'On the 2x8 sleeper at Top of Blocks.')
    put('F17', 8, '4 gable-wall ends + 2 cross-gable ends + 2 separation-wall ends', ['A-15'], 'No braced-wall plan in the set.')
    put('F19', 113.708 * 1.0 / 27, '113.708 LF (F18) x 1.0 SF (12" x 12") / 27', ['A-14'], 'Pipe displacement not deducted.')
    wp = q['wp']
    put('F20', sum(wp), f"S {fnum(wp[0],1)} + N {fnum(wp[1],1)} + E {fnum(wp[2],1)} + garage side of the garage/basement wall {fnum(wp[3],1)} SF (grade line - top of footing, integrated along each wall)", ['A-06a', 'A-02b', 'A-02c', 'A-02d'],
        'Below-grade faces of the basement walls only; garage frost walls not coated.')
    put('F23', ceil(slab_b * A['ins_layers_bsmt'] / 32), f"{fnum(slab_b,1)} SF x {A['ins_layers_bsmt']} layer / 32 SF per 4x8 sheet, round up", ['A-07'], '2" rigid, full coverage.')
    put('F24', ceil(slab_g * A['ins_layers_gar'] / 32), f"{fnum(slab_g,1)} SF x {A['ins_layers_gar']} layers / 32 SF per 4x8 sheet, round up", ['A-07'], '2" rigid, full coverage.')
    put('F26', slab_g, f"{fnum(gw)} ft x {fnum(dp)} ft", ['A-07'], '6 mil poly under the garage slab.')
    put('F27', ceil(slab_b / A['mesh_sheet_sf']), f"{fnum(slab_b,1)} SF / 50 SF per 5x10 sheet, round up", ['A-07'], '6x6 W2.9xW2.9; laps are in the waste %.')
    put('F28', ceil(slab_g / A['mesh_sheet_sf']), f"{fnum(slab_g,1)} SF / 50 SF per 5x10 sheet, round up", ['A-07'], '6x6 W2.9xW2.9; laps are in the waste %.')
    put('F30', slab_g * 0.5 / 27, f"{fnum(gw)} x {fnum(dp)} ft x 6.000/12 ft / 27", ['A-07'], '#2 crushed stone, 6".')
    bl = PLANS['brg_wall'][1]
    put('F31', (bl * (16 / 12) * (8 / 12) + 2 * 2 * 2 * 1) / 27, f"({fnum(bl)} ft x 16/12 x 8/12 + 2 pads x 2 x 2 x 1 ft) / 27", ['A-13'], 'Thickened slab under the bearing wall plus two beam-post pads.')
    cl = A['chase_w'] + 2 * A['chase_proj']
    put('F32', cl * PLANS['ftg_w'] * PLANS['ftg_d'] / 27, f"{fnum(cl)} LF x 21/12 x 7/12 / 27", ['A-13', 'A-12'], 'Footing only; chase walls above are framed (FR21).')
    # ---------------- Exterior walls
    gp = q['gable_parts']
    put('X01', q['sid_house'], f"house walls, grade line to Top of Blocks integrated along S, N and E = {fnum(q['sid_house']+q['opa_house'],1)} SF - {fnum(q['opa_house'],1)} SF openings", ['A-06a'], 'Area only; siding type is O-21.')
    put('X02', q['sid_gar'], f"garage walls, grade line to Top of Blocks along S, N and W = {fnum(q['sid_gar']+q['opa_gar'],1)} SF - {fnum(q['opa_gar'],1)} SF openings", ['A-06a'], 'Area only; siding type is O-21.')
    put('X03', q['gable_gross'] - q['opa_frame'], f"W gable {fnum(gp[0],1)} + E gable {fnum(gp[1],1)} + N cross gable {fnum(gp[2],1)} + cross-gable side walls {fnum(gp[3],1)} - {fnum(q['opa_frame'],1)} SF openings", ['A-01a', 'A-01b', 'A-01d', 'A-09'], 'Gable triangles above 13\'-8".')
    wrb = q['sid_house'] + q['opa_house'] + q['sid_gar'] + q['opa_gar'] + q['gable_gross']
    put('X04', wrb, f"gross above-grade wall: house {fnum(q['sid_house']+q['opa_house'],1)} + garage {fnum(q['sid_gar']+q['opa_gar'],1)} + gables {fnum(q['gable_gross'],1)} SF", ['A-06a', 'A-09', 'A-01a'], 'Openings not deducted (wrap returns).')
    cz = [G['z_tob'] - grade_south(0), G['z_tob'] - grade_north(0), G['z_tob'] - grade_north(L), G['z_tob'] - grade_south(L), 2 * (A['chase_top'] + 10)]
    put('X05', sum(cz), f"SW {fnum(cz[0],2)} + NW {fnum(cz[1],2)} + NE {fnum(cz[2],2)} + SE {fnum(cz[3],2)} + 2 chase corners {fnum(cz[4],2)}", ['A-06a', 'A-12'], 'One corner board per outside corner, grade to Top of Blocks.')
    trim = sum((2 * (o[5] + o[6]) if o[1] == 'win' else 2 * o[6] + o[5]) for o in OPEN)
    put('X06', trim, '26 windows x 2 x (w + h) + 4 exterior doors x (2h + w), sizes from the Sheet 03 schedules', ['S-04'], 'Perimeter only; trim style is O-21.')
    eaves = q['eave_s'] + q['eave_n'] + 2 * q['cross_eave']; rakes = q['rake_main'] + q['rake_cross']
    put('X07', eaves + rakes, f"eaves S {fnum(q['eave_s'])} + N {fnum(q['eave_n'])} + cross-gable 2 x {fnum(q['cross_eave'])} + rakes main {fnum(q['rake_main'])} + cross {fnum(q['rake_cross'])}", ['A-01a', 'A-01b', 'A-01c'], 'Rakes measured on the slope.')
    put('X08', (eaves + rakes) * A['oh_eave'], f"({fnum(eaves)} + {fnum(rakes)}) LF x 1.5 ft", ['A-01c'], 'Vented soffit at eaves, closed at rakes.')
    chase_sf = cl * (G['z_tob'] + 10) + (2 * A['chase_w'] + 2 * A['chase_proj']) * (A['chase_top'] - G['z_tob'])
    put('X09', chase_sf, f"{fnum(cl)} ft (3 sides) x {fnum(G['z_tob']+10)} ft (-10'-0\" to 13'-8\") + 4 sides {fnum(2*A['chase_w']+2*A['chase_proj'])} ft x {fnum(A['chase_top']-G['z_tob'])} ft above the eave", ['A-12'], 'Cladding type is O-21.')
    # ---------------- Framing
    put('FR05', 37 * 2 * 2, '37 joist lines (FR01, FR02) x 2 bays x 2 ends', ['A-16'], 'Face-mount hanger at the ledger and at the LVL; size to the joist option picked (B-13).')
    put('FR06', (16 + 0.25 + 0.5) + (8 + 0.25 + 0.5), '(16.000 + 0.250 + 0.500) + (8.000 + 0.250 + 0.500)', ['S-04'], '5-1/4"x14" at 16\'-9" and 5-1/4"x7-1/4" at 8\'-9": clear spans plus 3" and 6" bearing (Sheet 02). PE to confirm (B-08).')
    put('FR08', ceil(slab_b / 32), f"{fnum(slab_b,1)} SF / 32 SF per sheet, round up", ['A-16'], '3/4" T&G, 4x8.')
    put('FR09', ceil(dp * 12 / 16 + 1), f"(({fnum(dp)}) ft x 12 / 16 in + 1) = {dp*12/16+1:.2f}, round up", ['A-04', 'A-03a'], f"TJI 560 spanning E-W 24'-1\" clear; order 26 ft lengths. PE package (B-08). Sheet 02 view 3 draws {COUNTED['tji_suite_drawn']} lines.")
    lj = COUNTED['loft_joist_lines']
    put('FR10', lj * 2, f"{lj} joist lines counted on Sheet 02 view 3 x 2 pieces", ['A-17', 'D-21'], f"2x8 x 12 ft, two per line. Spacing x the written loft depth gives {ceil(PLANS['loft'][1]*12/16+1)} lines; the plan draws {lj} (D-21).")
    sf2 = PLANS['suite_ew'] * dp + PLANS['loft'][0] * PLANS['loft'][1]
    put('FR11', ceil(sf2 / 32), f"({fnum(PLANS['suite_ew'])} x {fnum(dp)} + {fnum(PLANS['loft'][0])} x {fnum(PLANS['loft'][1])}) = {fnum(sf2,1)} SF / 32, round up", ['A-04'], '48/24 T&G.')
    put('FR12', q['part1'], f"{q['part1']:.1f} LF measured from Sheet 03 First Floor heavy wall linework (both faces / 2)", ['S-02', 'A-03d'], f"Partitions {ftin(A['clg_1f'])} high; studs @ 16\": about {ceil(q['part1']*12/16)} plus corners.")
    put('FR13', q['part2'], f"{q['part2']:.1f} LF measured from Sheet 03 Second Floor heavy wall linework (both faces / 2)", ['S-02', 'A-03b', 'A-04'], 'Includes the suite/loft wall over the garage/house wall. Studs @ 16".')
    put('FR14', q['gable_gross'], f"W gable 0.5 x {fnum(D)} x {fnum(G['sm']*D/2)} = {fnum(gp[0],1)} + E gable {fnum(gp[1],1)} + N cross gable {fnum(gp[2],1)} + side walls {fnum(gp[3],1)}", ['A-01a', 'A-01b', 'A-01d', 'A-03a', 'A-09'], 'Gross frame-wall area above Top of Blocks; 2x6 @ 16".')
    put('FR15', ceil(q['gable_gross'] / 32), f"{fnum(q['gable_gross'],1)} SF / 32 SF per sheet, round up", ['A-09', 'A-01a'], '7/16" wall sheathing.')
    put('FR19', 1, f"1 stair: {ftin(G['z_2f'])} rise x 12 / 7.75 = {G['z_2f']*12/7.75:.2f}, so 15 risers / 14 treads", ['A-03a', 'S-03'], '3 stringers; 36" min. width.')
    put('FR18', 1, '1 stair: 120 / 7.75 = 15.48, so 16 risers / 15 treads', ['S-03'], 'Rise from Sheet 04 (-10\'-0" to 0\'-0").')
    put('FR20', 1, '1 stair: 60 / 7.75 = 7.74, so 8 risers / 7 treads', ['S-03'], 'Rise from Sheet 04 (-5\'-0" to 0\'-0").')
    cst = ceil(cl * 12 / 16 + 1); lifts = ceil((A['chase_top'] + 10) / 10)
    put('FR21', cst * lifts, f"(({fnum(cl)} ft x 12 / 16) + 1, round up) = {cst} studs x {lifts} lifts of 10 ft (-10'-0\" to {ftin(A['chase_top'])})", ['A-12'], '2x4 x 10 ft; plates and fire blocking extra.')
    put('FR22', 2 * PLANS['suite_ew'], f"2 x {fnum(PLANS['suite_ew'])} (north and south sides of the suite)", ['A-03c', 'A-04'], 'The 4\'-6" knee wall is the ICF up to Top of Blocks plus the 2x8 sleeper; length is for the sleeper and wall finish, no separate stud wall.')
    # ---------------- Roof
    nt = q['nt_w'] + q['nt_e']; nr = q['nj_x']; nc = q['nj_c']
    put('R01', nt, f"west zone (({fnum(q['zone_w'])} ft x 12 / 24) + 1, round up) = {q['nt_w']} + east zone (({fnum(q['zone_e'])} ft x 12 / 24) + 1, round up) = {q['nt_e']}", ['A-08', 'A-10', 'A-01a', 'D-06', 'D-20'],
        'Sheet 02 view 4: trusses west and east of the cross gable only; the centre section is roof joists (R02). West zone angle/scissor profile, east zone scissor, per the maker (B-09). 6:12, 38\'-2 1/2" span, 1\'-6" tails.')
    put('R02', 2 * nc + 2 * nr, f"centre section {fnum(q['zone_c'])} ft: (x 12 / 16 + 1, round up) = {nc} south-slope joists + {nc} north-slope jacks to the valleys + cross gable (({fnum(q['cross_ridge'])} ft ridge x 12 / 16) + 1, round up) = {nr} per side x 2", ['A-01b', 'A-10', 'D-06', 'D-20'],
        f"2x12 carried; size and spacing are not on the plans. South-slope joists {fnum((D/2+A['oh_eave'])*G['fm'],1)} ft on the slope; cross-gable joists up to {fnum((G['ghw']+A['oh_eave'])*G['fc'],1)} ft.")
    put('R03', q['zone_c'] + q['cross_ridge'] + 2 * q['valley'], f"main ridge over the centre section {fnum(q['zone_c'])} + cross ridge {fnum(q['cross_ridge'])} + 2 valleys x {fnum(q['valley'])}", ['A-01a', 'A-01b', 'A-10', 'D-06', 'D-20'], 'Main ridge outside the centre section is in the trusses.')
    put('R04', ceil(q['roof_sf'] / 32), f"{fnum(q['roof_sf'],1)} SF roof / 32 SF per sheet, round up", ['A-01a', 'A-01b', 'A-01c', 'A-11'], '5/8" ZIP.')
    rm = f"[main ({fnum(L+2*A['oh_rake'])} x {fnum(D+2*A['oh_eave'])}) = {fnum(q['plan_main'],1)} SF plan x {G['fm']:.4f} (6/12) + cross gable {fnum(q['plan_cross'],1)} SF plan x ({G['fc']:.4f} - {G['fm']:.4f})] / 100"
    put('R05', q['roof_sf'] / 100, rm, ['A-01a', 'A-01b', 'A-01c'], f"Roof surface {q['roof_sf']:.1f} SF.")
    put('R06', q['roof_sf'] / 100, rm, ['A-01a', 'A-01b', 'A-01c', 'A-11'], 'Same area as R05; panel replaces shingles only.')
    put('R07', q['roof_sf'] / 100, rm, ['A-01a', 'A-01b', 'A-01c'], 'Full coverage; type is B-01.')
    put('R08', eaves + 2 * q['valley'], f"eaves {fnum(eaves)} + 2 valleys x {fnum(q['valley'])}", ['A-01a', 'A-01b', 'A-01c'], 'Run length; rows needed to reach 24" inside the wall line are B-01.')
    put('R09', eaves + rakes, f"eaves {fnum(eaves)} + rakes {fnum(rakes)}", ['A-01a', 'A-01b', 'A-01c'], 'Same run as the fascia.')
    put('R10', L + q['cross_ridge'] - A['oh_eave'], f"main ridge {fnum(L)} + cross ridge {fnum(q['cross_ridge']-A['oh_eave'])}", ['A-01a', 'A-01b'], 'Continuous ridge vent over the conditioned length.')
    put('R11', 2 * q['valley'] + 2 * (G['z_gwall'] - G['z_roof_wall']) / G['sm'] * G['fm'] + (A['chase_w'] + 2 * 2.0), f"2 valleys x {fnum(q['valley'])} + cross-gable side-wall step flashing 2 x {fnum((G['z_gwall']-G['z_roof_wall'])/G['sm']*G['fm'])} + chase {fnum(A['chase_w']+4)}", ['A-01a', 'A-01b', 'A-12'], 'Valley metal plus step flashing.')
    put('R12', nt * 2 + nc + 2 * q['nj_side'], f"{nt} trusses x 2 bearings + {nc} centre-section joists at the south wall + cross-gable joists on the side walls 2 x (({fnum(q['side_wall'])} ft x 12 / 16) + 1, round up) = {2*q['nj_side']}", ['A-08', 'A-10', 'D-20'], 'One H2.5A per bearing on an exterior wall. Joists that end at the ridge or a valley are not counted.')
    # ---------------- Gutters
    put('G01', q['eave_s'] + q['eave_n'], f"S eave {fnum(q['eave_s'])} + N eave {fnum(q['eave_n'])}", ['A-01c', 'A-01b'], 'Cross-gable eaves drain to the valleys.')
    dsl = (G['z_tob'] + 5) * 2 + (G['z_tob'] + 10) * 2 + (G['z_tob'] + 7.5) * 2
    put('G02', 6, '4 corners + 2 at the cross gable', ['A-01c', 'A-06a'], f"About {dsl:.0f} LF of downspout in total (eave to grade).")
    # ---------------- Insulation
    ic = q['clg_suite'] + q['clg_house']
    it = f"suite {fnum(PLANS['suite_ew'])} x (2 x {fnum(q['run8'])} x {G['fm']:.4f} + {fnum(dp-2*q['run8'])}) = {fnum(q['clg_suite'],1)} + house {fnum(hw)} x {fnum(dp)} x 1.0308 (3:12 scissor) = {fnum(q['clg_house'],1)}"
    put('I01', ic, it, ['A-01a', 'A-03b', 'A-03c', 'A-03e', 'A-11'], 'Ceiling surface, sloped and flat.')
    put('I02', ic, it, ['A-01a', 'A-03b', 'A-03c', 'A-03e'], 'Same area as I01.')
    put('I03', q['gable_gross'] - q['opa_frame'], f"{fnum(q['gable_gross'],1)} SF frame walls - {fnum(q['opa_frame'],1)} SF openings", ['A-09', 'A-03a'], 'R-21 in 2x6 cavities.')
    put('I04', 0, 'none: second floor at 9\'-4" sits inside the ICF, below Top of Blocks', ['A-03a'], 'No exterior rim to insulate.')
    put('I05', slab_g, f"{fnum(gw)} ft x {fnum(dp)} ft", ['A-04'], 'R-30 in the I-joist bays over the garage (floor over a space that may go unheated).')
    # ---------------- Heating/cooling, equipment (counts)
    for i, t_ in (('EQ4', 'water heater'), ('H03', 'heat source for the radiant slabs'), ('H04', 'heating system for the first and second floors'), ('H05', 'cooling system'), ('H06', 'whole-house mechanical ventilation system'), ('H07', 'fuel supply')):
        put(i, 1, f"1 counted ({t_})", ['A-05'], 'Design-build: count only, size and type by the sub and owner.')
    put('FB6', 1, '1 lot: 3 baths + kitchen + laundry + future basement bath stub', ['A-05'], 'Design-build rough-in, carried as one lot.')
    put('E02', 1, '1 counted (service, panel and meter)', ['A-05'], '200 A carried until the electrician sizes it (O-03).')
    # ---------------- Finished floors and bath
    put('FB2', slab_b, f"{fnum(hw)} ft x {fnum(dp)} ft", ['S-04'], 'Clear inside the ICF, partitions and stair opening not deducted; type by room is O-37.')
    put('FB3', sf2, f"suite {fnum(PLANS['suite_ew'])} x {fnum(dp)} + loft {fnum(PLANS['loft'][0])} x {fnum(PLANS['loft'][1])}", ['A-04'], 'Includes floor under the knee-wall slopes; type is O-37.')
    put('FB5', 12, '3 toilets + 4 lavatories + 2 tubs + 2 showers + 1 kitchen sink', ['S-04'], 'Counted from the Sheet 03 fixture symbols (manual count); models are O-36.')
    # ---------------- Interior walls
    h1 = A['clg_1f']; dr1 = sum(DOOR[k][0] * DOOR[k][1] for k in ('01', '02A', '02B', '02C', '03', '04', '04A', '04B', '05', '05A', '05B'))
    dr2 = sum(DOOR[k][0] * DOOR[k][1] for k in ('06', '06A', '06B', '06C'))
    op1 = sum(o[5] * o[6] for o in q['op_house'] if o[4] >= 0)
    e_avg = G['z_tob'] + (A['scissor_pitch'] / 12) * (dp / 2) / 2
    iw1 = q['part1'] * 2 * h1 - 2 * dr1 + 2 * hw * G['z_tob'] + dp * e_avg + dp * h1 - op1
    put('IW1', iw1, f"partitions {q['part1']:.1f} LF x 2 sides x {fnum(h1)} - doors 2 x {fnum(dr1,1)} + N and S ICF 2 x {fnum(hw)} x {fnum(G['z_tob'])} + E ICF {fnum(dp)} x {fnum(e_avg)} avg + garage/house wall {fnum(dp)} x {fnum(h1)} - openings {fnum(op1,1)}", ['A-03d', 'A-03e', 'S-02'], '1/2" GWB; first-floor faces only.')
    gshape = dp * A['clg_2f'] - 2 * 0.5 * q['run8'] * (A['clg_2f'] - A['knee'])
    loftw = 2 * (PLANS['loft'][0] + PLANS['loft'][1]) * A['clg_2f']
    iw2 = q['part2'] * 2 * A['clg_2f'] - 2 * dr2 + 2 * PLANS['suite_ew'] * A['knee'] + 2 * gshape + loftw - q['opa_frame']
    put('IW2', iw2, f"partitions {q['part2']:.1f} LF x 2 x 8.000 - doors 2 x {fnum(dr2,1)} + knee walls 2 x {fnum(PLANS['suite_ew'])} x 4.500 + W and E end walls 2 x {fnum(gshape,1)} + loft walls {fnum(loftw,1)} - openings {fnum(q['opa_frame'],1)}", ['A-03b', 'A-03c', 'A-04', 'S-02'], '1/2" GWB.')
    put('IW3', PLANS['loft'][0] * PLANS['loft'][1], f"{fnum(PLANS['loft'][0])} ft x {fnum(PLANS['loft'][1])} ft (under the loft)", ['A-04', 'A-03d'], 'Flat first-floor ceiling under the loft only.')
    put('IW4', ic, it, ['A-01a', 'A-03b', 'A-03c', 'A-03e', 'A-04'], 'Same surface as I01 (suite slopes and flat, scissor ceiling).')
    hb_ = 10 - 1.0; opb = sum(o[5] * o[6] for o in q['op_house'] if o[4] < -5)
    put('IW5', (2 * hw + 2 * dp) * hb_ - opb, f"(2 x {fnum(hw)} + 2 x {fnum(dp)}) ft x {fnum(hb_)} ft - {fnum(opb,1)} SF openings", ['S-04'], '1/2" GWB on the ICF faces only (foam must be covered, Sheet 05); a finished basement (O-08) adds partitions and ceiling.')
    put('IW6', slab_g, f"{fnum(gw)} ft x {fnum(dp)} ft", ['A-19'], '5/8" Type X.')
    hg = G['z_2f'] - 1.5 - 0.0625 + 5
    put('IW7', dp * hg - DOOR['G01'][0] * DOOR['G01'][1], f"{fnum(dp)} ft x {fnum(hg)} ft (garage slab to underside of I-joists) - door G01 21.0 SF", ['A-03a', 'A-02d'], 'Garage side; the house side is in IW1 and the suite side in IW2.')
    put('IW8', (2 * gw + dp) * hg - q['opa_gar'], f"(2 x {fnum(gw)} + {fnum(dp)}) ft x {fnum(hg)} ft - {fnum(q['opa_gar'],1)} SF openings", ['S-04', 'A-03a'], '1/2" GWB carried on the garage ICF faces (O-12 may change the finish).')
    # ---------------- Doors and trim
    put('DT1G', 1, '1 counted', ['S-04'], 'Carried as double sliding wood doors to match 02A (type blank on the schedule).')
    put('DT1H', 1, '1 counted', ['S-04'], 'Carried as a single interior wood door (type blank on the schedule).')
    put('DT3', 20, '20 doors on the Sheet 03 schedule', ['S-04'], 'One hardware set per door; function and finish are O-23.')
    intd = ['01', '02A', '02B', '02C', '03', '04', '04A', '04B', '05', '05A', '05B', '06', '06A', '06B', '06C', 'G01']
    cas = sum(2 * (2 * DOOR[k][1] + DOOR[k][0]) for k in intd) + sum((2 * DOOR[k][1] + DOOR[k][0]) for k in ('E01', 'E03', 'E04')) + sum(2 * (o[5] + o[6]) for o in OPEN if o[1] == 'win')
    put('DT4', cas, '16 interior doors x 2 sides x (2h + w) + 3 exterior doors x (2h + w) + 26 windows x 2 x (w + h)', ['S-04'], 'Interior casing; style is O-39.')
    base = 2 * (q['part1'] + q['part2']) + 2 * hw + 2 * dp + 2 * PLANS['suite_ew'] + dp - sum(2 * DOOR[k][0] for k in intd)
    put('DT5', base, f"2 x ({q['part1']:.1f} + {q['part2']:.1f}) LF partitions + first-floor ICF 2 x {fnum(hw)} + 2 x {fnum(dp)} + suite 2 x {fnum(PLANS['suite_ew'])} + {fnum(dp)} - door widths", ['S-02', 'S-04'], 'Style is O-39.')
    put('DT6', 1, '1 main stair: 14 treads, 15 risers, one handrail, guard at the loft edge', ['A-03a', 'S-03'], 'Finish is O-40.')
    # ---------------- Fireplaces
    put('FP1', 1, '1 counted (Sheet 05 view 5)', ['S-04'], 'Make and model are O-35.')
    put('FP2', A['flue_top'] - 3.0, f"{ftin(A['flue_top'])} cap - 3'-0\" insert collar", ['A-12'], 'Listed chimney for the insert picked.')
    put('FP3', (A['chase_w'] + 0.5) * 1.667, f"{fnum(A['chase_w']+0.5)} ft x 1.667 ft", ['A-12', 'S-04'], 'Hearth 20" deep across the chase; material is O-35.')
    # ---------------- Porch
    put('P02', 4, '4 counted (Sheet 02 view 1)', ['S-03'], '6x6 PT, about 4\'-1" grade to beam: order 8 ft posts. East post is longer where grade falls.')
    put('P05', PLANS['deck_l'], f"{fnum(PLANS['deck_l'])}", ['A-20'], f"2x10 PT; {ceil(PLANS['deck_l']*12/16+1)} anchors @ 16\".")
    put('P08', 1, '1 stair: 60 / 7.75 = 7.74, so 8 risers / 7 treads, 5\'-0" wide', ['S-03'], '4 stringers; guards both sides.')
    pa = PLANS['patio_n'][0] * PLANS['patio_n'][1] + PLANS['patio_e'][0] * (PLANS['patio_e'][1] - PLANS['patio_n'][1])
    put('P11', pa, f"{fnum(PLANS['patio_n'][0])} x {fnum(PLANS['patio_n'][1])} + {fnum(PLANS['patio_e'][0])} x {fnum(PLANS['patio_e'][1]-PLANS['patio_n'][1])}", ['S-04'], 'Patio area for base and mesh; spec is B-11.')
    # ---------------- Misc
    K = SCALED; e_run, s_run = K['k_e_run'], K['k_s_run'] - K['k_ref_gap']
    base_e = e_run - K['k_range_w'] - K['k_dw_w']; base_lf = base_e + s_run + K['k_pen_len']
    up_lf = (e_run - K['k_range_w'] - WIN['C'][0]) + K['k_s_run']
    put('M01', base_lf + up_lf, f"base: east run {fnum(e_run,2)} - range {fnum(K['k_range_w'],2)} - DW {fnum(K['k_dw_w'],2)} = {fnum(base_e,2)} + south run {fnum(K['k_s_run'],2)} - REF {fnum(K['k_ref_gap'],2)} = {fnum(s_run,2)} + peninsula {fnum(K['k_pen_len'],2)} = {fnum(base_lf,2)} LF; uppers: east run less range and WIN C {fnum(e_run-K['k_range_w']-WIN['C'][0],2)} + south run {fnum(K['k_s_run'],2)} = {fnum(up_lf,2)} LF", ['S-05', 'D-11'],
        'Kitchen only; vanities not included. Runs measured on the Sheet 03 First Floor counter linework; the corner is counted once. Upper cabinets are not drawn anywhere in the set.')
    ct_runs = e_run - K['k_range_w'] + s_run; ct = ct_runs * K['k_ctr_d'] + K['k_pen_len'] * K['k_pen_d']
    put('M02', ct, f"wall runs ({fnum(e_run,2)} - range {fnum(K['k_range_w'],2)} + {fnum(s_run,2)}) = {fnum(ct_runs,2)} LF x {fnum(K['k_ctr_d'],2)} ft + peninsula {fnum(K['k_pen_len'],2)} x {fnum(K['k_pen_d'],2)} ft", ['S-05', 'D-11'], 'Kitchen only. Peninsula at its drawn depth; no overhang is shown on the plans.')
    put('M04', 1, '1 counted', ['S-04'], '22" x 30" insulated hatch carried.')
    for i in ROOF_LINES + ('R10',):          # every line that follows the cross-gable width carries D-06
        if 'D-06' not in R[i][2]: R[i][2].append('D-06')
    return R

# ------------------------------------------------------------------ why each r2 value differs from r1
ROOF_LINES = ('X03', 'X04', 'X07', 'X08', 'FR14', 'FR15', 'R04', 'R05', 'R06', 'R07', 'R08', 'R09', 'R10', 'R11', 'G01', 'I03')
WHY = {
 '*roof': ("Cross gable is 22'-7 3/8\" out-to-out, not 21'-5 1/4\". r1 took the loft's interior dimension as the outside width.", "S-03 Second Floor: 21'-5 1/4\" is dimensioned inside the loft walls. Outside faces are scaled (D-06), so the value stays blue."),
 'R01': ("Trusses cover only the zones west and east of the cross gable. r1 counted trusses along the full 62'-11 1/4\".", 'S-02 view 4: ROOF TRUSSES BY MANUFACTURER dimensioned over the west and east zones; centre section labelled ROOF JOISTS on both slopes. Zone limits scaled (D-20).'),
 'R02': ('Roof joists frame the whole centre section (south slope, north jacks and the cross gable). r1 counted cross-gable over-framing only.', 'S-02 view 4, four ROOF JOISTS labels over the centre section. Size and spacing are not given (A-10).'),
 'R03': ('Main ridge over the centre section added: there are no trusses there to form it. Valleys and cross ridge follow the D-06 width.', 'S-02 view 4.'),
 'R12': ('Ties follow the corrected truss and roof-joist counts.', 'S-02 Structural Note 4 and view 4.'),
 'FR10': ('13 joist lines in two pieces are drawn. r1 computed 11 lines from the written loft depth.', "S-02 view 3 (count of drawn 2x8 lines). Conflicts with the 12'-2 1/2\" loft depth on S-03 (D-21)."),
 'M01': ('Runs re-measured on the counter linework; corner counted once; unsupported 6 in. deductions removed.', 'S-03 First Floor counter linework (scaled, D-11). No cabinet plan in the set.'),
 'M02': ('Peninsula at its drawn 3.00 ft depth (r1 carried 3.50 ft with an overhang that is not on the plans); runs re-measured.', 'S-03 First Floor counter linework (scaled, D-11).'),
 'SqFt': ("Loft measured to the outside east face of the cross gable. r1 used 21'-5 1/4\" as an out-to-out width.", 'S-03 Second Floor (interior dimension) and D-06.'),
}

# ------------------------------------------------------------------ workbook
BLUE = Font(color='0B2A8A'); FILL = PatternFill('solid', start_color='E8EEF9')
HDR = PatternFill('solid', start_color='1F3864'); THIN = Side(style='thin', color='BBBBBB')

def find_xlsx(arg=None):
    if arg: return arg
    c = [p for p in sorted(glob.glob(os.path.join(HERE, '..', 'inputs', '*Takeoff*.xlsx'))) if 'WITH_ASSUMPTIONS' not in p]
    if not c: sys.exit('takeoff workbook not found - pass its path as the second argument')
    return c[0]

def main(pdf=None, xlsx=None):
    pdf = pdf or sorted(glob.glob(os.path.join(HERE, '..', 'inputs', '*Permit*.pdf')))[0]; xlsx = find_xlsx(xlsx); os.makedirs(OUT, exist_ok=True)
    q = quantities(pdf); R = build_lines(q)
    wb = openpyxl.load_workbook(xlsx)
    ws = wb['Takeoff detail']
    held_before = populated = 0; used = {}; still = []; sect = {}
    for r in range(4, ws.max_row + 1):
        lid = ws.cell(r, 1).value
        if not lid: continue
        sec = ws.cell(r, 2).value
        if ws.cell(r, 11).value in (None, ''):
            held_before += 1
            if lid in R:
                net, mtxt, ids, note = R[lid]
                waste = float(ws.cell(r, 10).value or 0); unit = ws.cell(r, 9).value
                order = net * (1 + waste / 100)
                if unit == 'EA': order = ceil(order)
                old_o = ws.cell(r, 15).value or ''; old_p = ws.cell(r, 16).value or ''; old_r = ws.cell(r, 18).value or ''
                ws.cell(r, 7).value = mtxt
                ws.cell(r, 8).value = round(net, 3) if not float(net).is_integer() else int(net)
                ws.cell(r, 11).value = round(order, 2) if not float(order).is_integer() else int(order)
                ws.cell(r, 14).value = STATUS
                ws.cell(r, 15).value = None
                ws.cell(r, 16).value = '; '.join(x for x in (f"Verify: {old_o}" if old_o else '', old_p) if x)
                txt = '; '.join(f"{i} {LOG[i][1]} = {LOG[i][2]}" for i in ids)
                ws.cell(r, 18).value = f"ASSUMED [{', '.join(ids)}]: {txt}. {note}" + (f" | Was: {old_r}" if old_r else '')
                for c in (7, 8, 11, 14, 16, 18): ws.cell(r, c).font = BLUE
                for c in (8, 11, 14): ws.cell(r, c).fill = FILL
                populated += 1
                for i in ids: used.setdefault(i, []).append(lid)
            else:
                still.append((lid, sec, ws.cell(r, 3).value, ws.cell(r, 15).value))
        sect.setdefault(sec, []).append(r)
    for k, v in {'D-21': ['FR11', 'FB3', 'IW3'], 'D-22': ['FR01', 'FR02', 'FR08'], 'D-16': ['F21', 'F12', 'F13']}.items():
        used.setdefault(k, []).extend(x for x in v if x not in used.get(k, []))
    # titles
    for name in ('Summary', 'Takeoff detail', 'Sq Ft'):
        c = wb[name]['A1']
        if c.value and 'WITH ASSUMPTIONS' not in c.value:
            c.value = f"WITH ASSUMPTIONS r2 {TODAY} (blue lines: verify w/ EOR, see Assumptions_Log; changes from r1 on the Changes_r2 tab). " + c.value
    # Sq Ft: second floor
    sq = wb['Sq Ft']
    for r in range(6, 14):
        if (sq.cell(r, 2).value or '').startswith('Second floor') and sq.cell(r, 4).value in (None, ''):
            x5 = (5.0 - ASSUME['knee']) / G['sm']
            a_s = G['x_sep1'] * (PLANS['depth'] - 2 * x5); lw_ = G['xg1'] - G['x_sep1']; a_l = lw_ * (PLANS['loft'][1] + 5.5 / 12)
            sq.cell(r, 4).value = round(a_s + a_l, 3); sq.cell(r, 3).value = f"=ROUND(D{r},0)"
            sq.cell(r, 6).value = STATUS
            sq.cell(r, 7).value = f"suite {G['x_sep1']:.3f} ft x ({PLANS['depth']:.3f} - 2 x {x5:.3f}) ft + loft {lw_:.3f} ft x {PLANS['loft'][1]+5.5/12:.3f} ft"
            sq.cell(r, 8).value = None
            sq.cell(r, 9).value = ("ASSUMED [A-01a, A-03a, A-03b, A-03c, A-04, D-06]: suite measured from the outside west face to the east face of the garage/house wall; "
                                   f"the strip under 5'-0\" ceiling ({x5:.2f} ft along each knee wall at 6:12) is left out (ANSI Z765); more than half the area is at 7'-0\" or higher. "
                                   f"Loft from the east face of the garage/house wall to the outside east face of the cross gable ({ftin(lw_)}, D-06) x (12'-2 1/2\" + north stud wall). Stair opening and open-to-below left out. | Was: " + (sq.cell(r, 9).value or ''))
            for c in (3, 4, 6, 7, 9): sq.cell(r, c).font = BLUE
            for _k in ('A-04', 'A-03a', 'D-06'): used.setdefault(_k, []).append('Sq Ft 2nd floor')
    # Summary: key quantities and remaining holds
    sm = wb['Summary']
    for r in range(4, 25):
        sec = sm.cell(r, 1).value; rows = sect.get(sec, [])
        parts, holds = [], {}
        for rr in rows:
            k = ws.cell(rr, 11).value
            if k not in (None, ''):
                kk = f"{k:,.2f}".rstrip('0').rstrip('.') if isinstance(k, float) else f"{k:,}"
                tag = ' (alt)' if ws.cell(rr, 14).value == 'Alternate' else (' (assumed)' if ws.cell(rr, 14).value == STATUS else '')
                parts.append(f"{ws.cell(rr, 3).value} {kk} {ws.cell(rr, 9).value}{tag}")
            else:
                for it in str(ws.cell(rr, 15).value or '').split(','):
                    if it.strip(): holds[it.strip()] = holds.get(it.strip(), 0) + 1
        sm.cell(r, 5).value = '; '.join(parts) if parts else 'None yet: every line is held'
        sm.cell(r, 9).value = ', '.join(f"{k} ({v})" for k, v in sorted(holds.items(), key=lambda kv: -kv[1])[:3]) or 'None held'
    # Architect RFI: show what was carried
    ar = wb['Architect RFI']
    ar.cell(3, 13).value = 'Assumed value carried (see Assumptions_Log)'; ar.cell(3, 14).value = 'Lines populated on it'
    for c in (13, 14):
        ar.cell(3, c).font = Font(bold=True, color='FFFFFF'); ar.cell(3, c).fill = HDR; ar.cell(3, c).alignment = Alignment(wrap_text=True, vertical='top')
    ar.column_dimensions['M'].width = 60; ar.column_dimensions['N'].width = 40
    for r in range(4, 24):
        a = ar.cell(r, 1).value
        if not a: continue
        ks = [k for k in LOG if k == a or k.startswith(a) and k[len(a):].isalpha()]
        ar.cell(r, 13).value = '; '.join(f"{LOG[k][1]}: {LOG[k][2]}" for k in ks)
        ln = sorted({x for k in ks for x in used.get(k, [])})
        ar.cell(r, 14).value = ' '.join(ln) if ln else 'No quantity depends on it'
        for c in (13, 14): ar.cell(r, c).font = BLUE; ar.cell(r, c).alignment = Alignment(wrap_text=True, vertical='top')
    # Assumptions_Log tab
    if 'Assumptions_Log' in wb.sheetnames: del wb['Assumptions_Log']
    al = wb.create_sheet('Assumptions_Log', 2)
    al['A1'] = f"Assumptions log - Crowell Residence takeoff, {TODAY}. Every value below stands in for an open RFI and is carried on the blue lines of the Takeoff detail tab and on the r2 drawings A-00..A-11. Rows D-xx were added in r2: positions scaled from permit linework, source conflicts and open items."
    al['A2'] = ("To update when the architect answers: change the value in r2/crowell_model_r2.py and re-run make_views_r2.py and make_takeoff_r2.py; the drawings and every line listed in column F recalculate together. "
                "Record the answer in columns G-H here and on the Architect RFI tab.")
    for c in (al['A1'], al['A2']): c.alignment = Alignment(wrap_text=True, vertical='top')
    al['A1'].font = Font(bold=True, size=12); al.merge_cells('A1:I1'); al.merge_cells('A2:I2'); al.row_dimensions[1].height = 32; al.row_dimensions[2].height = 44
    hdr = ['ID', 'RFI / topic', 'Parameter', 'Assumed value carried', 'Basis for the assumption', 'Takeoff lines using it', 'Lines (count)', "Architect's answer", 'Answer date', 'Status']
    for j, h in enumerate(hdr, 1):
        c = al.cell(4, j, h); c.font = Font(bold=True, color='FFFFFF'); c.fill = HDR; c.alignment = Alignment(wrap_text=True, vertical='top')
    for i, (k, (topic, par, val, basis)) in enumerate(LOG.items(), 5):
        row = [k, topic, par, val, basis, ' '.join(used.get(k, [])) or 'drawings only / no quantity', len(used.get(k, [])), None, None, 'Assumed - verify w/ EOR' if k.startswith('A') else ('Closed - corrected in r2' if k == 'D-17' else 'Open - pending RFI (added in r2)') if k.startswith('D') else 'Assumed - builder/owner to confirm']
        for j, v in enumerate(row, 1):
            c = al.cell(i, j, v); c.alignment = Alignment(wrap_text=True, vertical='top'); c.border = Border(bottom=THIN)
            if j == 4: c.font = Font(color='0B2A8A', bold=True)
    for col, wdt in zip('ABCDEFGHIJ', (8, 22, 36, 58, 58, 46, 8, 30, 12, 26)): al.column_dimensions[col].width = wdt
    al.freeze_panes = 'C5'
    n = 5 + len(LOG) + 1
    al.cell(n, 1, 'Totals').font = Font(bold=True)
    al.cell(n + 1, 1, 'Lines held in the draft'); al.cell(n + 1, 4, held_before)
    al.cell(n + 2, 1, 'Lines populated on assumptions'); al.cell(n + 2, 4, f"=COUNTIF('Takeoff detail'!$N$4:$N$183,\"{STATUS}\")")
    al.cell(n + 3, 1, 'Lines still held (owner/builder selections)'); al.cell(n + 3, 4, f"=COUNTIF('Takeoff detail'!$K$4:$K$183,\"\")")
    al.cell(n + 5, 1, 'Lines still held and why').font = Font(bold=True)
    for j, (lid, sec, item, wait) in enumerate(still, n + 6):
        al.cell(j, 1, lid); al.cell(j, 2, sec); al.cell(j, 3, item); al.cell(j, 4, f"Waiting on {wait}: a selection or a sub's count, not a dimension")
    # Changes_r2 tab: every populated value that differs from the r1 workbook, with the reason
    ch = wb.create_sheet('Changes_r2', 3)
    ch['A1'] = f"Takeoff changes, r1 to r2 ({TODAY}). 'From plans' lines were not changed. Blue = assumed or scaled, pending RFI."; ch['A1'].font = Font(bold=True, size=12)
    hd = ['Line', 'Item', 'Unit', 'r1 net qty', 'r2 net qty', 'Change', 'r1 order qty', 'r2 order qty', 'Why it changed', 'Sheet that proves it', 'Log IDs']
    for j, h in enumerate(hd, 1):
        c = ch.cell(3, j, h); c.font = Font(bold=True, color='FFFFFF'); c.fill = HDR; c.alignment = Alignment(wrap_text=True, vertical='top')
    w1 = openpyxl.load_workbook(R1_XLSX)['Takeoff detail']; old = {w1.cell(r, 1).value: r for r in range(4, w1.max_row + 1) if w1.cell(r, 1).value}
    changes = []; rr = 4
    for r in range(4, ws.max_row + 1):
        lid = ws.cell(r, 1).value
        if not lid or lid not in old: continue
        a, b = w1.cell(old[lid], 8).value, ws.cell(r, 8).value
        if isinstance(a, (int, float)) and isinstance(b, (int, float)) and abs(a - b) > 5e-4:
            why, proof = WHY.get(lid, WHY['*roof'] if lid in ROOF_LINES else ('', ''))
            row = [lid, ws.cell(r, 3).value, ws.cell(r, 9).value, a, b, round(b - a, 3), w1.cell(old[lid], 11).value, ws.cell(r, 11).value, why, proof, ', '.join(R[lid][2]) if lid in R else '']
            for j, v in enumerate(row, 1):
                c = ch.cell(rr, j, v); c.alignment = Alignment(wrap_text=True, vertical='top'); c.border = Border(bottom=THIN)
                if j in (5, 8): c.font = BLUE
            changes.append(row); rr += 1
        elif a != b and not (isinstance(a, (int, float)) and isinstance(b, (int, float))):
            changes.append([lid, ws.cell(r, 3).value, ws.cell(r, 9).value, a, b, 'n/a', None, None, 'status differs', '', ''])
    sq1 = openpyxl.load_workbook(R1_XLSX)['Sq Ft']
    for r in range(6, 14):
        if (sq.cell(r, 2).value or '').startswith('Second floor'):
            row = ['Sq Ft', 'Second floor area', 'SF', sq1.cell(r, 4).value, sq.cell(r, 4).value, round(sq.cell(r, 4).value - sq1.cell(r, 4).value, 3), None, None, WHY['SqFt'][0], WHY['SqFt'][1], 'A-04, D-06']
            for j, v in enumerate(row, 1):
                c = ch.cell(rr, j, v); c.alignment = Alignment(wrap_text=True, vertical='top')
                if j == 5: c.font = BLUE
            changes.append(row); rr += 1
    for col, wdt in zip('ABCDEFGHIJK', (8, 34, 6, 11, 11, 10, 11, 11, 70, 44, 22)): ch.column_dimensions[col].width = wdt
    ch.freeze_panes = 'A4'
    out = os.path.join(OUT, 'Crowell_Residence_Takeoff_WITH_ASSUMPTIONS_r2.xlsx')
    wb.save(out)
    print(f"lines changed from r1: {len(changes)}")
    print(f"held before {held_before} | populated {populated} | still held {len(still)} -> {out}")
    return dict(q=q, R=R, held=held_before, populated=populated, still=still, out=out, src=xlsx, changes=changes)

if __name__ == '__main__':
    main(*(sys.argv[1:3]))
