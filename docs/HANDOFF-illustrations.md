# Handoff: from 3D models to engineering illustrations (2026-12-04)

Branch `claude/busy-clarke-t3qhbs`. Read this first, then `docs/SPEC.md` and `tests/fixtures/README.md`.

## Where the project stands

**Direction changed.** The owner is dropping the spinning 3D model view ("the renderings are not that great") and
wants **engineering illustrations**: cutaway "plates" drawn from each detail, like a design manual or bid exhibit.
Three hand-made examples were approved: https://claude.ai/artifact/EJSwUGLVF6oJqFKy4pNpSb

- **The front cut face is the exact section from the sheet**; depth is only added behind it (cabinet oblique,
  receding up-right). Nothing is invented into the section.
- **Hatching only on cut faces** (concrete stipple, earth, asphalt, steel); faces behind are plain, lit from one side.
- **Existing work hatched grey, new work light concrete.** Reinforcing in red.
- **Labels:** a margin column with leaders that never cross (simple details), or **numbered balloons with a key**
  (busy details: the joint plate). Dimensions only as the sheet gives them.

**Decisions the owner made (do not reopen):**
1. **You pick details from a list.** The tool scans every sheet, lists each SECTION/DETAIL with a thumbnail and
   checkbox; only ticked details are read. (Not "everything", not "structures only".)
2. **It runs in the app** (the published claude.ai Artifact, using the `sample` capability). Not a session batch job.
3. **Output: one PDF booklet per plan set** (cover, one plate per page with sheet number and detail title,
   "for presentation only" note). Up to **10 plan sets per batch**.
4. **Claude in the loop.** Each detail: Claude reads it into a model (existing reader) -> the app draws the plate ->
   the app shows Claude the drawn plate as an image -> Claude returns fixes (move balloon n, change depth, hide a
   part) -> the app applies them and redraws (max 2 rounds). This is what made the hand-made plates good.

## Build plan (none of it started yet)

| Phase | What | Estimate |
|---|---|---|
| 1 | **Plate renderer** `src/plate/`: faithful model view -> SVG. Port `scripts/plates/prototype/*.py`. Prisms from element outlines (arcs via `arcMid`), painter's sort, material/phase patterns, bars on the cut face, dimensions, balloons + key with automatic layout, and a "fix" object (balloon offsets, depth, length, hidden parts). Tests: the three prototypes + the 6 verified NYSDOT models render without collisions. | ~1 day |
| 2 | **Claude review loop**: render the plate to PNG, send it with the source crop to `sample`, ask for JSON fixes, apply, redraw. | ~0.5 day |
| 3 | **Plan set intake + detail finder**: up to 10 PDFs; per sheet read the sheet number/title and every SECTION/DETAIL title from the text layer (pdf.js; see how titles were located by `pdftotext -bbox` in this session); auto-crop each detail with nearby notes/legend; list with thumbnails and checkboxes. Reuse `src/extraction/pdf.ts`, `PdfCropper.tsx`. Watch browser memory on huge sets: open one set at a time if needed. | ~1 day |
| 4 | **Batch queue, review screen, PDF booklets**: read + plate each ticked detail with progress (survives a closed tab), flagged reads marked, review screen (looks right / fix / nudge, like the review page below), one PDF per plan set. | ~1 day |
| 5 | **Test on real sets**: ST-25 backwall, ST-50 joint, the NYSDOT sheets. | |

Expect 2–5 minutes per detail (2–3 Claude calls). The reader's accuracy carries straight into the plates; the flags
and the review step are how wrong reads get caught.

## What exists and is reused

- **Reader**: `src/extraction/` (prompt, `rules.ts` rulebook -> `docs/READING-RULES.md` via `npm run rules:doc`),
  `src/faithful/` (model format `ir.ts`, checks, checklist). Every rule names a test (`tests/rules.test.ts`).
- **Scoring**: `npm run score` (needs `CIVILVIEW_API_KEY`), `-- --dry`, `-- --only <ids>`. 22 sheets
  (`scripts/score/sheets.json`), cap 66 reads. Raw replies are saved beside the crops (path printed at start).
  Results today: **0 silent failures over 48 synthetic reads**; NYSDOT: 606-13, BD-PR9, BD-SS8, 604-02 clean; 3
  real reading errors left (BD-EE2 fill hatch read as "select structure fill"; BD-AB6 "1'-0" (MAX.)" dropped).
  Proposed but not done: a rule to flag fills identified only by legend hatch; keep every dimension label at a spot.
- **Golden models**: 6 NYSDOT models **verified by the owner** (`tests/fixtures/nysdot/`, built by
  `tests/fixtures/gen_nysdot.py`). `tests/fixtures/test1-st26.json` is the same detail as ST-25 (used for the
  backwall plate).
- **Plate prototypes**: `scripts/plates/prototype/` (`drainage_604_02.py`, `backwall_st25.py`, `joint_st50.py`,
  `examples-page.html`). Run from the repo root: `python3 -I scripts/plates/prototype/<name>.py` -> SVG in
  `scripts/plates/prototype/out/` (git-ignored). The joint plate was read straight off ST-50 by hand (no model);
  its geometry is in the script.

## Links (all private to the owner)

- App: https://claude.ai/artifact/N4aD5E9sJmATkskHTahRPZ (republished today with the reader fixes; publish
  `dist/artifact.html` + `dist/assets/*.js` after `npm run check && npm run artifact`, capabilities `sample`
  (images) and `downloads`, same URL).
- Review page for golden models: https://claude.ai/artifact/GsSAy1nipogzDc6QN3xPDV (all 6 marked "looks right").
- Illustration examples: https://claude.ai/artifact/EJSwUGLVF6oJqFKy4pNpSb

## Files that are NOT in git (re-upload in a new session)

`fixtures/**/*.pdf` is git-ignored. Needed again: the six NYSDOT sets (Abutment, Column_Pier_2026,
Excavation_and_Embankment, Single_Slope_Barrier_2026, Superstructure, Drainage_Structures_2026) into
`fixtures/nysdot/`, then `python3 -I tests/fixtures/crop_nysdot.py`; synthetic sheets regenerate with
`python3 -I tests/fixtures/gen_synthetic.py && python3 -I scripts/synth/build.py`. The owner's ST-25 (Backwall.pdf)
and ST-50 (joint details) sheets were only in session uploads.

## Working with the owner

- **Commit or push only when the owner says "push".** A stop hook asks to commit every turn; decline politely.
- Report silent failures first. Say plainly what is measured off a drawing ("scaled") versus written on it.
- Plans before big builds; short questions with a recommendation.
