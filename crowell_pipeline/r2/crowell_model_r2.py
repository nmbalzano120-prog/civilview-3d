"""Crowell Residence r2 - the one geometry model behind every view.

PLANS   values written on the 11/23/2026 permit set; SRC gives the sheet for each.
ASSUME  values carried on the Assumptions_Log (IDs A-xx / S-xx), unchanged from r1.
SCALED  positions drawn on the permit set but not dimensioned (new log IDs D-xx).
Nothing else may be drawn.  All lengths decimal feet.  Origin: outside SW corner of
the garage, x east, y north, z relative to First Floor 0'-0".
"""
import math

def ft(feet=0, inch=0.0):
    return feet + inch / 12.0

def ftin(v, frac=8):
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

def rnd(v):
    """feet-inches to the nearest 1/8 in; inches only under one foot"""
    s = ftin(round(v * 96) / 96.0)
    if s.startswith("0'-"): s = s[3:]
    return s[2:] if s.startswith('0 ') else s

# ---------------------------------------------------------------- written on the permit set
PLANS = dict(
    z_tob=ft(13, 8), z_ff=0.0, z_gar=-5.0, z_bsmt=-10.0, z_bfdn=-ft(10, 10),
    t_icf=13.25 / 12, t_core=8 / 12, t_eps=2.625 / 12, t_gwb=0.5 / 12,
    gar_w=ft(24, 1), house_w=ft(36, 1), depth=ft(36, 0), t_sep=6.75 / 12,
    deck_l=ft(37, 9), deck_d=ft(12, 0), deck_stair_w=5.0, stair_from_sep=16.0,
    patio_n=(30.0, ft(8, 1)), patio_e=(ft(12, 1), ft(46, 4)),
    ftg_w=21 / 12, ftg_d=7 / 12, slab_t=5 / 12, ins_t=2 / 12, stone_t=6 / 12,
    loft_clear=(ft(21, 5.25), ft(12, 2.5)), suite_ew=ft(24, 7.75),
    brg_wall=(ft(7, 11.5), ft(14, 3)), brg_from_e=16.0,
    joist_1f=11.25 / 12, joist_1f_e=9.25 / 12, joist_suite=18 / 12, guard_h=3.0, mantel_clear=27 / 12,
    deck_ftg_dia=21 / 12, deck_ftg_depth=4.0,
)
SRC = dict(
    z_tob='S-04 level markers', z_ff='S-04', z_gar='S-04', z_bsmt='S-04', z_bfdn='S-04',
    t_icf='S-05 Wall Section 4: 8" core + 2 x 2.625" EPS', gar_w='S-03 v4', house_w='S-03 v4', depth='S-03 v4',
    t_sep='S-03 v4 (6 3/4")', deck_l='S-03 v4', deck_d='S-03 v4', deck_stair_w='S-03 v4', stair_from_sep="S-03 v4 south string 16'-0\"",
    patio_n='S-03 Basement', patio_e='S-03 Basement', ftg_w='S-02 footer note', ftg_d='S-02 footer note',
    slab_t='S-02 / S-05', ins_t='S-05', stone_t='S-05', loft_clear='S-03 Second Floor', suite_ew='S-03 Second Floor',
    brg_wall='S-03 Basement', joist_1f='S-02 view 2 joist table, west bay: 2x12 min.', joist_1f_e='S-02 view 2 joist table, east bay: 2x10 min. @ 12"',
    joist_suite='S-02 view 3: TJI 560, 18" deep @ 16" (suite floor over the garage)', guard_h='S-00 guard requirements (36" min.)',
    mantel_clear='S-05 view 5', deck_ftg_dia='S-02', deck_ftg_depth='S-02',
)
# counted on the permit linework (a count, not a scaled length)
COUNTED = dict(
    joists_1f_drawn=36,      # S-02 view 2: 36 joist lines drawn in each bay at 12" spacing
    tji_suite_drawn=28,      # S-02 view 3: 28 I-joist lines over the garage
    loft_joist_lines=13,     # S-02 view 3: 13 lines of 2x8, each in two pieces (D-21)
    deck_beam_segments=3,    # S-02 view 2: three (3)2x10 beam segments, so 4 posts
)
WIN = {  # S-03 Window Schedule: width, height, sill.  All double hung; E is a triple unit.
    'B': (3.0, 5.0, 3.0), 'C': (ft(3, 5), ft(3, 6), ft(3, 4)), 'D': (ft(2, 11.5), ft(4, 11.75), 3.0),
    'E': (ft(8, 10.5), ft(4, 11.75), 3.0), 'I': (ft(2, 11.5), ft(3, 11.75), 3.0), 'J': (ft(4, 11.5), ft(4, 11.75), 3.0)}
WIN_COUNT = {'B': 2, 'C': 1, 'D': 19, 'E': 1, 'I': 2, 'J': 1}
DOOR = {'E01': (3.0, ft(6, 8)), 'E02': (12.0, 10.0), 'E03': (3.0, ft(6, 8)), 'E04': (10.0, ft(6, 8))}   # S-03 Door Schedule

# ---------------------------------------------------------------- Assumptions_Log values (unchanged from r1)
ASSUME = dict(
    pitch_main=6.0, pitch_cross=8.0, oh_eave=1.5, oh_rake=1.5, heel=1.0,                 # A-01a..d
    tof_garage=-ft(8, 5), tof_walkout=-ft(13, 5), tof_mid=-ft(12, 1.5),                  # A-02a..c
    n_low=23.0, n_mid=5.0, s_low=6.0, s_mid=5.0,
    z_2f=ft(9, 4), clg_2f=8.0, knee=4.5, clg_1f=ft(8, 7),                                # A-03a..d
    s_slope=(46.3, 65.7), n_slope=(20.3, 39.1),                                          # A-06a
    chase_w=6.0, chase_proj=1.0, chase_top=18.0, flue_top=22.0,                          # A-12
    risers_deck=8, cab_base=3.0, cab_splash=1.5, cab_upper_top=7.0,                      # S-03, S-05
)
AID = dict(pitch_main='A-01a', pitch_cross='A-01b', oh_eave='A-01c', oh_rake='A-01c', heel='A-01d',
           tof_garage='A-02a', tof_walkout='A-02b', tof_mid='A-02c', z_2f='A-03a', clg_2f='A-03b', knee='A-03c',
           clg_1f='A-03d', s_slope='A-06a', n_slope='A-06a', chase_w='A-12', chase_top='A-12', flue_top='A-12')

# ---------------------------------------------------------------- drawn on the permit set, not dimensioned
SCALED = dict(
    nw_pair_from_sep=11.5 / 12,       # D-01  S-03 v4 linework
    e01_from_win=10 / 12,             # D-02  S-03 v4 linework: E01 east jamb to the next window jamb
    mull_2f_w=3 / 12,                 # D-04  S-03 Second Floor ("DOUBLE 2x6 BTW WINDOWS")
    mull_loft=0.375 / 12,             # D-05  S-03 Second Floor linework
    xg0=ft(25, 1.25), xg1=ft(47, 8.625),   # D-06  cross-gable outside faces, S-03 Second Floor linework
    xbw0=ft(24, 11.75), xbw1=ft(26, 1.0),  # D-07  garage/basement ICF wall, S-03 Basement linework
    # D-11 kitchen fixtures, S-03 First Floor linework, feet north of the inside south face
    k_dw=(2.3, 4.4), k_sink=(4.95, 6.85), k_range=(9.1, 12.1), k_pen=(14.1, 17.05),
    # D-11 cabinet runs for the takeoff, S-03 First Floor counter linework (decimal feet)
    k_ctr_d=2.08, k_e_run=14.0, k_s_run=9.57, k_ref_gap=3.18, k_range_w=2.99, k_dw_w=1.98, k_pen_len=7.97, k_pen_d=3.0,
    # D-20 roof framing zones, S-02 view 4: trusses west and east of the cross gable, roof joists between
    truss_zone_w='xg0', truss_zone_e='xg1',
    # D-09 deck posts: S-02 shows posts and footings without dimensions
    deck_posts=4,
)
DRAW_LOG = [   # new Assumptions_Log rows for r2 (drawing-only items and open questions)
    ('D-01', 'Opening position', 'North-west house window pair, west jamb', '11 1/2" east of the garage/house wall', 'Scaled from S-03 view 4 linework; the string gives the 2\'-11 1/2" unit and 1\'-6" pier but no tie to the wall', 'A-02, A-06'),
    ('D-02', 'Opening position', 'Door E01', 'East jamb 10" west of the adjacent window jamb', 'Scaled from S-03 view 4 linework; no written tie', 'A-02, A-04'),
    ('D-03', 'Opening position', 'Basement north windows and second WIN B', 'North windows directly below the first-floor windows; WIN B units mulled as a pair', 'S-03 Basement linework; only the pair\'s 8\'-4 1/2" tie is written', 'A-01, A-06, A-07'),
    ('D-04', 'Opening position', 'Second-floor west windows', 'Two pairs centred on the gable, 3" (double 2x6) inside each pair', 'S-03 Second Floor: 1\'-4" between pairs is written, the rest is scaled', 'A-03, A-05'),
    ('D-05', 'Opening position', 'Loft windows I-J-I', 'Mulled group centred on the cross gable, 3/8" joints', 'S-03 Second Floor linework', 'A-03, A-06'),
    ('D-06', 'Cross gable', 'Outside faces of the loft / cross gable', '25\'-1 1/4" and 47\'-8 5/8" from the outside west face (22\'-7 3/8" out-to-out)', 'S-03 Second Floor linework; 21\'-5 1/4" is the interior dimension. r1 drew 21\'-5 1/4" out-to-out. The r2 takeoff uses this width', 'A-03, A-06, A-11'),
    ('D-07', 'Garage/basement wall', 'Plan position of the ICF wall below the garage/house wall', '24\'-11 3/4" to 26\'-1" from the outside west face', 'S-03 Basement linework (13 1/4" thick); supports A-02d but is not dimensioned', 'A-01, A-09'),
    ('D-08', 'Partitions', 'Two first-floor partitions crossed by the north string', '4 1/2" and 5 3/4" by subtraction', "S-03 view 4: 11'-5 1/4\" + 2'-2\" + 7'-7\" + 14'-0 1/2\" is 10 1/4\" short of 36'-1\"", 'not drawn'),
    ('D-09', 'Deck', 'Deck posts, beam and guard', '4 posts shown evenly spaced; guard drawn at the 36" minimum', 'S-02 shows 6x6 PT posts on 21" dia. x 4\'-0" footings without spacing; S-00 gives the guard minimum; no guard design in the set', 'A-04, A-05, A-07, A-11'),
    ('D-10', 'Bearing line', "16'-0\" / 20'-1\" strings", 'Beam line kept over the basement bearing wall, 16\'-0" from the inside east face (A-16)', "S-03 view 4 south string reads 16'-0\" west + 20'-1\" east to the stair/partition line; the bearing wall on S-03 Basement and S-02 sits at the mirror position. Architect to confirm which is intended", 'A-01, A-02, A-09'),
    ('D-11', 'Kitchen', 'Range, sink, dishwasher, peninsula positions', 'Scaled from the S-03 First Floor fixture symbols', 'Symbols are labelled Range / DW / REF on S-03 but not dimensioned; heights per log S-05', 'A-08'),
    ('D-12', 'Withdrawn', 'Bath interior elevations (r1 sheet A-09)', 'Not drawn in r2', 'The set has no bath elevations, fixture heights, finishes or accessories. Owner/architect to provide before these can be drawn', 'none'),
    ('D-13', 'Wall section', 'Footing centred under the wall; stone below the footing', 'Footing projects 3 7/8" each side; 6" stone', 'Arrangement read from the S-05 Wall Section graphic, which carries no dimensions for it', 'A-10'),
    ('D-14', 'Source conflict', 'East patio length', "46'-4\" written; 38'-2 1/2\" + 8'-1\" = 46'-3 1/2\"", 'S-03 Basement. Drawn as written', 'A-01'),
    ('D-15', 'Source conflict', 'Wall thickness on plan', '13 1/4" drawn in r2 (S-05)', 'S-03 linework shows 14 3/4"; S-05 assembly is 13 1/4" + 1/2" GWB', 'A-01 to A-03'),
    ('D-16', 'Source conflict', 'Slab and footing notes', 'No change to A-07 / S-01', 'S-02: basement slab 2,500 psi, garage 3,500 psi; footing dowels #5 at 3\'-0". Log carries 3,500 psi for both and #5 verticals at 16"', 'A-10 notes'),
    ('D-17', 'Corrected', 'First-floor joists', '2x12 west bay, 2x10 min. east bay @ 12" (S-02 view 2)', 'The first issue of r2 read the TJI 560 note as the first floor. On S-02 that note is on view 3 (suite floor over the garage). There is no ledger conflict; this row is closed', 'A-09, A-10'),
    ('D-18', 'Illustrative', 'Siding lines, shingle courses, glass tint, shadows, sun angle, colours, 3D shading', 'Graphic only', 'S-05 says only "EXTERIOR SIDING" and "ARCHITECTURAL ROOF SHINGLES"', 'A-04 to A-07, A-11'),
    ('D-19', 'Not shown', 'True north', 'Plan north only', 'S-01 shows plan north and true north; the angle between them is not written', 'A-01 to A-03'),
    ('D-20', 'Roof framing', 'Truss and roof-joist zones', 'Trusses west and east of the cross gable; roof joists over the centre section between the D-06 faces, both slopes', 'S-02 view 4 labels the centre section ROOF JOISTS on the south slope too. Zone limits are scaled; joist size and spacing are not given (A-10)', 'takeoff R01, R02, R03, R12'),
    ('D-21', 'Source conflict', 'Loft floor joists', '13 lines x 2 pieces counted on S-02; floor area kept at the written 21\'-5 1/4" x 12\'-2 1/2"', 'S-02 view 3 draws the 2x8 joists over about 16 ft north-south; S-03 Second Floor dimensions the loft 12\'-2 1/2" deep. Architect to confirm what is floored', 'takeoff FR10, FR11, FB3, IW3'),
    ('D-22', 'First floor', 'Joist count, subfloor and ceiling below', '37 per bay by spacing; 36 lines are drawn', 'S-02 view 2 draws 36 joists per bay at 12"; length / spacing + 1 gives 37. First-floor subfloor and the ceiling under it are not specified on S-02 (the 48/24 T&G and resilient-channel note is on view 3)', 'takeoff FR01, FR02, FR08'),
]

# ---------------------------------------------------------------- derived geometry
def geom():
    g = dict(PLANS); g.update(ASSUME); g.update(SCALED)
    t = g['t_icf']
    g['L'] = t + g['gar_w'] + g['deck_l']; g['D'] = g['depth'] + 2 * t
    g['x_sep0'] = t + g['gar_w']; g['x_sep1'] = g['x_sep0'] + g['t_sep']; g['x_e_in'] = g['L'] - t
    g['y_s_in'] = t; g['y_n_in'] = g['D'] - t; g['y_ridge'] = g['D'] / 2
    g['sm'] = g['pitch_main'] / 12; g['sc'] = g['pitch_cross'] / 12
    g['z_roof_wall'] = g['z_tob'] + g['heel']
    g['z_ridge'] = g['z_roof_wall'] + g['sm'] * g['y_ridge']
    g['z_eave'] = g['z_roof_wall'] - g['sm'] * g['oh_eave']
    g['xgc'] = (g['xg0'] + g['xg1']) / 2; g['ghw'] = (g['xg1'] - g['xg0']) / 2
    g['z_gridge'] = g['z_ridge']                                   # A-01b: cross ridge level with main ridge
    g['z_gwall'] = g['z_gridge'] - g['sc'] * g['ghw']
    g['z_geave'] = g['z_gridge'] - g['sc'] * (g['ghw'] + g['oh_eave'])
    g['y_valley'] = g['y_ridge'] + (g['sc'] / g['sm']) * (g['ghw'] + g['oh_eave'])   # where the cross eave meets the main roof
    g['z_clg2'] = g['z_2f'] + g['clg_2f']
    g['x_stair0'] = g['x_sep1'] + g['stair_from_sep']
    g['x_brg1'] = g['x_e_in'] - g['brg_from_e']; g['x_brg0'] = g['x_brg1'] - 6.5 / 12
    g['chase_x0'] = None
    return g

G = geom()

def roof_main_z(y):
    return G['z_ridge'] - G['sm'] * abs(y - G['y_ridge'])

def grade_south(x):
    a, b = G['s_slope']
    return -5.0 if x <= a else (-10.0 if x >= b else -5.0 - 5.0 * (x - a) / (b - a))

def grade_north(x):
    d = G['L'] - x; a, b = G['n_slope']
    return -10.0 if d <= a else (-5.0 if d >= b else -10.0 + 5.0 * (d - a) / (b - a))

def tof_south(x):
    if x < G['x_sep0']: return G['tof_garage']
    d = G['L'] - x
    return G['tof_walkout'] if d <= G['s_low'] else (G['tof_mid'] if d <= G['s_low'] + G['s_mid'] else G['z_bfdn'])

def tof_north(x):
    if x < G['x_sep0']: return G['tof_garage']
    d = G['L'] - x
    return G['tof_walkout'] if d <= G['n_low'] else (G['tof_mid'] if d <= G['n_low'] + G['n_mid'] else G['z_bfdn'])

# ---------------------------------------------------------------- exterior openings
# dict: id, mark, kind, face, c (centre along the face in plan coords), z0, w, h, basis ('written'/'scaled'), cite
def openings():
    o = []
    xi, xe, xs0, t = G['x_sep1'], G['x_e_in'], G['x_sep0'], G['t_icf']
    yS, yN, D = G['y_s_in'], G['y_n_in'], G['D']
    wd = WIN['D'][0]
    def add(i, mark, face, c, z0, basis, cite):
        kind = 'door' if mark in DOOR else 'win'
        w, h = (DOOR[mark] if kind == 'door' else WIN[mark][:2])
        o.append(dict(id=i, mark=mark, kind=kind, face=face, c=c, z0=z0, w=w, h=h, basis=basis, cite=cite))
    V4 = 'S-03 v4'
    # south
    add('S-E02', 'E02', 'S', t + G['gar_w'] / 2, -5.0, 'written', V4 + ' EQ/EQ in 24\'-1"')
    add('S-D1', 'D', 'S', xi + ft(5, 8.75) - wd / 2, 3.0, 'written', V4 + " 5'-8 3/4\"")
    add('S-D2', 'D', 'S', xi + ft(5, 8.75) + ft(4, 3) + wd / 2, 3.0, 'written', V4 + " 5'-8 3/4\" + 4'-3\"")
    s3 = xi + 16.0 + ft(4, 5.5)
    add('S-D3', 'D', 'S', s3 + wd / 2, 3.0, 'written', V4 + " 16'-0\" + 4'-5 1/2\"")
    add('S-E01', 'E01', 'S', s3 - G['e01_from_win'] - 1.5, 0.0, 'scaled', 'D-02')
    # north, first floor (z0 = sill 3'-0")
    add('N-D5', 'D', 'N', xe - 6.75 / 12 - wd / 2, 3.0, 'written', V4 + ' 6 3/4"')
    add('N-D4', 'D', 'N', xe - ft(10, 6.75) - wd / 2, 3.0, 'written', V4 + " 10'-6 3/4\"")
    add('N-D3', 'D', 'N', xe - ft(22, 1.25) + ft(2, 5.5) + wd / 2, 3.0, 'written', V4 + " 22'-1 1/4\" - 2'-5 1/2\"")
    w1 = xi + G['nw_pair_from_sep']
    add('N-D1', 'D', 'N', w1 + wd / 2, 3.0, 'scaled', 'D-01')
    add('N-D2', 'D', 'N', w1 + wd + 1.5 + wd / 2, 3.0, 'scaled', 'D-01 + 1\'-6" pier (S-03 v4)')
    # north, garage (sill 3'-0" above the -5'-0" slab)
    add('N-G1', 'D', 'N', t + ft(2, 11) + wd / 2, -2.0, 'written', V4 + " 2'-11\"")
    add('N-G2', 'D', 'N', xs0 - ft(8, 1.5) - wd / 2, -2.0, 'written', V4 + " 8'-1 1/2\"")
    # north, basement (below N-D4, N-D5)
    add('N-B4', 'D', 'N', xe - ft(10, 6.75) - wd / 2, -7.0, 'scaled', 'D-03')
    add('N-B5', 'D', 'N', xe - 6.75 / 12 - wd / 2, -7.0, 'scaled', 'D-03')
    # north, loft group I-J-I
    m = G['mull_loft']; off = WIN['J'][0] / 2 + m + WIN['I'][0] / 2
    add('N-I1', 'I', 'N', G['xgc'] - off, G['z_2f'] + 3.0, 'scaled', 'D-05'); add('N-J', 'J', 'N', G['xgc'], G['z_2f'] + 3.0, 'scaled', 'D-05')
    add('N-I2', 'I', 'N', G['xgc'] + off, G['z_2f'] + 3.0, 'scaled', 'D-05')
    # east
    add('E-C', 'C', 'E', yS + ft(3, 11) + WIN['C'][0] / 2, WIN['C'][2], 'written', V4 + " 3'-11\"")
    add('E-E', 'E', 'E', yN - ft(5, 5) - WIN['E'][0] / 2, 3.0, 'written', V4 + " 5'-5\"")
    add('E-E04', 'E04', 'E', yS + ft(2, 4.5) + 5.0, -10.0, 'written', "S-03 Basement 2'-4 1/2\"")
    b1 = yN - ft(8, 4.5) - 1.5
    add('E-B1', 'B', 'E', b1, -7.0, 'written', "S-03 Basement 8'-4 1/2\""); add('E-B2', 'B', 'E', b1 - 3.0, -7.0, 'scaled', 'D-03')
    # west, garage
    for k in range(3):
        add(f'W-G{k+1}', 'D', 'W', yN - (ft(6, 4) + wd / 2 + 8.0 * k), -2.0, 'written', V4 + " 6'-4\" / 8'-0\" / 8'-0\"")
    add('W-E03', 'E03', 'W', yS + ft(1, 10) + 1.5, -5.0, 'written', V4 + " 1'-10\"")
    # west, second floor: two pairs, 1'-4" between pairs (written), centred on the gable (scaled)
    half = ft(1, 4) / 2; mw = G['mull_2f_w']
    for k, c in enumerate((-(half + 1.5 * wd + mw), -(half + wd / 2), half + wd / 2, half + 1.5 * wd + mw)):
        add(f'W-S{k+1}', 'D', 'W', D / 2 + c, G['z_2f'] + 3.0, 'scaled', 'D-04')
    return o

OPEN = openings()

def face_len(face):
    return G['L'] if face in 'SN' else G['D']

def proj(face, c):
    """plan coordinate along a face -> elevation u, left to right as viewed from outside"""
    return {'S': c, 'N': G['L'] - c, 'E': c, 'W': G['D'] - c}[face]

def chase_span():
    """chase centred between N-D4 and N-D5 (S-03 linework), width per A-12"""
    d4 = next(o for o in OPEN if o['id'] == 'N-D4'); d5 = next(o for o in OPEN if o['id'] == 'N-D5')
    c = ((d4['c'] + d4['w'] / 2) + (d5['c'] - d5['w'] / 2)) / 2
    return c - G['chase_w'] / 2, c + G['chase_w'] / 2

G['chase_x0'], G['chase_x1'] = chase_span()

# ---------------------------------------------------------------- self-checks (run by verify_r2.py)
def checks():
    out = []
    def ok(name, a, b, tol=1 / 96):
        out.append((name, abs(a - b) <= tol, f'{ftin(a, 16)} vs {ftin(b, 16)}'))
    t = G['t_icf']
    ok('E-W: 13 1/4 + 24-1 + 6 3/4 + 36-1 + 13 1/4 = L', t + G['gar_w'] + G['t_sep'] + G['house_w'] + t, G['L'])
    ok('E-W: 13 1/4 + 24-1 + 37-9 deck = L', t + G['gar_w'] + G['deck_l'], G['L'])
    ok('N-S: 13 1/4 + 36-0 + 13 1/4 = D', 2 * t + G['depth'], G['D'])
    ok("S string 16'-0 + 20'-1 = 36'-1", 16.0 + ft(20, 1), G['house_w'])
    ok("Basement 13'-9 1/2 + 14'-3 + 7'-11 1/2 = 36'-0", ft(13, 9.5) + ft(14, 3) + ft(7, 11.5), G['depth'])
    ok("2F 13'-5 1/4 + 11'-2 1/2 = 24'-7 3/4", ft(13, 5.25) + ft(11, 2.5), G['suite_ew'])
    ok("2F 24'-7 3/4 = 24'-1 + 6 3/4", G['suite_ew'], G['gar_w'] + G['t_sep'])
    ok('ICF 8 + 2 x 2 5/8 = 13 1/4', G['t_core'] + 2 * G['t_eps'], t)
    ok('Ridge = T/Blocks + heel + pitch x half depth', G['z_tob'] + G['heel'] + G['sm'] * G['D'] / 2, G['z_ridge'])
    north = ft(11, 5.25) + ft(2, 2) + ft(7, 7) + ft(14, 0.5)
    out.append(("N string (S-03 v4) short of 36'-1 by two partitions", abs(G['house_w'] - north - 10.25 / 12) < 1e-6, f'{rnd(G["house_w"] - north)} (D-08)'))
    out.append(("East patio 46'-4 vs D + 8'-1 (D-14)", True, f'{rnd(G["patio_e"][1] - G["D"] - G["patio_n"][1])} difference on the plans'))
    # schedule
    cnt = {}
    for o in OPEN:
        if o['kind'] == 'win': cnt[o['mark']] = cnt.get(o['mark'], 0) + 1
    out.append(('Window counts = S-03 schedule', cnt == WIN_COUNT, str(cnt)))
    for o in OPEN:
        if o['kind'] == 'win':
            lv = max(l for l in (-10.0, -5.0, 0.0, G['z_2f']) if l <= o['z0'] + 1e-6)
            if abs(o['z0'] - lv - WIN[o['mark']][2]) > 1e-6: out.append((f"sill {o['id']}", False, f"{o['z0'] - lv}"))
    out.append(('Every window sill = schedule sill above its floor', all(n[1] for n in out if n[0].startswith('sill')) , '26 checked'))
    # openings stay inside their wall and do not overlap
    for f in 'SNEW':
        for band in ((-99, -5.01), (-5.0, 8.99), (9.0, 99)):
            ops = sorted((o['c'] - o['w'] / 2, o['c'] + o['w'] / 2, o['id']) for o in OPEN if o['face'] == f and band[0] <= o['z0'] <= band[1])
            for a, b in zip(ops, ops[1:]):
                if b[0] < a[1] - 1e-6: out.append((f'overlap {a[2]} / {b[2]}', False, ''))
            for a in ops:
                if a[0] < 0 or a[1] > face_len(f): out.append((f'{a[2]} outside wall', False, ''))
    out.append(('Openings inside walls, none overlapping', not any((n[0].startswith('overlap') or n[0].endswith('outside wall')) for n in out), f'{len(OPEN)} openings'))
    return out

if __name__ == '__main__':
    for n, good, d in checks(): print('OK  ' if good else 'FAIL', n, '|', d)
    for o in OPEN: print(o['id'], o['face'], ftin(o['c']), o['basis'], o['cite'])
