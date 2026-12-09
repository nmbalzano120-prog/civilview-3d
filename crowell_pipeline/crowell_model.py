"""Crowell Residence - single source of truth for geometry.

PLANS  = values written on the 11/23/2026 permit set (Sheets 00-05).
ASSUME = engineering inferences standing in for open RFIs A-01..A-20 (+ S-xx
         supplemental builder/owner defaults).  Edit ASSUME, re-run run_all.py,
         and every drawing and takeoff line follows.
All lengths in decimal feet unless noted.  Origin: outside SW corner of garage,
x east, y north, z = elevation relative to First Floor 0'-0".
"""
import math

def ft(feet=0, inch=0.0):
    return feet + inch / 12.0

def ftin(v, frac=8):
    """decimal feet -> 12'-3 1/2" """
    sign = '-' if v < -1e-9 else ''
    v = abs(v)
    tot = round(v * 12 * frac)
    f, rem = divmod(tot, 12 * frac)
    i, r = divmod(rem, frac)
    s = f"{sign}{f}'-{i}"
    if r:
        g = math.gcd(r, frac)
        s += f" {r//g}/{frac//g}"
    return s + '"'

# ------------------------------------------------------------------ PLANS
PLANS = dict(
    z_tob=ft(13, 8), z_ff=0.0, z_gar=-5.0, z_bsmt=-10.0, z_bfdn=ft(-10, -10),   # Sheet 04 level markers
    t_icf=13.25 / 12,            # Sheet 05 Wall Section 4: 8" core + 2 x 2-5/8" EPS
    gar_w=ft(24, 1), house_w=ft(36, 1), depth=ft(36, 0),   # Sheet 03 view 4, clear inside ICF
    t_sep=6.75 / 12,             # Sheet 03 view 4, garage/house 2x6 wall
    deck_l=ft(37, 9), deck_d=ft(12, 0), deck_stair_w=5.0,  # Sheet 03 view 4
    patio_n=(30.0, ft(8, 1)), patio_e=(ft(12, 1), ft(46, 4)),  # Sheet 03 Basement
    ftg_w=21 / 12, ftg_d=7 / 12,                           # Sheet 02 footer note
    slab_t=5 / 12, loft=(ft(21, 5.25), ft(12, 2.5)),       # Sheet 02 / Sheet 03 Second Floor
    suite_ew=ft(24, 7.75),                                 # Sheet 03 Second Floor
    brg_wall=(ft(7, 11.5), ft(14, 3)),                     # Sheet 03 Basement N-S chain
)
WIN = {  # Sheet 03 Window Schedule: w, h, sill
    'B': (3.0, 5.0, 3.0), 'C': (ft(3, 5), ft(3, 6), ft(3, 4)), 'D': (ft(2, 11.5), ft(4, 11.75), 3.0),
    'E': (ft(8, 10.5), ft(4, 11.75), 3.0), 'I': (ft(2, 11.5), ft(3, 11.75), 3.0), 'J': (ft(4, 11.5), ft(4, 11.75), 3.0)}
DOOR = {  # Sheet 03 Door Schedule: w, h
    '01': (ft(2, 10), ft(6, 8)), '02A': (6.0, ft(6, 8)), '02B': (6.0, ft(6, 8)), '02C': (ft(2, 4), ft(6, 8)),
    '03': (ft(2, 10), ft(6, 8)), '04': (ft(2, 10), ft(6, 8)), '04A': (ft(5, 8), ft(6, 8)), '04B': (ft(5, 8), ft(6, 8)),
    '05': (ft(2, 10), ft(6, 8)), '05A': (5.0, ft(6, 8)), '05B': (5.0, ft(6, 8)), '06': (3.0, ft(6, 8)),
    '06A': (ft(2, 8), ft(6, 8)), '06B': (ft(2, 8), ft(6, 8)), '06C': (ft(2, 8), ft(6, 8)),
    'E01': (3.0, ft(6, 8)), 'E02': (12.0, 10.0), 'E03': (3.0, ft(6, 8)), 'E04': (10.0, ft(6, 8)), 'G01': (3.0, 7.0)}

# ------------------------------------------------------------------ ASSUMED
ASSUME = dict(
    # A-01 roof
    pitch_main=6.0, pitch_cross=8.0, oh_eave=1.5, oh_rake=1.5, heel=1.0,
    # A-02 footings (top of footing elevations) and garage/basement wall
    tof_garage=ft(-8, -5), tof_walkout=ft(-13, -5), tof_mid=ft(-12, -1.5),
    n_low=23.0, n_mid=5.0, s_low=6.0, s_mid=5.0, common_top=0.0,
    # A-03 levels
    z_2f=ft(9, 4), clg_2f=8.0, knee=4.5, clg_1f=ft(8, 7), scissor_pitch=3.0,
    # A-16 LVL line (scaled from Sheet 02 view 2; bays 20'-1" west / 16'-0" east)
    lvl_from_sep=ft(20, 1),
    # A-06 grades (Sheet 04 grade lines, transitions scaled) and site limits
    clear_offset=20.0, overdig=3.0, exist_grade_house=-7.5,
    s_slope=(46.3, 65.7), n_slope=(20.3, 39.1),   # S: x from W face; N: dist from E face
    # A-07 slabs
    ins_layers_bsmt=1, ins_layers_gar=2, mesh_sheet_sf=50.0,
    # A-09 / A-10 framing above ICF
    gable_stud_oc=16.0, truss_oc=24.0, overframe_oc=16.0,
    # A-12 / A-13 chimney chase
    chase_w=6.0, chase_proj=1.0, chase_x0=62.9375 - 11.3, chase_top=18.0, flue_top=22.0,
    # S-xx supplemental
    icf_block_sf=48 * 16 / 144, vert_oc=16.0, horiz_oc=16.0, vert_lap=2.0,
    part_stud_oc=16.0, riser_max=7.75,
)

def geom():
    P, A = PLANS, ASSUME
    g = dict(P); g.update(A)
    t = P['t_icf']
    g['L'] = t + P['gar_w'] + P['deck_l']                 # 62'-11 1/4" out-to-out E-W
    g['D'] = P['depth'] + 2 * t                           # 38'-2 1/2" out-to-out N-S
    g['x_sep0'] = t + P['gar_w']; g['x_sep1'] = g['x_sep0'] + P['t_sep']
    g['x_e_in'] = g['L'] - t
    g['y_ridge'] = g['D'] / 2
    sm, sc = A['pitch_main'] / 12, A['pitch_cross'] / 12
    g['sm'], g['sc'] = sm, sc
    g['fm'] = math.hypot(1, sm); g['fc'] = math.hypot(1, sc)
    g['z_roof_wall'] = P['z_tob'] + A['heel']             # top of roof at outside wall face
    g['z_ridge'] = g['z_roof_wall'] + sm * g['y_ridge']
    g['z_eave'] = g['z_roof_wall'] - sm * A['oh_eave']
    # north cross gable over the loft (21'-5 1/4" out-to-out, west wall over sep wall)
    g['xg0'] = g['x_sep0'] + P['t_sep'] / 2; g['xg1'] = g['xg0'] + P['loft'][0]
    g['xgc'] = (g['xg0'] + g['xg1']) / 2; g['ghw'] = P['loft'][0] / 2
    g['z_gridge'] = g['z_ridge']                          # cross ridge level with main ridge (ASSUMED)
    g['z_gwall'] = g['z_gridge'] - sc * g['ghw']          # top of cross roof at its side walls
    g['z_geave'] = g['z_gridge'] - sc * (g['ghw'] + A['oh_eave'])
    g['z_gplate'] = g['z_gwall'] - A['heel']
    g['y_valley_end'] = g['y_ridge'] + (sc / sm) * (g['ghw'] + A['oh_eave'])
    g['z_clg2'] = A['z_2f'] + A['clg_2f']
    return g

G = geom()

def roof_main_z(y):
    """top-of-roof elevation of the main gable at plan y"""
    return G['z_ridge'] - G['sm'] * abs(y - G['y_ridge'])

def grade_south(x):
    a, b = G['s_slope']
    return -5.0 if x <= a else (-10.0 if x >= b else -5.0 - 5.0 * (x - a) / (b - a))

def grade_north(x):
    d = G['L'] - x; a, b = G['n_slope']
    return -10.0 if d <= a else (-5.0 if d >= b else -10.0 + 5.0 * (d - a) / (b - a))

def tof_south(x):
    """top of footing under the south wall at plan x (ASSUMED steps)"""
    if x < G['x_sep0']: return G['tof_garage']
    d = G['L'] - x
    return G['tof_walkout'] if d <= G['s_low'] else (G['tof_mid'] if d <= G['s_low'] + G['s_mid'] else G['z_bfdn'])

def tof_north(x):
    if x < G['x_sep0']: return G['tof_garage']
    d = G['L'] - x
    return G['tof_walkout'] if d <= G['n_low'] else (G['tof_mid'] if d <= G['n_low'] + G['n_mid'] else G['z_bfdn'])

# exterior openings: (mark, kind, face, centre along face [plan coord], sill z, w, h)
def openings():
    o = []
    def w(mark, face, c, z0): o.append((mark, 'win', face, c, z0, WIN[mark][0], WIN[mark][1]))
    def d(mark, face, c, z0): o.append((mark, 'door', face, c, z0, DOOR[mark][0], DOOR[mark][1]))
    L, D, t = G['L'], G['D'], G['t_icf']
    for c in (28.6 + 1.4, 35.8 + 1.4, 46.3 + 1.4): w('D', 'S', c, 3.0)
    d('E01', 'S', 43.8, 0.0); d('E02', 'S', 13.25, -5.0)
    for c in (3.3, 13.26, 19.4, 30.3, 34.8): w('D', 'N', L - c, 3.0)
    for c in (47.35, 57.45): w('D', 'N', L - c, -2.0)
    for c in (3.3, 13.26): w('D', 'N', L - c, -7.0)
    for c in (-5.38, 0, 5.38): w('I' if c else 'J', 'N', G['xgc'] + (c * (2.48 + 0.25 + 1.48) / 5.38 if c else 0), G['z_2f'] + 3.0)
    w('C', 'E', 6.8, ft(3, 4)); w('E', 'E', 27.33, 3.0); d('E04', 'E', 8.5, -10.0)
    w('B', 'E', 24.4, -7.0); w('B', 'E', 27.4, -7.0)
    yN = D - t                                             # inside north face
    for k in range(3): w('D', 'W', yN - (ft(6, 4) + WIN['D'][0] / 2 + 8.0 * k), -2.0)   # 6'-4" / 8'-0" / 8'-0" chain
    d('E03', 'W', t + ft(1, 10) + 1.5, -5.0)
    wd = WIN['D'][0]
    for c in (-(0.667 + 1.5 * wd + 0.25), -(0.667 + wd / 2), 0.667 + wd / 2, 0.667 + 1.5 * wd + 0.25):
        w('D', 'W', D / 2 + c, G['z_2f'] + 3.0)            # 1'-4" between pairs (Sheet 03), double 2x6 in pair
    return o

OPEN = openings()
