# App check, 2026-12-03 (app-checker)

Commit a37953b, branch `claude/busy-clarke-t3qhbs`. Nothing scored, so SCOREBOARD.md is unchanged. No source files changed.

## Findings

**No story is broken.** Every area below works in Chromium with the replies played back, and no console errors came up. The only console messages were explained:
- SwiftShader's `GL Driver Message … GPU stall due to ReadPixels`, a performance note from the software GPU.
- pdf.js's `Warning: Indexing all PDF objects` when it reads the deliberately invalid PDF.

Small things for the main session (none blocks a story):
1. **Doubled period in the retry reason.** `src/extraction/extract.ts:175` adds "." after issues that already end in one. The result is "No JSON object found in the response..", which goes into the retry prompt and the timing line's tooltip.
2. **Two different "flagged" counts on one screen.** The status line counts the model's flags (`src/ui/ExtractionPanel.tsx:197`); the summary chip counts flagged callouts. Examples:
   - BD-AB6: "11 flagged" in the status line, "30 flagged" on the chip.
   - The real ST-32 reply: 16 against 9.
3. **Images go one at a time.** Outside a PDF, a second paste or drop replaces the first image. Several views (story 82) can only be sent together from a PDF.
4. **The Type selector still shows the last preset** ("Undivided crowned section") while a drawing-faithful model is on screen.
5. **The dropzone nests buttons.** It is `role="button"` (`src/ui/ExtractionPanel.tsx:223`) and holds the crop and remove buttons, so a screen reader meets buttons inside a button.
6. **The real ST-32 reply raises "52 witness points are off the drawn objects".** This is expected: it is the reply from before the witness-point prompt fix, and the warning catches it.

## What was run

- **Build.** `npm run build` of HEAD, exported with `git archive` to the scratchpad. The main checkout had uncommitted edits from another session (`src/faithful/checks.ts`, `src/extraction/rules.ts`, …). The HEAD build produced the same bundle (`index-UQ32jYB6.js`), so every result is HEAD's.
- **Serving and browser.** `vite preview --port 4173`, driven by the preinstalled Playwright 1.63 with Chromium and SwiftShader.
- **Stand-in for Claude.** `window.claude.use('sample')` streams each reply through `onText`. `limits()` reports 4 images, 5 MB, PNG. `downloads` is stubbed to capture the PNG. A `fillText` hook records 3D label text.
- **Replies played back.**
  - The real reply `tests/fixtures/real/st32-reply-1.json`.
  - All 20 golden models in `tests/fixtures/`, `generalization/`, `synthetic/` and `nysdot/`, each wrapped as `{"model": …}`.
  - Hand-made replies for the new warnings, plan heights and anchoring.
  - Broken replies: cut off, invalid JSON, and wrong schema, each followed by a valid one; also cut off twice and invalid twice.
- **Uploads.** `fixtures/synthetic/*-scan.png` and `fixtures/nysdot/single-slope-barrier.pdf`, plus scratchpad PDFs: password-locked, not a PDF, and blank.

## Per story

| Area | Result | Evidence |
|---|---|---|
| First open: default roadway preset, presets for all 4 disciplines (18 presets), 3 faithful samples, camera views (1–5) | works | s1-first-open, s7-structures-preset |
| Image upload by browse, paste and drop, with a thumbnail; a wrong type gets "Use a PNG, JPG or PDF file." (6, 7, 9) | works | s1 |
| Notes-only extraction (8) | works | s4-* |
| PDF: page thumbnails, zoom, drag crop, whole page with a dpi warning (141 dpi), 200 dpi crops, text layer sent, remove a crop, 4-crop cap (65–71) | works | s2-pdf-cropper, s2-crop-thumbs, s8 |
| PDF errors: password-protected, not a PDF, page renders blank (72) | works | s2-blank-pdf |
| Progress (elapsed time and characters), "Copy reply so far", timing line, and "CivilView 3D read: …" as the first line of a copied reply (the rest identical to the reply) | works | s1-reading |
| Stall hint timed per ask: absent at 1:05, shown at 3:17; gone when the retry starts at 3:24, back at 6:30 of the retry | works | s3-stall-hint |
| Retry: "Asking again…", "1 retry" in the timing line with the reason in its tooltip; cut off twice and invalid twice each end in a clear error; Cancel says "Extraction cancelled." | works (doubled period: finding 1) | s3-asking-again |
| Unavailable (button disabled, with a message) and declined (16) | works | s1 |
| Fast mode uses the quick tier with no model id (17) | works | s7 |
| All 21 replies render with no console errors; ST-55 and ST-48 chain mismatches warned; ST-32 details shown apart | works | s4-* |
| Checklist rows show phase; "Drawn but not called out" lists | works | s4, s5-warnings |
| Two-way highlighting: a row lights its 3D element and table rows; a 3D pick rings its callout; clicking empty space clears | works | s6-row-highlight, s6-pick-highlight |
| Layers Dims, Labels, Elev. tags, Phases, Rebar, Grid: all on by default, each toggles (86) | works | s6-labels-off, s7-elev-tags-off |
| Before/After key: Before has no "New"; After has no "remove" (75) | works | s6-stage-* |
| PNG export with the phase legend, following the stage; temporary swatch dashed | works | s6-export-both/before/after, s7-export-st57-after |
| Flags; "Add crop for …" opens the picker with a hint, then re-runs with every crop (2 images) after the corrections warning; with no PDF, or 4 crops already, a clear message (83, 84) | works | s2-add-crop-for-picker |
| Corrections: rename, phase, dimension value (geometry follows; a bad value is outlined red), delete flag; Undo all (80) | works | s6-corrected |
| Reload keeps the model, 4 corrections, crops (1 image, and 4 PDF crops) and the preset suggestion; Undo all works after the reload | works | s6-after-reload, s8-four-crops-after-reload |
| "Use preset" warning names the corrections; declining keeps the model, accepting applies the preset; an invalid suggestion is dropped with a note (81) | works | s6-preset-applied |
| Copy model, and the manual box when the clipboard is refused | works | s6 |
| New warnings: duplicateId, emptyView, labelMismatch, levelMismatch, phaseVsName; dimension callout reading differently | works | s5-warnings |
| Stated plan height (raised 2'-6", labeled as written); no height means drawn flat and flagged | works | s5-planHeight, s5-planNoHeight |
| An elevation gives a lone section its length (12', no slice label); a height disagreement warns (heightMismatch) | works | s5-loneSection, s5-loneSectionMismatch |
| Unanchored view shown apart with a flag and a viewNotPlaced warning; a detail shown apart | works | s5-unanchored |
| Live Claude call, real timings, real stalls | can't check here: needs claude.ai | — |

Screenshots are in `/tmp/claude-0/-home-user-civilview-3d/74893de3-dc16-59a0-9af0-2c99c236474d/scratchpad/app-checker/`. The user-facing ones, at scale 2, are `s6-*` and `s7-export-st57-after.png`.

## Left for the user
Whether to fix findings 1–5. A run inside claude.ai is still needed for real timings.
