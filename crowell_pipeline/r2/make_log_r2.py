"""Copies the r1 workbook to an r2 workbook and appends the r2 drawing-log rows (D-01..D-19)
to the Assumptions_Log tab. No existing cell is changed. No prices are written."""
import os, shutil, copy, openpyxl
from openpyxl.styles import Font
from crowell_model_r2 import DRAW_LOG
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'outputs', 'Crowell_Residence_Takeoff_WITH_ASSUMPTIONS.xlsx')
DST = os.path.join(HERE, 'outputs', 'Crowell_Residence_Takeoff_WITH_ASSUMPTIONS_r2.xlsx')
BLUE = '000B2A8A'

def main():
    shutil.copyfile(SRC, DST)
    wb = openpyxl.load_workbook(DST); ws = wb['Assumptions_Log']
    before = [[c.value for c in row] for row in ws.iter_rows()]
    tmpl = [ws.cell(40, c) for c in range(1, 11)]; hdr = [ws.cell(4, c) for c in range(1, 11)]
    r = ws.max_row + 2
    ws.cell(r, 1, 'Added in r2 (visual views): positions scaled from permit linework, source conflicts and open items. '
                  'These rows affect the drawings only; no takeoff quantity was changed.').font = Font(bold=True)
    r += 1
    for c, h in enumerate(hdr, 1):
        x = ws.cell(r, c, h.value); x._style = copy.copy(h._style)
    ws.cell(r, 6, 'r2 sheets showing it'); ws.cell(r, 7, None)
    for d in DRAW_LOG:
        r += 1
        vals = [d[0], d[1], d[2], d[3], d[4], d[5], None, None, None, 'Open - pending RFI']
        for c, v in enumerate(vals, 1):
            x = ws.cell(r, c, v); x._style = copy.copy(tmpl[c - 1]._style)
            f = copy.copy(x.font); x.font = Font(name=f.name, sz=f.sz, bold=f.bold, color=BLUE)
    wb.save(DST)
    wb2 = openpyxl.load_workbook(DST); ws2 = wb2['Assumptions_Log']
    after = [[c.value for c in row] for row in ws2.iter_rows()]
    assert after[:len(before)] == before, 'existing Assumptions_Log rows changed'
    print('wrote', DST, '| rows added:', len(DRAW_LOG), '| existing rows unchanged:', len(before))

if __name__ == '__main__':
    main()
