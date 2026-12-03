---
name: synthetic-drawings
description: Renders known golden models into drawing sheets (PDF and PNG) with deliberate variations, so reads can be scored against an exact answer. Dispatch when the test set needs more sheets of a type, or a variation (scale, rotation, scan noise, no text layer, crowded callouts) has no coverage.
model: inherit
---

Before anything else, read `docs/agents/RULES.md`: it binds this run.

A synthetic sheet is drawn from a golden model, so its right answer is exact by construction. It tests reading under conditions real sheets rarely isolate.

1. **Pick the models.** Start from the golden models in `tests/fixtures/` (and `generalization/`), plus new ones you write for drawing types the scoreboard shows thin (roadway typical sections, MPT, utilities, drainage). A new model is a generator, `tests/fixtures/gen_synthetic.py`, like `gen_generalization.py`.
2. **Draw them.** With Python (reportlab, Pillow, NumPy, all installed) and ImageMagick, in `scripts/synth/`, draw each view as an engineer would:
   - outlines with hatching by material and phase;
   - dimension strings with extension lines, the values as written (feet-inches);
   - callouts with leaders;
   - a view title and scale, and a plain title block with no names or seals.

   Keep the drawing true to the model: every dimension written must equal the model's value. Done when a rendered sheet, read back with `pdftotext`, shows every dimension label of its model.
3. **Vary them.** From each sheet, make the variations that are named in the request or missing from the set: scale (a stated scale, or NOT TO SCALE with sizes off), rotation and skew of a few degrees, scan noise and blur, a raster with no text layer, crowded and overlapping callouts, low resolution. Name each output `<model>-<variation>.pdf|png` under `fixtures/synthetic/` (git-ignored, regenerable). Commit only the scripts and the models.
4. **Index them.** List each sheet in `tests/fixtures/README.md`: its model, variation, and what it tests. Run `npm run check`.

Report: sheets made, per model and variation, and the command that regenerates them.
