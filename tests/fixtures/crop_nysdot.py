"""Crops each verified NYSDOT detail out of the user's uploads (fixtures/nysdot/*.pdf, git-ignored) into
one-page PDFs that keep the vector drawing and text layer, as the app gets them from a crop:
fixtures/nysdot/crops/<model>-<n>.pdf. A model with notes, a table, a bar list or a legend elsewhere on the
sheet gets one crop per region, as the user would attach them. The scored run reads these
(scripts/score/sheets.json). Run from the repo root: python3 -I tests/fixtures/crop_nysdot.py

Boxes are in PDF points from the page's top-left corner: (x0, y0, x1, y1). Only the page's boxes shrink to
the region; pdftotext and pdftoppm then see just that region.
"""
import os
from pypdf import PdfReader, PdfWriter
from pypdf.generic import RectangleObject

IN, OUT = 'fixtures/nysdot', 'fixtures/nysdot/crops'
P = lambda x, y, w, h: (x * .48, y * .48, (x + w) * .48, (y + h) * .48)  # the review page's 150 dpi px boxes
CROPS = {  # model: [(file, page, box), ...] in the order the model's views come
    '606-13-precast-barrier': [('Single_Slope_Barrier_2026.pdf', 1, P(650, 50, 470, 430)),
                               ('Single_Slope_Barrier_2026.pdf', 1, (395, 385, 700, 528))],
    'bd-ee2-section-aa': [('Excavation_and_Embankment.pdf', 2, P(125, 700, 780, 560)),
                          ('Excavation_and_Embankment.pdf', 1, (775, 50, 1115, 580))],
    'bd-pr9-column-bb': [('Column_Pier_2026.pdf', 9, P(1225, 40, 350, 300)),
                         ('Column_Pier_2026.pdf', 9, (675, 165, 900, 262)),
                         ('Column_Pier_2026.pdf', 9, (930, 398, 1210, 472)),
                         ('Column_Pier_2026.pdf', 9, (825, 645, 1100, 750))],
    'bd-ss8-girder-haunch': [('Superstructure.pdf', 8, P(188, 300, 610, 290)),
                             ('Superstructure.pdf', 8, (90, 45, 420, 132))],
    'bd-ab6-abutment-section': [('Abutment.pdf', 6, P(110, 630, 620, 1000)),
                                ('Abutment.pdf', 6, (720, 592, 975, 760)),
                                ('Abutment.pdf', 6, (972, 600, 1210, 657))],
    '604-02-drainage-structure': [('Drainage_Structures_2026.pdf', 2, P(200, 290, 470, 510))],
}
os.makedirs(OUT, exist_ok=True)
for name, crops in CROPS.items():
    for n, (f, page_no, (x0, y0, x1, y1)) in enumerate(crops, 1):
        page = PdfReader(os.path.join(IN, f)).pages[page_no - 1]
        page.transfer_rotation_to_content()  # a page stored rotated (606-13 is /Rotate 270): boxes are as displayed
        left, top = float(page.mediabox.left), float(page.mediabox.top)
        rect = RectangleObject([left + x0, top - y1, left + x1, top - y0])
        for b in ('mediabox', 'cropbox', 'trimbox', 'artbox', 'bleedbox'):
            setattr(page, b, rect)
        out = PdfWriter()
        out.add_page(page)
        with open(os.path.join(OUT, f'{name}-{n}.pdf'), 'wb') as fh:
            out.write(fh)
print('wrote', OUT)
