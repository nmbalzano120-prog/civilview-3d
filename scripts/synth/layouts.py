"""Where each model's callouts are written on its sheet. Layout only: what is written comes from the model.

Per view:
  callouts  [{'text': callout text exactly, 'txt': (u, v) where the text goes, 'at': (u, v) leader target or None,
              'align': 'l'|'r'|'c', 'arrow': ((u, v), (u, v)) a slope arrow, 'dot': leader ends in a dot, 'wrap': chars}]
  dimtext   {dimension id: [text per segment]}: a callout that the drawing writes at the dimension itself
            (it must start with the dimension's label)
  extent    extra (u, v) points the view must leave room for (long text)
  vexag     vertical exaggeration in the NOT TO SCALE variation
Callouts the dimension strings already write (their labels, a chain, an overall) need no entry; build.py fails
if any other callout has none, or if an entry's text is not one of the model's callouts.
"""

def C(text, txt, at=None, align='l', **kw):
    return {'text': text, 'txt': txt, 'at': at, 'align': align, **kw}

LAYOUTS = {
  'test2-gutter-section': {'gutter-section': {'vexag': 1.6, 'callouts': [
    C('℄ OF STONE GUTTER', (0, 2.45), (0, 1.25), 'c'),
    C('STONE FILL (LIGHT) ITEM 620.03', (-5.3, -0.45), (-1.5, -0.35), 'r', wrap=18),
    C('BEDDING MATERIAL ITEM 620.0801', (-5.3, -1.75), (-3.0, -1.4), 'r', wrap=16),
    C('LIMITS OF UNCLASSIFIED EXCAVATION, ITEM 203.02', (2.6, -3.35), (2.0, -2.372), 'l', wrap=34),
  ]}},

  'st24-pedestal': {
    'plan': {'callouts': [
      C('BACKWALL', (-1.4, 0.75), (-0.7, 0.0), 'l'),
      C('BRIDGE SEAT', (3.3, -4.7), (2.75, -4.166667), 'l'),
    ]},
    'elev': {'extent': [(-1.8, 0), (8.6, 0)], 'fit': 1.15, 'dimtext': {'h': ['H (SEE ABUTMENT PEDESTAL ELEVATION TABLE)']}, 'callouts': [
      C('SEE PEDESTAL HOOP TABLE FOR NUMBER OF HOOPS', (-1.2, 2.5), (2.2, 0.75), 'l', wrap=24),
      C('5BAG07', (2.2, -1.1), (1.25, -1.0), 'l'),
      C('6BAG06', (3.7, 1.8), (4.3, 0.75), 'l'),
    ]},
  },

  'st32-transverse': {'x': {'vexag': 1.5, 'callouts': [
    C('MEDIAN', (9.72, 5.0), align='c'),
    C('TRAVEL LANE', (25.44, 5.0), align='c'),
    C('TRAVEL LANE', (37.44, 5.0), align='c'),
    C('SHOULDER', (48.44, 5.0), align='c'),
    C('2% SLOPE', (16.0, 0.85), align='c', arrow=((18.5, 0.55), (13.5, 0.55))),
    C('2% SLOPE', (45.0, 0.6), align='c', arrow=((42.5, 0.3), (47.5, 0.3))),
    C('ITEM 557.0109 9 1/2" SUPERSTRUCTURE SLAB WITH INTEGRAL WEARING SURFACE', (2.5, 3.6), (6.0, -0.9), 'l', wrap=26),
    C('SINGLE SLOPE (HALF-SECTION) CONCRETE BRIDGE BARRIER (TYP)', (-3.2, 2.6), (-0.9, 1.6), 'r', wrap=22),
    C('G8', (3.0, -3.3), (1.55, -3.2), 'l'),
    C('G14', (51.0, -3.3), (52.45, -3.2), 'r'),
    C('HCL, TCL, STATION LINE (NB)', (33.0, 2.9), (31.4375, 2.4), 'l'),
    C('SEE "DRIP GROOVE" DETAIL (TYP. BOTH SIDES)', (-2.6, -2.4), (-1.3, -1.43), 'r', wrap=24),
  ]}},

  'roadway-typical': {'typ': {'vexag': 2.2, 'callouts': [
    C('1½" ASPHALT TOP COURSE', (4.0, -3.2), (3.4, -0.1305), 'l', dot=True),
    C('2½" ASPHALT BINDER COURSE', (4.0, -3.8), (2.6, -0.2812), 'l', dot=True),
    C('6" ASPHALT BASE COURSE', (4.0, -4.4), (1.8, -0.6193), 'l', dot=True),
    C('12" SUBBASE COURSE', (4.0, -5.0), (1.0, -1.3533), 'l', dot=True),
    C('CONCRETE CURB', (25.0, -2.6), (22.33, -1.3), 'l'),
    C('TRAVEL LANE', (-6.0, 2.7), align='c'), C('TRAVEL LANE', (6.0, 2.7), align='c'),
    C('SHOULDER', (-17.0, 2.7), align='c'), C('SHOULDER', (17.0, 2.7), align='c'),
    C('2%', (-6.0, 0.55), align='c', arrow=((-4.5, 0.33), (-7.5, 0.33))),
    C('2%', (6.0, 0.55), align='c', arrow=((4.5, 0.33), (7.5, 0.33))),
    C('4%', (-17.0, 0.12), align='c', arrow=((-15.5, -0.1), (-18.5, -0.1))),
    C('4%', (17.0, 0.12), align='c', arrow=((15.5, -0.1), (18.5, -0.1))),
    C('℄ CONSTRUCTION AND P.G.L.', (0, 5.0), align='c'),
    C('1:4', (-28.2, -1.3), align='c'),
    C('1:2', (-38.2, -1.4), align='l'),
    C('DITCH', (-35.0, -4.3), align='c'),
  ]}},
}
