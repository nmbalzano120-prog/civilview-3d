# Synthetic drawings: first batch (2026-12-03)

Agent: synthetic-drawings. Worktree based on `e7adeed`. Nothing committed or pushed.

## Findings
- **Every clean sheet carries every dimension label in its text layer.** `pdftotext -layout` finds each label as often as the golden model uses it: gutter 8/8, ST-24 6/6, ST-32 12/12, roadway 17/17. The NOT TO SCALE sheets also pass in full.
- **Rotated text splits in `pdftotext -layout`.** On the 3° sheets, two long labels come out split across lines: `1'-6" EMB. (TYP. FOR ABUTMENT)` (ST-24 elevation) and `6 SPACES @ 8'-6" = 51'-0"` (ST-32). Both read whole with `pdftotext -raw`. A reader that takes text from the PDF's layout extraction will see these labels in pieces on a skewed vector sheet. The app's own PDF text layer (`src/extraction/pdf.ts`) has not been tried on these sheets yet.
- **The roadway typical section is a new golden model, and it passes every check.** It produces no warnings, every callout is linked, and the checklist reports no problems (`tests/synthetic.test.ts`). The roadway type had 0 sheets on the scoreboard and now has one model with four sheets. The scoreboard is unchanged because nothing was scored (no reads were run).

## What I ran
- `python3 -I tests/fixtures/gen_synthetic.py` writes `tests/fixtures/synthetic/roadway-typical.json`. Running it again reproduces the file byte for byte.
- `python3 -I scripts/synth/build.py` renders 4 models × 3 vector PDFs plus a scan each, then checks each PDF with `pdftotext`. It exits with an error if a clean sheet misses a label, or if any callout has no place on the sheet.
- Looked at a rendered PNG of every clean sheet, plus the NTS, rotated and scan sheets, and fixed what read badly: a view title colliding with the girder overall label, the NTS gutter running off the page, and the HCL label crowding the lane words.
- `npm run check`: green (tsc, 323 tests, build).

## Sheets (in `fixtures/synthetic/`, git-ignored)
| Model | clean.pdf | nts.pdf | rot3.pdf | scan.png |
|---|---|---|---|---|
| test2-gutter-section (SYN-01, B) | ✓ | ✓ | ✓ | ✓ |
| st24-pedestal (SYN-02, B) | ✓ | ✓ | ✓ (1 label split) | ✓ |
| st32-transverse (SYN-03, B) | ✓ | ✓ | ✓ (1 label split) | ✓ |
| roadway-typical (SYN-04, D) | ✓ | ✓ | ✓ | ✓ |

The variations are described in `tests/fixtures/README.md`.

## What I changed
- `tests/fixtures/gen_synthetic.py`, `tests/fixtures/synthetic/roadway-typical.json`: the roadway typical section model (u = 0 at the crown, v = 0 at the P.G.L.).
- `tests/synthetic.test.ts`: every synthetic model passes every check with every callout linked, plus what the roadway model exercises.
- `scripts/synth/sheet.py` (renderer), `layouts.py` (where callouts go), `build.py` (variations, scan, verification).
- `tests/fixtures/README.md`: the synthetic model and the sheet index.

## Left for the user
- Choosing where callouts sit is per model (`layouts.py`). A new model needs a layout entry, and `build.py` names any callout that lacks one.
- The sheets only write what the model holds. Annotation labels that are not callouts (for example `℄ BEARING` in ST-24) are drawn as lines with no text.
- Next candidates: crowded and overlapping callouts, low resolution, and MPT, utilities and drainage models.
