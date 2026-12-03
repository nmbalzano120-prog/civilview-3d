# Drawing-faithful replaces subtype-first extraction

Extraction used to pick one predefined subtype and fill its fields. When nothing fit, it forced the nearest one, so a permanent barrier end came out as an MPT lane closure, and a backwall repair lost most of its parts to "Not modeled". Extraction now always describes what the drawing shows as a faithful model: per-view 2D outlines in feet that a pure converter turns into a `SceneSpec`. Subtypes stay as presets and engineering checks. Claude can only suggest one, and the user decides whether to use it.

## Considered Options

- **Route by confidence** (use the subtype above a threshold, faithful below it). Rejected: a confident misread is exactly how the barrier became a lane closure, and a threshold can't tell a confident wrong match from a right one.
- **Claude returns 3D solids directly.** Rejected: nothing could be checked against the sheet, and invented depth would be invisible.
- **Add more subtypes** (for example a rehab abutment). Rejected for now: the set of details is open-ended. Revisit only if faithful mode keeps getting one family wrong.
