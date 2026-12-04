# CivilView 3D — Spec

Labels: `ready-for-agent`

## Problem Statement

Heavy civil plans communicate geometry through 2D typical sections, details and notes: roadway sections, MPT layouts, utility profiles, wall and culvert details. Owners, inspectors, the public and even field crews struggle to picture what those drawings describe. Building a 3D model by hand in Civil 3D or SketchUp takes hours per detail, so it rarely happens for presentations, toolbox talks or public meetings.

The user also cannot install software (including Claude Code) on their own computer. Whatever gets built has to be built, run and viewed from a Claude cloud session and a web browser.

## Solution

CivilView 3D is a browser app. You drop in a screenshot of a civil detail sheet, paste spec callouts, or both. Claude reads the drawing, works out the discipline, and fills in an editable parameter form with the exact dimensions, elevations and slopes. The app then builds an accurate, to-scale 3D model of that detail, with dimension callouts, elevation tags, engineering materials, camera presets and a one-click high-resolution PNG export with a project title block.

Four disciplines are supported: Roadway, MPT, Utilities and Structures. Each has realistic sample presets, so the 3D engine works immediately without a drawing.

The app is built with React + Vite + Tailwind + three.js (@react-three/fiber, @react-three/drei) in strict TypeScript, and published as a private claude.ai Artifact so it runs in a browser with nothing installed. The source code goes to a GitHub repo and a zip file.

## User Stories

### Getting started
1. As a civil engineer, I want to open CivilView 3D from a link in my browser, so that I can use it without installing anything on my computer.
2. As a user, I want the app to open with a default roadway preset already rendered, so that I see a working 3D model immediately.
3. As a user, I want a "Load Sample Preset" dropdown for each discipline, so that I can test the 3D engine without uploading a drawing.
4. As a user, I want at least one realistic preset for every subtype (for example a 2-lane rural section, a 4-lane divided section, a lane closure, a shoulder closure, a storm run, a sanitary run, a cantilever wall, a box culvert and a bridge abutment), so that each geometry generator can be tried.
5. As a user, I want to switch disciplines with a clear tab or selector, so that I always know which module is active.

### Drawing upload and AI extraction
6. As a user, I want to drag a PNG or JPG screenshot onto a dropzone in the sidebar, so that I can feed a detail sheet to the app quickly.
7. As a user, I want to paste images from my clipboard, so that I can snip a region of a PDF plan and paste it straight in.
8. As a user, I want a text box for spec callouts and notes, so that I can add information the screenshot lacks or use text on its own.
9. As a user, I want to see a thumbnail of the uploaded image, so that I know the right sheet was attached.
10. As a user, I want an "Extract" button that sends the image and notes to Claude, so that dimensions are read for me.
11. As a user, I want Claude to detect the discipline and subtype automatically, so that the correct form and generator are selected.
12. As a user, I want the extracted values to fill in the editable form fields, so that I can review and correct them before trusting the model.
13. As a user, I want every value Claude extracted marked as AI-sourced, and values it couldn't find marked as defaults, so that I know what to check against the drawing.
14. As a user, I want any value that is out of range or inconsistent (for example an invert that runs uphill, or a footing narrower than the stem) flagged with a warning instead of silently breaking the model, so that bad reads are caught.
15. As a user, I want Claude to return its assumptions and any notes it could not map to a field, so that nothing on the drawing is lost.
16. As a user, I want a clear message when extraction fails or is unavailable, and the app to keep working with presets and manual entry, so that I am never stuck.
17. As a user, I want to pick a faster or a more accurate extraction mode, so that I can trade speed against accuracy on hard sheets.
18. As a user, I want no API key to manage, so that setup is zero and no secret is exposed in a web page.

### PDF drawings
(Stories 65–72 are numbered after the originals so earlier references stay valid.)

65. As a user, I want to drop, browse or paste a PDF (a single detail sheet or a full plan set, vector or scanned) into the same dropzone as images, so that I don't have to screenshot plans first.
66. As a user, I want page thumbnails with page numbers, rendered only as they scroll into view, so that I can find the sheet in a large set quickly.
67. As a user, I want to see the chosen page large, zoom in, drag a crop rectangle around the detail or use the whole page, so that a full 22×34 or 24×36 sheet becomes a legible image.
68. As a user, I want the crop rendered at high resolution (about 200 dpi, reduced only to fit the image limit) and told the resulting dpi, so that small dimension text stays readable.
69. As a user, I want vector PDFs to send their exact text from inside the crop alongside the image, so that numbers are read exactly rather than by eye.
70. As a user, I want to send up to two crops from one PDF (for example a typical section and its notes block), so that related information on the same sheet is read together.
71. As a user, I want to see the crop thumbnails before extracting and remove any of them, so that I know exactly what Claude will read.
72. As a user, I want clear messages for password-protected PDFs, files that are not valid PDFs, and pages or crops that render blank, so that I know what to do next.

### Parameter editing
19. As a user, I want each discipline's form grouped into logical sections (geometry, materials and layers, slopes, elevations), so that long forms stay scannable.
20. As a user, I want units shown beside every field (ft, in, %, H:V, mph), so that I enter values the way plans show them.
21. As a user, I want the 3D model to update live as I edit a field, so that I can see the effect of each change.
22. As a user, I want to reset a field or the whole form to the preset or extracted value, so that I can undo experiments.

### Roadway
23. As a roadway engineer, I want to set the number of lanes, lane width, and paved and unpaved shoulder widths on each side, so that the typical section matches the plans.
24. As a roadway engineer, I want to set the pavement layer stack (surface, binder, base, subbase) with thicknesses and materials, so that the pavement box is shown accurately.
25. As a roadway engineer, I want to set the lane and shoulder cross-slopes in %, crowned or superelevated, so that the drainage geometry is correct.
26. As a roadway engineer, I want to set cut and fill slopes as H:V, an existing-ground cross-slope and a ditch where relevant, so that the model finds the correct daylight points.
27. As a roadway engineer, I want an optional median (width, type), so that divided highways can be modeled.
28. As a viewer, I want translucent earth showing cut versus fill, so that the earthwork is understandable.

### MPT
29. As an MPT designer, I want to enter the speed limit and have taper lengths calculated per MUTCD (L = WS²/60 at 40 mph or less, L = WS at 45 mph and up), so that the closure is code-based.
30. As an MPT designer, I want to override any calculated value, such as a 20:1 flare rate or a fixed taper length, so that I can match the plan or agency standards.
31. As an MPT designer, I want to set the closure length and width, the lanes closed, and the shoulder taper, so that lane and shoulder closures can both be modeled.
32. As an MPT designer, I want the advance warning area, longitudinal buffer, work area and termination taper laid out in sequence, so that the full temporary traffic control zone is shown.
33. As an MPT designer, I want drums or cones placed at MUTCD channelizing spacing (or my override), so that device counts look right.
34. As an MPT designer, I want precast concrete barrier runs with a flared end treatment, so that positive protection can be shown.
35. As an MPT designer, I want advance warning signs at the correct distances, so that the approach is shown.
36. As a viewer, I want safety-orange drums and a gray concrete barrier on asphalt with lane striping, so that the scene reads like a real work zone.

### Utilities
37. As a utility engineer, I want to define a run of pipe segments between structures, with diameter, material, upstream and downstream inverts, length and slope, so that profiles are reproduced.
38. As a utility engineer, I want the slope calculated from the inverts and length (or an invert calculated from the slope), with a mismatch warning, so that the data stays consistent.
39. As a utility engineer, I want manholes and catch basins with rim elevations, sizes and sumps, so that the structures appear in place.
40. As a utility engineer, I want a cut-away of the trench showing the trench width, bedding, haunching, initial backfill and an optional trench box, so that installation details are clear.
41. As a utility engineer, I want crossing utilities (gas, water, electric, telecom) shown at a given station and elevation with a vertical clearance check, so that conflicts are visible.
42. As a viewer, I want the existing ground surface shown translucent above the pipes, so that I can see underground.

### Structures
43. As a structural engineer, I want a cantilever retaining wall with footing width, toe, heel, thickness, stem height, top and bottom stem thickness, batter and key, so that the wall matches the detail.
44. As a structural engineer, I want a box culvert with span, rise, number of cells, wall, top and bottom slab thicknesses, length, and headwalls or wingwalls, so that culverts can be modeled.
45. As a structural engineer, I want a bridge abutment with footing, stem, backwall, bridge seat, wingwall length and angle, and the bridge seat elevation, so that abutments can be shown.
46. As a structural engineer, I want vertical clearance and other clearances shown as dimensions, so that the key design checks are visible.
47. As a viewer, I want concrete, crushed-stone backfill and earth materials, so that the structure reads realistically.

### Viewport
48. As a user, I want to orbit, pan and zoom with the mouse, so that I can inspect the model.
49. As a user, I want directional shadows, so that the model reads with depth.
50. As a user, I want a scale grid with labeled major and minor lines in feet, so that the size is obvious.
51. As a user, I want camera presets (Isometric, Plan View, Cross-Section and Driver/Field Eye-Level), so that I get standard views in one click.
52. As a user, I want dimension callouts (extension lines, dimension lines, arrows and text) in 3D, so that the important values are shown on the model.
53. As a user, I want elevation tags at key points (top of pavement, inverts, top of wall, footing bottom), so that vertical data is readable.
54. As a user, I want to toggle dimensions and elevation tags on and off separately, so that I can produce clean renders or annotated ones.
55. As a user, I want labels that stay readable (face the camera, keep a sensible size), so that callouts work from any angle.

### Presentation export
56. As a user, I want an "Export Presentation PNG" button, so that I can drop the image into slides or reports.
57. As a user, I want to choose the export resolution (for example 1920×1080, 3840×2160), so that it looks sharp when projected.
58. As a user, I want a customizable title block (project name, project or contract number, sheet or detail reference, prepared by, date, company or logo text, and a "not for construction" note), so that exports look professional.
59. As a user, I want to choose which corner the title block sits in, so that it doesn't cover the model.
60. As a user, I want the export to match the current camera view and annotation toggles, so that what I see is what I get.
61. As a user, I want my title block settings remembered between visits, so that I don't retype them.

### Development and delivery
62. As the owner, I want the source code in a GitHub repo and as a zip, so that I have the code and can share it.
63. As the owner, I want to rebuild and republish the app from a Claude cloud session, so that I never need a local install.
64. As the owner, I want type-checking, unit tests and a production build all passing before a publish, so that every published version is sound.

## Implementation Decisions

- **Language and stack:** strict TypeScript, React, Vite, Tailwind, three.js via @react-three/fiber and @react-three/drei, and zod. The user's module names (roadway, mpt, utilities, structures) are kept, as TypeScript files.
- **Units:** US customary only. 1 world unit = 1 foot. Thicknesses are entered in inches where the plans use inches and converted inside the schema. Cross-slopes are in %, embankment slopes are H:V, and speed is in mph.
- **Coordinate convention:** +X runs along the alignment (station), +Y is elevation, and +Z is offset (right of centerline is positive). Elevations are real values, and the scene is shifted to a local origin so that geometry near large elevations (for example 1,250 ft) keeps its precision.
- **Discipline module interface (the core seam).** Each discipline exports one module object:
  - `id`, `label`, and a list of `types` (subtypes).
  - `schema`: a zod discriminated union on `type`. Each field carries metadata (label, unit, group, min, max, step, help). This single definition drives the form, the validation of AI output, and the generator inputs.
  - `presets`: named, realistic parameter sets, at least one per subtype.
  - `derive(params)`: computed values (MUTCD taper lengths, slope from inverts, daylight points) plus `warnings[]`.
  - `build(params)`: a **pure function** that returns a plain-data `SceneSpec`. A SceneSpec lists solids (an extruded profile or box/cylinder primitives, each with a material key), dimension annotations (two points, an offset direction and a label), elevation tags (a point and a value), and a suggested bounding box for the cameras.
  - A registry lists the four modules. The UI and the extraction step never use a discipline-specific API.
- **Rendering:** one generic renderer turns a SceneSpec into R3F meshes, lines and labels. Discipline modules never import React or touch the scene graph, which keeps them pure and testable.
- **Material library:** a fixed set of keys (asphalt, concrete, crushed stone, earth-cut, earth-fill, earth-existing (translucent), safety orange, white/yellow striping, steel, pipe materials such as RCP, PVC, DIP and HDPE, and water) mapped to tuned physically based rendering (PBR) materials. Modules refer to materials by key only.
- **Roadway geometry:** the section is built as 2D polylines (pavement layers, shoulders, foreslope/backslope, existing ground) and extruded along X for the alignment length. Daylight points are where the cut or fill slope line meets the existing ground line.
- **MPT geometry:** the zone is laid out along X. The taper length L comes from the MUTCD formula using the offset width W and speed S, unless overridden. Device spacing defaults to MUTCD values (spacing in feet ≈ speed in mph in tapers, 2× in tangents) and can be overridden. Precast barrier is modeled as segments of the standard F-shape or New Jersey shape profile (12.5 ft or 20 ft sections).
- **Utilities geometry:** pipes run between structures at their real inverts. Structures are cylinders or boxes from rim to sump. The trench is a cut-away section showing the bedding and backfill zones, with an optional trench box. Crossings are perpendicular pipes, with clearance dimensions computed outside-diameter to outside-diameter.
- **Structures geometry:** wall, culvert and abutment profiles are built as 2D polygons and extruded. Wingwalls are separate extrusions rotated to their flare angle.
- **Extraction uses the claude.ai `sample` capability with image input**, not the Anthropic API directly. This replaces the earlier proxy and `VITE_ANTHROPIC_API_KEY` design, because the app runs as a published claude.ai Artifact and the user cannot run anything locally. There is no API key, no secret in the bundle and no backend.
  - It sits behind an `Extractor` interface (input: image blob(s) and notes; output: model text, parsed into `{mode: 'faithful', model, presetSuggestion?}`; see "Build decisions (settled)" below), so that a direct-API extractor could be added later for a local or self-hosted build.
  - The prompt (`src/extraction/prompt.ts`) asks for a drawing-faithful model and offers the module registry (each discipline's field list, units and conventions) only for an optional preset suggestion. Claude must return strict JSON only. The model is validated against the faithful schema; an invalid or cut-off reply gets one retry asking for compact JSON. A preset suggestion is validated field by field against its module's zod schema: invalid or missing fields fall back to the preset defaults and are flagged, and an unknown discipline or type drops the suggestion.
  - Mode selector: "Accurate" (the complex model tier, or Opus 5.5 where the runtime allows naming it) is the default. "Fast" uses the quick tier.
  - If `sample` is unavailable or the viewer declines it, the extraction panel shows a clear notice. Presets and manual entry still work.
- **PDF input (`src/extraction/pdf.ts`, pure math in `pdfGeometry.ts`).** `sample` accepts images only, so PDFs are rasterized in the browser and enter extraction as ordinary image Blobs plus extra prompt text; the `Extractor` interface is unchanged.
  - pdf.js (`pdfjs-dist`, exact version pinned) is bundled by Vite and loaded lazily on the first PDF, because Artifacts load external scripts only from approved CDNs. The worker is a same-origin bundled asset (`?url` import, emitted as `.js` so any host serves it as JavaScript, and re-printed ASCII-only by terser at build time because the Artifact host rejects files containing the raw control bytes pdf.js embeds in strings). If a Web Worker throws or does not report ready within 8 s, the same worker module is imported onto the main thread (pdf.js "fake worker"): slower, but it works.
  - Interface: `loadPdf(file)` → page count, lazy thumbnails and pages; `renderRegion(page, rect, targetDpi, maxPx)` → PNG Blob; `textInRegion(page, rect)` → text. Crops are normalized rectangles (0–1 of the displayed, rotation-applied page), so they are independent of display zoom.
  - Render scale = min(target dpi / 72, (2400 − 2) / crop long side in points, canvas-area cap). The 2 px margin absorbs outward rounding, so a crop never exceeds the image limit and is never re-encoded as JPEG.
  - Text in a region: pdf.js text items whose centre (rotated text included) falls in the crop, grouped into lines top-to-bottom and left-to-right. It is appended after the user's notes under "Text extracted from the PDF region (exact values)", and the prompt tells Claude this text is authoritative for numbers when it conflicts with the image. An empty text layer (scanned PDF) sends the image only.
  - At most 4 crops per extraction, and never more than `sample.limits().images.maxCount` (the extractor errors instead of silently dropping extra images).
  - Errors: `PasswordException` → password-protected message; any other load failure → not-a-readable-PDF message; a render where every pixel matches the first → blank-page message. Files over 100 MB are refused before reading.
- **Export:** the WebGL canvas is re-rendered offscreen at the chosen resolution, then composited with an HTML-canvas-drawn title block and scale note. The PNG is saved through the claude.ai `downloads` capability. If that capability is missing, it falls back to a normal browser download link.
- **Persistence:** the title block settings and the last-used discipline and parameters are kept in browser storage, with every access wrapped in try/catch. No shared state, and no `db` capability.
- **Hosting:** the production Vite build is published as a private claude.ai Artifact, with built assets passed as supporting files and the capabilities `sample` (images) and `downloads`. The Artifact link is how the user runs the app.
- **Delivery:** source code is pushed to a GitHub repo (the user supplies or approves the repo name, and the session needs push access attached), and a zip of the source code (without node_modules or dist) is produced in the working directory.
- **Quality gate:** `tsc --noEmit` (strict), `vitest run` and `vite build` must all pass before any publish or push.

## Testing Decisions

- **Seam (confirmed by the user):** the discipline module interface. Two kinds of test only:
  1. The engineering math in `derive()`: computed values and warnings for given parameters.
  2. Every preset passes its schema, and `build()` on it returns a non-empty SceneSpec with no warnings from `derive()`.
  No React, WebGL, rendering or snapshot-of-mesh tests.
- **A good test** checks engineering behavior an engineer would recognize, for example:
  - At 55 mph with a 12 ft offset, the merging taper is 660 ft.
  - At 35 mph with a 12 ft offset, the merging taper is 245 ft.
  - With a 20:1 override, the taper is 240 ft for 12 ft.
  - A 2:1 fill slope on a flat existing ground with a 6 ft fill height daylights 12 ft beyond the shoulder hinge.
  - An invert drop of 2.00 ft over 200 ft gives 1.00% slope.
  - An uphill invert produces a warning.
  - A wall footing narrower than the stem is rejected.
  - Every preset passes its schema and builds without warnings.
  - Pavement layer depths in the SceneSpec add up to the entered total.
- **PDF tests** cover only the pure math in `pdfGeometry.ts`: dpi/scale choice against the image and area limits, normalized-crop to pixel conversion, drag-to-rectangle, text-in-region filtering and ordering with canned pdf.js-shaped text items (including rotated text), and blank-render detection. A prompt test checks that the PDF text block is present, labeled and marked authoritative. pdf.js rendering itself is checked by hand in headless Chromium, not in Vitest.
- **Extraction tests** sit at the same seam: canned Claude JSON responses (valid, partial, wrong units, unknown discipline, malformed) go through the validator, and the test asserts the resulting form state and flags. The live `sample` call is not exercised in tests.
- **Prior art:** none. This is a new repo. Vitest becomes the convention.

## Out of Scope

- Horizontal curves, vertical profiles, superelevation transitions along stations, and corridor modeling (alignments are straight runs in v1; see Planned for v2).
- Metric units.
- OCR of scanned PDFs beyond what Claude reads from the rendered image, and reading a whole plan set in one pass (the user picks a page and up to two crops; drawing-faithful mode plans for up to about 4).
- DWG/DXF/LandXML import and export.
- Structural design checks (stability, reinforcing design). Only geometry and clearances are shown. Drawing-faithful mode draws the bars a sheet shows, for presentation only (see Planned: drawing-faithful modeling).
- Exporting 3D models (glTF, IFC). Only PNG export.
- Multi-user collaboration, accounts, and saved projects shared between people.
- A local-install workflow, or a backend proxy for the Anthropic API.
- Animated traffic, construction sequencing, and quantity takeoffs.

## Planned for v2

- **Curved alignments:** horizontal curves (PC/PT, radius) and vertical profiles (PVI and vertical curve length), with the typical section swept along the 3D alignment. This includes superelevation transitions on roadway, MPT tapers around curves, and utility runs that follow curved streets. The `build()` output would gain an alignment and its solids would be swept along it rather than extruded straight; the module interface otherwise stays the same.

## Planned: drawing-faithful modeling

Labels: `scope-settled`, `build-decisions-settled`, `built`. The goal, audience, success and scope below were settled with the user (grilling Q1–Q23, all at the recommended answer). How to build it was settled in a second round (build Q1–Q24, under "Build decisions (settled)"), and refined while building ("Settled while building"). All seven slices are built; see "Build status".

### Problem
Extraction can only pick one predefined subtype and fill its fields. Anything outside those fields lands in `unmapped` and shows as "Not modeled". When no subtype fits, Claude forces the nearest one:
- A permanent barrier end with stone curb and gutter was modeled as an MPT lane closure, the only type with barrier and flare fields.
- An abutment backwall-repair section lost its approach slab, pedestal, keyway, construction joint, waterstop, saw cut, drill-and-grout bars and reinforcing.

The app can only draw finished products it was programmed to know about. Users need to see whatever the drawing shows, in the state it shows: existing, removal, under construction or finished.

### Goal and audience
- **Goal:** show exactly what the drawing shows, and nothing more. Never invent geometry. Never substitute the "closest" element type: a permanent barrier must never come out as an MPT lane closure. Faithful beats complete-looking.
- **Audience:** people who already read plans (the user and field crews) and want to understand a detail in 3D. Presentation polish is secondary.
- **Accuracy:** dimensions use the drawing's stated values, for visual understanding only. The model is not a source for layout, field measurement or quantities.

### Direction
**Drawing-faithful** mode is the default for every upload. Claude describes the geometry the drawing shows, rather than choosing a subtype. The generic renderer already draws any `SceneSpec`, and extruded profiles are already a solid kind. Subtypes stay as presets and engineering checks, used only when a drawing genuinely matches one. They stop being the limit on what can be modeled.

### User stories
73. As a user, I want any section, plan or elevation detail turned into 3D as drawn, even when no preset matches, so that I am never limited to the built-in types.
74. As a user, I want every region on the drawing (approach slab, existing stem, new backwall, keyway, curb, gutter, bedding) modeled as its own labeled element with its material, so that nothing on the detail is dropped.
75. As a user, I want each element tagged existing to remain, existing to remove, new or temporary, styled differently in one view, with a before/after toggle, so that I can show a rehab detail the way the sheet shows it.
76. As a user, I want the drawing's construction lines (saw cuts, construction joints, waterstops, centerlines) and its dimension strings shown in 3D, so that the model reads like the sheet.
77. As a user, I want a section extended by the length the drawing states, or, when it states none, shown as a short slice labeled "typical section, length not shown on drawing", so that no length is ever invented silently. A plan crop can give the path to sweep a section along, for barrier ends, transitions and flares.
78. As a user, I want my crops shown beside the 3D view with every callout listed and marked modeled, labeled or flagged, so that I can check the model against the drawing at a glance.
79. As a user, I want dimension chains checked (segments add up to overall dimensions) and estimated sizes flagged, so that bad reads are caught.
80. As a user, I want to correct any element: edit a value, relabel it, change its phase or delete it, so that fixing a misread takes seconds. Freeform 3D editing is out.
81. As a user, I want extraction to say "no matching type" and use drawing-faithful mode, instead of choosing an unrelated preset, so that I never get a wrong model.
82. As a user, I want to build one model from several views of the same thing (plan, section, elevation, existing and proposed sections, the notes and the sheets they reference), up to about 4 crops, so that details drawn across views come out whole.
83. As a user, when a callout says "see Note 6" or "see DWG ST-45", I want the app to ask me to add that crop, naming the reference, so that referenced information gets read instead of dropped. If I decline, the reference stays a flagged label.
84. As a user, I want items that are referenced but not on my crops, or are illegible, shown as flagged labels at their location with a prompt to add a crop or type the value, so that nothing is guessed and nothing disappears.
85. As a user, I want reinforcing and drill-and-grout bars drawn straight at their stated spacing and embedment, labeled with the mark and its decoded meaning from the bar list (for example "4BAG03 = #4, Begin (South) Abutment, galvanized, seq. 03"), so that the model shows what the sheet shows. This is for presentation only, with no structural design.
86. As a user, I want labels, rebar, dimensions and phases each on a layer I can toggle, all on by default, so that a busy model stays readable.

### Settled decisions (from the user)
- **Faithful is the default** (Q2, Q8, Q81). Presets are used only on a genuine match. The nearest-preset fallback goes away.
- **Input** (Q3, Q19): one model per detail, from up to about 4 crops of the same thing. Whole sheets and multi-sheet assemblies are out.
- **Phases** (Q4, Q14, Q20): four phases with distinct styles.
  - existing to remain: muted
  - existing to remove: ghosted, hatched or red
  - new: full color
  - temporary: dashed or orange (MPT, forms, shoring)
  
  There is one view with a before/after toggle, and no stage-by-stage stepping or animation.
- **Reinforcing** (Q7, Q22): drawn for presentation only, as straight bars with decoded labels. Bend shapes from the bar list come later. This narrows the "Structural design checks" line in Out of Scope: bars are drawn, but nothing is designed or checked.
- **Missing information** (Q9, Q21): flag it in place and ask for the crop. Never guess a value.
- **Depth** (Q15): use the stated length, otherwise a labeled typical slice.
- **Corrections** (Q16): value, label, phase and delete only.
- **Verification** (Q17): crops sit beside the 3D view with a callout checklist.
- **Layers** (Q18): toggleable, all on by default.
- **No dedicated rehab subtype for now** (Q13). Revisit only if faithful mode keeps getting rehab details wrong.

### Success criteria
- **Acceptance fixtures:** two details from the I-87 over Wallkill River rehab plans (TAA 23-25B), listed in `fixtures/README.md`. The PDFs are kept out of git.
  - **Test 1:** ST-26 Proposed Backwall Sections. It has existing and proposed sections, Type D waterstop, keyway detail, and Notes 1–7. Note 6 points to ST-45. Bar marks decode from ST-61 and ST-62.
  - **Test 2:** ST-55 Approach Drainage Details: stone curb layout at the end of the barrier, stone gutter section, curb taper and curb joint. The barrier end itself is on ST-52 and ST-53.
- **Pass:** every callout on those details is either modeled or labeled in place. Nothing lands in a "Not modeled" list and nothing is substituted. The user's full "Not modeled" list from the original runs is the checklist; it is still owed, or it can be regenerated by running these sheets.
- **Generalization check:** a second set (concrete surface repair, staged abutment plan, pedestals, strip seal joint, barrier section, approach slab, temporary tie-downs, transverse section) must not regress while tuning for the two tests.
- **Priority after the tests** (Q12):
  1. bridge rehab and roadway edge details
  2. drainage
  3. MPT/staging
  4. walls and foundations

### Out of scope for this work (Q10)
Structural design and code checks, quantity takeoffs and estimates, CAD or BIM export, whole-sheet or multi-sheet assembly, construction-stage animation, interpreting specs or notes beyond the crops, and freeform 3D editing.

### Build decisions (settled)
Settled with the user in a second grilling, build Q1–Q24, all at the recommended answer. Terms are defined in `GLOSSARY.md`. The why is in `docs/adr/0001` (faithful replaces subtype-first) and `docs/adr/0002` (presentation-only rebar).

**Faithful model (the intermediate representation)**
- **One `View` per crop** (Q1). Each view has its own 2D frame and a view type: `section`, `plan`, `elevation`, or a text-only `notes`, `barList` or `legend` view.
  - A view holds `Element`s, `Annotation`s, `DimensionString`s, `Bar`s and `Flag`s.
  - Coordinates are in feet, built from the drawing's dimension strings. Each edge carries a confidence of `labeled`, `derived` or `scaled`.
  - An element drawn in several views keeps one `id` across them.
- **Axis mapping by view type** (Q6). The view's (u, v) maps to world axes as follows: section → (Z, Y), plan → (X, −Z) (not mirrored, see below), elevation → (X, Y). Text-only views carry no geometry. They supply labels, bar-mark decoding and referenced values.
- **Bars** (Q10). A bar has:
  - a mark;
  - its decoded meaning, taken from a cropped bar-list view, otherwise the bare mark plus a flag;
  - the view it is drawn in;
  - a straight segment, or a point when the bar runs through the section plane;
  - its spacing and its extent along the path;
  - its embedment, where stated.

  It is drawn as a cylinder at the bar size's diameter, repeated at the spacing. Bend shapes come later.
- **Extraction result** (Q11): `{ mode: 'faithful', model: FaithfulModel, presetSuggestion?: { discipline, type, params } }`.
  - `unmapped` is removed. Anything not modeled becomes a `Flag`.
  - `parseExtraction` no longer throws on an unknown discipline and no longer falls back silently to the first type. An invalid preset suggestion is dropped.

**Lining up views, depth and sweeps**
- **Anchors** (Q7). Each geometric view declares one `Anchor`: a named reference line (for example "℄ of stone gutter", "end of barrier") or an elevation datum.
  - The first geometric view defines the model origin. Each later view anchors to a reference that an earlier view names.
  - Shared element ids are cross-checked: widths must agree to ±⅛", otherwise a warning is raised.
  - A view that cannot be anchored is shown separately and flagged, never placed by guesswork.
- **Depth, in priority order** (Q8):
  1. a plan or elevation view containing the same element id;
  2. a stated length;
  3. a 2'-0" typical slice labeled "typical section, length not shown on drawing".

  Plan elements take height from section or elevation views, then from stated heights. With neither, they stay flat outlines and are flagged.
- **Sweeps now** (Q9). Paths are made of lines and circular arcs (center, radius, angle), joined with mitres, plus a piecewise-linear height or elevation profile along the path (Test 2's curb taper). Spirals, stationing and superelevation stay in v2 "Curved alignments", which will reuse this sweep.

**Routing, calls and materials**
- **Always faithful** (Q2). There is no confidence threshold. A matching subtype is only a "Use preset X" button, and its full params come back in the same call. The old subtype path runs only from that button or when the user picks a preset by hand.
- **One `sample` call** with all crops (Q15). The cap is `min(4, sample.limits().images.maxCount)`. Invalid or truncated JSON gets one retry asking for compact output, then a clear error.
- **Materials** (Q16): add `stone`, `stone-fill`, `bedding`, `repair-mortar`, `waterstop`, `timber` and `generic`. Any material not in the set becomes `generic`, labeled with the drawing's material text, and is never mapped to the nearest material.

**Phases, checks and display**
- **Phase in `SceneSpec`** (Q5). Phase is an optional property on solids and annotations, defaulting to `new`, so existing modules are unchanged. The renderer applies the four styles. `remove` hatching is a shader pattern, not geometry (Q18).
- **Before/after toggle** (Q5): Both (default) shows all four phases; Before shows `existing` + `remove`; After shows `existing` + `new` + `temporary`.
- **Checks** (pure, unit-tested):
  - outlines are closed and don't self-intersect;
  - dimension strings add up within tolerance;
  - every labeled dimension matches its outline to ±⅛";
  - adjacent regions don't overlap. This check runs in sections only, on the Before set and the After set separately, never across them, and touching edges are allowed (Q12).

  Mismatches show as warnings.
- **Confidence styling** (Q17): `labeled` values show as written; `derived` values get a "calc" tag; `scaled` values show "≈ value" in amber and get a checklist entry. Elements with a scaled edge are outlined in amber in the table.
- **Construction lines** (Q18) are drawn on the element surfaces along the full path, labeled at the near end. A waterstop is a thin `waterstop` element when its size is shown, otherwise a labeled line.

**Verification and corrections**
- **Callout checklist** (Q13). Each crop gets `callouts[]`: the exact text, a status (`modeled` / `labeled` / `flagged`) and the linked ids. Clicking a callout highlights the linked element in 3D, and the reverse. No boxes are drawn on the crop.
- **References** (Q14). Each reference shows an "Add crop for …" button that opens the page picker. Adding the crop re-runs extraction on all crops and replaces the model, with a warning if corrections would be lost. Declining leaves a flagged label.
- **Corrections** (Q4): the editable element table only (value, label, phase, delete). Plain-language edits come later.
- **Overlay** (Q3): deferred until the acceptance tests pass. The checklist is the verification for now.
- **Persistence and export** (Q21). The last faithful model and its corrections are kept in browser storage. The PNG export gets a legend for the phases present.

**Code, tests and order**
- **Layout** (Q19): a pure `src/faithful/` folder (`ir.ts`, `convert.ts`, `sweep.ts`, `register.ts`, `checks.ts`), with no React and no three.js. UI goes in the existing `src/ui/`.
- **Golden IR** (Q20): hand-written faithful-model JSON for Test 1 and Test 2 in `tests/fixtures/`, with dimensions and labels only, and no images, seals or names. It drives the unit tests and is the canned `sample` reply in the browser check. The PDFs stay local.
- **Build order** (Q22). Each slice ends green on `npm run check` and the browser check.
  1. IR, converter and checks for a section only (Test 2 gutter section as a typical slice), plus phase styles and the toggle.
  2. Sweep, anchors and height profile: Test 2 complete on golden IR. **Checkpoint with the user** (Q23).
  3. Extraction: new prompt and result, preset suggestion, up to 4 crops, retry; `unmapped` and the old "Not modeled" display removed.
  4. Verification UI: checklist, highlighting, layers, confidence styling, flags and references.
  5. Corrections table and persistence.
  6. Test 1 (ST-26 backwall with ST-45 and ST-61/62). **Checkpoint with the user.**
  7. Generalization pass, PNG legend, docs, and republish to the same artifact URL.

**Settled while building** (beyond build Q1–Q24; all in code and tests)
- **Plan is not mirrored.** Plan (u, v) maps to world X = u, Z = −v, not (X, Z) as Q6 said, so a plan seen from above reads as on the sheet. (Approved by the user in the third grilling, Q25.)
- **Swept sections' end cut.** Rails that never meet the end-cut line (e.g. the gutter's inner ledges under the curb) stop square to the path where the last rail meets it, and a flag says so. Only the far end can be cut; the near end is square.
- **Elevations give plan elements their heights.**
  - A plan band with the same id in an elevation is swept with the bottom and top drawn there, along the path (Test 2's curb taper). Past the elevation's extent, the last height holds only if the element has a break line (`continues`); otherwise it is flagged.
  - A plan outline that is not a band (a pedestal, a skewed backwall) is raised the same way: it is cut at each station where the elevation's profile bends, so a crowned top is followed exactly (ST-21). Its length along the elevation's line is cross-checked against the elevation, and an outline longer than its elevation is flagged.
  - An element drawn only in an elevation, with no plan shape, is outlined on the elevation and flagged, never dropped (ST-23's pier cap).
- **Plan elements with no height** (e.g. concrete backing) are drawn flat on the ground as dashed outlines and flagged.
- **Overlap is checked only in sections.** A plan or an elevation is a projection: elements at different heights or depths overlap as drawn (ST-21's pedestals stand in front of the backwall).
- **Reference lines.** Annotations with no phase show at every stage. A dimension follows the phases of the elements it measures; reference lines don't count.
- **Two sections of one cut** (existing and proposed) anchor with `{ref, self}`: the later view's line `self` lands on the earlier view's line `ref` (e.g. bearing centerlines). They share one extrusion; a shared element id is drawn once and its widths are cross-checked.
- **Bars.**
  - `endOn: true` makes a set of dots one entry with one label. A bar drawn with several points is drawn leg by leg (a U as three straight legs). An unstated size is drawn as #4 and flagged. Bars sit on a Rebar layer.
  - In a section drawn alone, bars repeat along the slice at their spacing. In an elevation they are drawn once, in its plane, as drawn. Bars in a plan or a swept section, and bars seen end-on in an elevation, are labeled and flagged rather than drawn, because their run isn't shown.
- **Levels.** Written elevations (EL. 203.28) become elevation tags in every kind of view.
- **Stages are not phases.** STAGE 2 / STAGE 3 lines are `limit` annotations labeled as written; the work keeps its phase.
- **Tables.** A value that varies by item and is only in a table (pedestal height H) is flagged and drawn at its scaled size, never picked from one row.
- **Corrections.** Correcting a u or v dimension stretches the view: everything at or beyond the segment's far witness point moves by the change, bars and levels included. Aligned and radius values change only the number. A deleted item's callouts stay on the checklist, unlinked and flagged. The model as extracted is saved too, so "Undo all" works after a reload.
- **Flags in 3D** show their first ~40 characters; the panel lists them in full.
- **Details are shown apart.** A later section or elevation with no anchor (an enlarged fascia or stud detail) is drawn beside the model, past its far side, at its own scale, labeled "detail, shown apart (not placed in the model)". An elevation detail keeps its own axes (u along X, v up Y) with its unknown depth along Z, and a detail with no stated length is labeled as a typical slice.
- **Views that can't be anchored are shown apart, flagged** (Q7, confirmed as Q26). A view whose anchor names nothing, a second plan, or an elevation with nothing to unfold along is drawn apart the same way, with a flag saying why, and a `viewNotPlaced` warning. It is never dropped, and it doesn't stop a later view becoming the origin.
- **Stated plan heights** (Q8). A plan element may carry `height` (value, label as written, optional bottom) for a height stated in words or a callout. It is used only when no section or elevation draws the element, and is labeled as written.
- **An elevation gives a lone section its length** (Q8 depth 1). With no plan, an elevation anchors to a horizontal line of the section with `{ref, self}` (e.g. top of footing). Elements it shares with the section run along X as long as it draws them; their heights are cross-checked (`heightMismatch`). Its own lines and dimensions are drawn on the section's near face; an element only it shows is outlined and flagged.
- **Crops and the preset suggestion survive a reload** (Q21, Q17). Crops are saved as small JPEGs (long side 1,200 px). If storage is full the model and corrections are saved without them; a stored suggestion that no longer names a real type is dropped.
- **Using the preset asks first** (Q14, Q28): "Using the preset replaces the drawing model…", naming the corrections that would be lost.
- **Bars in plans and swept sections stay labeled, not drawn** (Q27): their height isn't shown, so drawing them would invent it. Approved as a limit; the checklist shows each one.
- **Checks from the reply fuzzer** (approved by the user; `docs/reports/2026-12-03-reply-fuzzer.md`). Each catches a mistake that used to reach the user looking right:
  - `duplicateId`: the same id twice for one kind of thing in a view;
  - `emptyView`: a section, plan or elevation with nothing drawn;
  - `labelMismatch`: a dimension's value disagrees with the measurement its label states (labels that state none, such as H or VARIES, are skipped);
  - `levelMismatch`: in a section or elevation, a level whose label disagrees with the others' heights;
  - `phaseVsName`: an element marked a phase its own name contradicts ("Existing girder" marked new);
  - `dimOffOutline` is now raised per witness point, so one stray point can't hide another;
  - the checklist reports a callout that states a measurement but is linked to a dimension that reads differently, or that names a bar mark but is linked to another bar.
- **Checklist rows show phase, and unnamed elements are listed** (changes Q13, approved by the user). Each callout row shows the phase of the elements it links to, since only the user can tell a swapped phase from the drawing. Each view lists the elements no callout names, "drawn but not called out: check each is on the drawing". A drawn region may rightly have no callout, so this is a list to check, not an error.
- **Overlap slivers.** Edges that cross count as an overlap only where the crossing goes deeper than ⅛": a barrier dipping 0.005" into the deck it sits on is touching.
- **Bars count as modeled.** A callout marked modeled may link to a bar, since bars are drawn as solids.
- **Warnings fold.** More than three warnings of one kind are listed under one expandable heading.
- **Reading progress and copying.** While Claude reads, the panel shows elapsed time and characters received, says when it asks again, and hints at a stall after 3 minutes with nothing back in the current ask. "Copy reply so far", "Copy Claude's reply" and "Copy model" let a user hand a run over for checking.
- **Every read is timed.** For each ask: time to first words (none on a stall), total time, reply size, and why Claude was asked again. The panel shows it in one line after a read, and both reply copies carry it as a first line (`CivilView 3D read: Accurate · 3 crops · first words 1:12 · …`), which doesn't stop the reply being read back. Crop advice says "tighter", never "fewer": fewer crops means less in the model.
- **Phase legend** (Q21). The exported PNG gets a "Phases" box in the corner opposite the title block, listing the phases on screen at the current stage (Before has no "New"). Swatches follow the 3D styles: remove hatched, temporary with a dashed edge. The on-screen key follows the stage too.

### Build status
All seven slices are built (slices 1–6 in commits `63f0861` … `eef1408`; slice 7 after). Both acceptance tests and all ten generalization sheets pass on their golden models.

**Generalization pass** (slice 7). One detail per sheet of `fixtures/2-generalization-set.pdf` was read by hand into a golden model (`tests/fixtures/generalization/`, generated by `gen_generalization.py`), and each must pass every check with every callout linked (`tests/generalization.test.ts`). The sheets drove these changes:
- plan outlines raised by their elevation (ST-21, ST-23, ST-24, ST-25);
- elevation-only elements outlined and flagged instead of dropped (ST-23);
- overlap checked in sections only (ST-21);
- bars and levels no longer silently dropped outside sections drawn alone;
- prompt rules for plan shapes and their elevations, stages and tables.

What each sheet tests is in `tests/fixtures/README.md`.

**What the sheets turned up** (reported by the checks, not reconciled):
- ST-55: the ordinate dimensions make stone A–B 4'-1.7" against "4'-1" (TYP.)".
- ST-26: the proposed section draws the keyway about 4" × 3½" (scaled), but the keyway detail says 1½" deep. The deck slab is not marked existing or new; it is shown as existing and flagged.
- ST-62 (bar list): 7BAG02 is listed as 167 bars, which matches 9" spacing rather than the 1'-0" on ST-26. The verticals (8'-10.3" long) are drawn about 6'-2" in the section. Neither is modeled yet; both are notes for when bar lists are read.
- ST-48: the width chain 20'-10" + 32'-3¾" makes 53'-1¾", but the overall reads 53'-1¼".

**How it was verified** (rerun before republishing):
- `npm install`, then `npm run check` (tsc, Vitest, vite build).
- Browser: `npx vite preview --port 4173`, driven with the preinstalled Playwright and Chromium (launch args `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`).
  - Extraction: `window.claude.use('sample')` is stubbed through `addInitScript` to record the prompt and images and return a golden model (`tests/fixtures/test2-st55.json` or `test1-st26.json`, wrapped as `{"model": …}`). Slices 3–6 dropped the fixture PDF on the file input and cropped page 5 (ST-55) three times; they checked the retry, the preset button, the checklist, two-way highlighting, layers, "Add crop for …" (re-runs with 4 images), corrections, reload persistence and Undo all. Slice 7 re-ran extraction with a rendered page image and the three built-in samples, with no console errors.
  - Any golden model can be opened directly by writing `{model, original: model, corrections: 0, notes: []}` to localStorage `civilview3d.faithful.v1` before load; the generalization models were checked that way.
  - Export: `downloads` is stubbed to capture the PNG; the legend was checked on Both (ST-27) and After (ST-57).
- The real Claude call only runs inside claude.ai. The first real run (ST-32, Accurate, three crops) is kept in `tests/fixtures/real/` with `tests/real-replies.test.ts`. It found that witness points were put on dimension lines (prompt fixed), that bar callouts were wrongly reported, that a rounding sliver was reported as an overlap, and that detail views were hidden (all fixed).

### Next session: Accurate reads that stall
**Where we are.** In the live app, the first ST-32 Accurate run took over 5 minutes, then succeeded on a rerun: a good model (see `tests/fixtures/real/`). An ST-21 Accurate run (plan, elevation, notes) sent nothing for 3+ minutes and the stall note appeared. The same ST-21 crops in Fast finished but skimmed:
- the reply was rejected (a 2-segment dimension with 2 points);
- the plan had no elements, and about 60 callouts were "labeled" with no links;
- the new backwall was marked "remove";
- it said NOT TO SCALE where the sheet says 1" = 10'.

So Fast is not the answer.

**The user's rule:** nothing in the model may be sacrificed to make reads faster or more reliable. Every fix must keep the reply as complete as an Accurate read.

**Options to decide on together:**
1. Time every run: first words, total time, reply size, retries. **Built**; the user chose to decide 2 and 3 from real timings.
2. Read one crop at a time, passing each later call the views already read (ids, lines, anchors), so cross-view links are kept. Changes build Q15 (one call with all crops); must not lose cross-view accuracy.
3. Move the subtype catalog (14k of the prompt's 24k characters) to a small follow-up call, made only when Claude says the detail matches a type. Changes build Q2; the model itself is unaffected.
4. Re-run ST-32 to see whether the witness-point prompt fix worked, and ST-21 with tighter crops (around the construction joint, plan and elevation).

### Test set, rulebook and agents (third grilling, settled)
Settled with the user, all at the recommended answer.

- **The goal is never silently wrong** (Q8). Every disagreement with a hand-read golden model must be caught by a check or a checklist row. Agreement with the golden models is the score, kept per drawing type.
- **What counts as a match** (Q21):
  - a labeled dimension must match to 1/16";
  - a scaled value must be flagged as scaled and within 5% or 1", whichever is larger;
  - every golden element must be present, with the right phase;
  - every callout must be linked.

  A miss that no check or checklist row catches is a silent failure, and it fails the run.
- **The test set** (Q9, Q10):
  - drawing types: structures, roadway typical sections, MPT, utilities, drainage, standard sheets, and scanned or photographed sheets;
  - sources: the user's uploads (never committed, like the fixture PDFs), public NYSDOT sheets, and synthetic drawings rendered from known models with variations (scale, rotation, scan noise, no text layer, crowded callouts).
- **Golden models** for real sheets are drafted by an agent in `gen_*.py`. Each stays "unverified", and out of the score, until the user checks it against the sheet in the app (Q11).
- **Real reads by agents** (Q13, Q19, Q20):
  - a test-only extractor calls the Claude API with the app's exact prompt, using the model the app's Accurate mode uses, never a cheaper one;
  - each sheet is read 3 times and scored on the worst read;
  - a run is capped at 66 reads (22 sheets: 16 synthetic, clean, scan, not to scale and skewed, and 6 verified NYSDOT standard sheets), and an agent asks before exceeding it;
  - token use is reported;
  - the API key is entered by the user in the environment's secure form, never in chat.
- **One rulebook** (Q14–Q18): `src/extraction/rules.ts`.
  - It has a core that applies to every sheet, plus a chapter for each drawing type.
  - Each rule records the sheet or reply that taught it, and names (by its exact name) the one test that holds its lesson in code: the behaviour, check or golden model the rule is about.
  - Code tests can't show that a prompt rule changes what Claude does. Only a scored run can: a rule whose lesson a real read keeps missing is the prompt tuner's evidence.
  - A rule is also a check wherever it can be checked in code.
  - Every rulebook change must keep every golden sheet passing.
  - The prompt and `docs/READING-RULES.md` are generated from it.
  - Which chapters go with a read waits for the timing data.
- **Seven agents** (Q1, Q3–Q7, Q12) are defined in `.claude/agents/`:
  - reviewer;
  - fixture checker (needs the sheet PDFs uploaded into the session);
  - prompt tuner (edits only the rulebook and prompt, each change citing a real-reply finding, marked unproven until a real re-run, never touching a Q-decision);
  - app checker (drives the built app with real replies played back, against the user stories);
  - corpus builder;
  - synthetic drawing maker;
  - reply fuzzer (proves broken and subtly wrong replies are caught).

  Their shared rules are in `docs/agents/RULES.md`, which each agent reads first. They run on demand with the session's own model and effort. They never commit or push. The ones that edit work in their own worktrees and run `npm run check`.
- **Reports** go to `docs/reports/<date>-<agent>.md`, with a per-type `docs/reports/SCOREBOARD.md` (Q22).
- **How a scored run works** (built). `npm run score` reads each sheet in `scripts/score/sheets.json` through the Claude API with the app's exact prompt, crops (PDF pages rendered to 2,400 px with their text layer) and Accurate model, through the same parse-and-retry path as the app (`src/scoring/`, which the app never imports). It runs adaptive thinking at effort `high`, set explicitly. There is no fallback model: a refusal is a failed read. Each sheet is read 3 times and scored on its worst read. A failed read counts as the worst. A run stops before a sheet that would pass the 66-read cap. Scoring (`scoreRead`) matches views by type and title, elements by name, and dimension segments by axis and value, to Q21's tolerances. A miss is *caught* when a warning, flag or checklist problem names it; otherwise it is a silent failure. The report leads with silent failures. `npm run score -- --dry` checks the plumbing with no API calls.
- **The API key** can't be stored as a network secret, because Anthropic's own hosts are excluded. It goes in the `civilview-3d` environment as the variable `CIVILVIEW_API_KEY`, entered by the user in the environment's settings, and a new session picks it up. The cloud runtime withholds a variable named `ANTHROPIC_API_KEY` from sessions (found 2026-12-04: stored on the environment, absent in a session started after it), so the scorer reads `CIVILVIEW_API_KEY` first and `ANTHROPIC_API_KEY` only as a fallback for a run on a computer. That environment is personal, so only the user's own sessions can read it.
- **Network.** Public sources start with NYSDOT; any other site is added only for a named sheet set, with the user's approval (Q23).
- **Build order** (Q24, after the Q29 spec gaps, now fixed):
  1. the rulebook, with today's prompt unchanged;
  2. the agents;
  3. the fuzzer and synthetic drawings;
  4. the API extractor;
  5. the corpus and the first scored run.

### What the user supplies for best results
- Tight crops of each view of the detail, including the view's title and scale.
- The notes, legend, bar list or referenced detail as extra crops: up to 4 crops in all.
- Vector PDFs over scans where possible: the text layer gives exact numbers.

### Limits
Reading drawings is not perfect every time:
- Unlabeled sizes must be scaled.
- Skewed and warped geometry is harder.
- Notes that are referenced but not cropped cannot be read until they are added.
- A section that changes along its length (ST-51's barrier transition) is not lofted: each section is its own view.
- A swept section can only be cut at its far end; the near end is square.
- A second plan of the same thing (existing and proposed plans side by side) can't be placed in the model yet: plans don't anchor to each other. It is shown apart and flagged.
- Bars are drawn only where their run is shown: in sections drawn alone and in elevations (Q27).

The checklist and quick corrections are what make a misread obvious and cheap to fix.

## Further Notes

- The user confirmed Q1, Q2 and Q4–Q9 at their recommended defaults (strict TS, US customary units, accurate-by-default extraction, zod schemas, subtypes, straight alignments, MUTCD-derived MPT, and Vitest on the math). Q3 (where the API key lives) is superseded by the `sample`-based extraction above.
- MUTCD values (taper formulas and channelizing-device spacing) should be checked against the current edition and any state supplement (for example NYSDOT) before anyone relies on the presets professionally. Exports carry a "for presentation only — not for construction" note by default.
- The repo is `nmbalzano120-prog/civilview-3d`; a cloud session needs push access attached to push to it.
- There is no issue tracker configured yet. Running `/setup-matt-pocock-skills` after the repo exists would let later specs be filed as issues.
